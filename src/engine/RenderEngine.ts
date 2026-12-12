import * as THREE from 'three';
import { AssetManager, type PhotoLoadResult } from './AssetManager.ts';
import { evaluateBotanicalChoreography } from './botanical/BotanicalChoreography.ts';
import { FlowerEngine } from './botanical/FlowerEngine.ts';
import {
  sampleFlowerTargets,
  type SampledFlowerTargets,
} from './botanical/FlowerFormationSampler.ts';
import { CameraDirector } from './CameraDirector.ts';
import { EnvironmentDirector } from './EnvironmentDirector.ts';
import { InteractionManager } from './InteractionManager.ts';
import { ParticleEngine } from './ParticleEngine.ts';
import { PhotoSurface } from './PhotoSurface.ts';
import { QualityManager } from './QualityManager.ts';
import { TimelineDirector } from './TimelineDirector.ts';
import {
  DEFAULT_FLOWER_INSPECTION_STATE,
  DEFAULT_GATE2_TUNING,
  type EngineDiagnosticsSnapshot,
  type FlowerInspectionState,
  type Gate2TuningParams,
  type GestureDecision,
  type PhotoMetadata,
  type QualityMode,
  type SampledPhotoData,
  type WebGLStatus,
} from './types.ts';

export type EngineSnapshotListener = (snapshot: EngineDiagnosticsSnapshot) => void;

export interface RenderEngineOptions {
  container: HTMLElement;
  reducedMotion?: boolean;
  initialQualityMode?: QualityMode;
}

/**
 * Authoritative single-renderer, single-loop WebGL 2 graphics engine for Gate 2.
 * Coordinates AssetManager, ParticleEngine, PhotoSurface, EnvironmentDirector,
 * CameraDirector, TimelineDirector, InteractionManager, and QualityManager.
 */
export class RenderEngine {
  private readonly container: HTMLElement;
  private readonly timeline: TimelineDirector;
  private readonly quality: QualityManager;
  private readonly cameraDirector: CameraDirector;
  private readonly assetManager: AssetManager;
  private readonly listeners = new Set<EngineSnapshotListener>();

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private environment: EnvironmentDirector | null = null;
  private particleEngine: ParticleEngine | null = null;
  private photoSurface: PhotoSurface | null = null;
  private flowerEngine: FlowerEngine | null = null;
  private interaction: InteractionManager | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private activeSlotIndices: [number, number, number] = [0, 1, 2];
  private sampledSlots: [SampledPhotoData, SampledPhotoData, SampledPhotoData] | null = null;
  private sampledFlowerTargets: SampledFlowerTargets | null = null;
  private tuning: Gate2TuningParams = { ...DEFAULT_GATE2_TUNING };
  private flowerInspection: FlowerInspectionState = {
    ...DEFAULT_FLOWER_INSPECTION_STATE,
    config: { ...DEFAULT_FLOWER_INSPECTION_STATE.config },
  };

  private readonly tapWorldPos = new THREE.Vector3(0, 0, 0);
  private lastAppliedTapSequence = 0;

  private rafId: number | null = null;
  private activeLoopCount = 0;
  private lastTickMs = 0;
  private elapsedSeconds = 0;
  private lastSnapshotEmitMs = 0;
  private lastEmittedChapterIndex = -1;
  private lastEmittedSharpSlot: string | null = null;

  private isAutoPlaying = false;
  private lastProgrammaticScrollTop = -1;
  private pendingQualityRebuild = false;

  private webglStatus: WebGLStatus = 'initializing';
  private webglVersionLabel = 'Unavailable';
  private rendererName = 'Unknown';
  private viewportWidth = 1;
  private viewportHeight = 1;
  private disposed = false;

  private readonly handleWindowScroll = (): void => {
    const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
    if (
      this.isAutoPlaying &&
      this.lastProgrammaticScrollTop >= 0 &&
      Math.abs(scrollTop - this.lastProgrammaticScrollTop) > 6
    ) {
      // User took over scroll manually; stop auto-preview cleanly without fighting input.
      this.isAutoPlaying = false;
    }
    this.syncScrollProgress();
  };

  private readonly handleWindowResize = (): void => {
    this.syncViewportSize();
    this.syncScrollProgress();
  };

  private readonly handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.stopLoop();
      this.emitSnapshotNow();
    } else if (!this.disposed && this.webglStatus === 'ready') {
      this.lastTickMs = performance.now();
      this.startLoop();
      this.emitSnapshotNow();
    }
  };

  private readonly handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.webglStatus = 'context-lost';
    this.isAutoPlaying = false;
    this.stopLoop();

    // Dispose GPU-bound objects while context is lost so Three.js pre-loss
    // geometry/material dispose closures do not warn after restoration.
    this.assetManager.invalidateTexturesForContextLoss();
    this.disposeSceneObjects();

    this.emitSnapshotNow();
  };

  private readonly handleContextRestored = (): void => {
    if (this.disposed || !this.renderer || !this.scene) return;
    this.webglStatus = 'ready';
    this.buildSceneObjects();
    this.syncViewportSize();
    this.lastTickMs = performance.now();
    this.startLoop();
    this.emitSnapshotNow();
  };

  constructor(options: RenderEngineOptions) {
    this.container = options.container;
    this.timeline = new TimelineDirector({
      reducedMotion: options.reducedMotion ?? false,
    });
    this.quality = new QualityManager({
      initialPreset: 'conservative',
      mode: options.initialQualityMode ?? 'auto',
    });
    this.cameraDirector = new CameraDirector();
    this.assetManager = new AssetManager();

    this.init();
  }

  public subscribe(listener: EngineSnapshotListener): () => void {
    this.listeners.add(listener);
    listener(this.getDiagnosticsSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getPhotoMetadata(): PhotoMetadata[] {
    return this.assetManager.getMetadataList();
  }

  public async addLocalPhotos(files: FileList | readonly File[]): Promise<PhotoLoadResult> {
    const result = await this.assetManager.addLocalFiles(files);
    if (!this.disposed && result.addedCount > 0) {
      const count = this.assetManager.getPhotoCount();
      this.activeSlotIndices = [
        0,
        count > 1 ? 1 : 0,
        count > 2 ? 2 : count > 1 ? 1 : 0,
      ];
      this.rebuildSampledTargets();
      this.emitSnapshotNow();
    }
    return result;
  }

  public async replacePhotoAt(index: number, file: File): Promise<PhotoLoadResult> {
    const result = await this.assetManager.replacePhotoAt(index, file);
    if (!this.disposed && result.addedCount > 0) {
      this.rebuildSampledTargets();
      this.emitSnapshotNow();
    }
    return result;
  }

  public removePhotoAt(index: number): void {
    if (this.assetManager.removePhotoAt(index)) {
      const count = this.assetManager.getPhotoCount();
      this.activeSlotIndices = [
        this.activeSlotIndices[0] % count,
        this.activeSlotIndices[1] % count,
        this.activeSlotIndices[2] % count,
      ];
      this.rebuildSampledTargets();
      this.emitSnapshotNow();
    }
  }

  public resetToSyntheticDefaults(): void {
    this.assetManager.loadSyntheticDefaults();
    this.activeSlotIndices = [0, 1, 2];
    this.rebuildSampledTargets();
    this.emitSnapshotNow();
  }

  public setSlotPhotoIndex(slot: 0 | 1 | 2, photoIndex: number): void {
    const count = this.assetManager.getPhotoCount();
    if (count === 0) return;
    const clamped = ((Math.floor(photoIndex) % count) + count) % count;
    if (this.activeSlotIndices[slot] === clamped) return;
    this.activeSlotIndices[slot] = clamped;
    this.rebuildSampledTargets();
    this.emitSnapshotNow();
  }

  public updateTuning(patch: Partial<Gate2TuningParams>): void {
    this.tuning = { ...this.tuning, ...patch };
    if (typeof patch.recoveryDurationSec === 'number') {
      this.interaction?.setRecoveryDuration(patch.recoveryDurationSec);
    }
    this.emitSnapshotNow();
  }

  public updateFlowerInspection(patch: Partial<FlowerInspectionState>): void {
    this.flowerInspection = {
      ...this.flowerInspection,
      ...patch,
      config: patch.config
        ? { ...this.flowerInspection.config, ...patch.config }
        : this.flowerInspection.config,
    };
    this.emitSnapshotNow();
  }

  public setAutoPlaying(enabled: boolean): void {
    if (this.timeline.isReducedMotion() && enabled) {
      return;
    }
    this.isAutoPlaying = enabled;
    if (enabled && this.timeline.getRawProgress() >= 0.995) {
      this.scrollToProgress(0, true);
    }
    this.emitSnapshotNow();
  }

  public setReducedMotion(enabled: boolean): void {
    this.timeline.setReducedMotion(enabled);
    if (enabled) {
      this.isAutoPlaying = false;
    }
    this.emitSnapshotNow();
  }

  public setQualityMode(mode: QualityMode): void {
    const changed = this.quality.setMode(mode, performance.now());
    if (changed) {
      this.applyActiveQualityChanges();
    }
    this.emitSnapshotNow();
  }

  public jumpToChapter(chapterId: string): void {
    this.isAutoPlaying = false;
    const targetProgress =
      chapterId === 'ambient-opening'
        ? 0
        : this.timeline.getChapterCenterProgress(chapterId);
    this.scrollToProgress(targetProgress, false);
  }

  public jumpToProgress(progress: number): void {
    this.isAutoPlaying = false;
    this.scrollToProgress(progress, true);
    this.emitSnapshotNow();
  }

  public replayFromStart(): void {
    this.isAutoPlaying = false;
    this.scrollToProgress(0, false);
    this.emitSnapshotNow();
  }

  public triggerAccessibleTap(): GestureDecision | null {
    if (!this.interaction) return null;
    const decision = this.interaction.triggerKeyboardTap(0, 0);
    if (decision.tap) {
      this.applyTapWorldProjection(decision.tap.ndcX, decision.tap.ndcY, decision.tap.sequence);
    }
    this.emitSnapshotNow();
    return decision;
  }

  public getDiagnosticsSnapshot(): EngineDiagnosticsSnapshot {
    const info = this.renderer?.info;
    const choreography = evaluateBotanicalChoreography(this.timeline.getVisualProgress());

    return {
      webglStatus: this.webglStatus,
      webglVersionLabel: this.webglVersionLabel,
      rendererName: this.rendererName,
      viewportWidth: this.viewportWidth,
      viewportHeight: this.viewportHeight,
      timeline: this.timeline.getState(),
      quality: this.quality.getSnapshot(),
      interaction: this.interaction
        ? this.interaction.getSnapshot()
        : {
            confirmedTapCount: 0,
            rejectedGestureCount: 0,
            lastDecision: null,
            disturbanceStrength: 0,
            disturbanceOriginX: 0,
            disturbanceOriginY: 0,
            isScrollQuiet: true,
            activePointerCount: 0,
          },
      activeSlotIndices: [...this.activeSlotIndices],
      photoCount: this.assetManager.getPhotoCount(),
      activeSharpSlot: choreography.activeSharpSlot,
      sharpPhotoOpacity: choreography.sharpPhotoOpacity,
      isAutoPlaying: this.isAutoPlaying,
      tuning: { ...this.tuning },
      flowerInspection: {
        ...this.flowerInspection,
        config: { ...this.flowerInspection.config },
      },
      flowerStats: this.flowerEngine
        ? this.flowerEngine.getStats()
        : { petalCount: 0, vertexCount: 0 },
      drawCalls: info?.render.calls ?? 0,
      triangles: info?.render.triangles ?? 0,
      points: info?.render.points ?? 0,
      geometries: info?.memory.geometries ?? 0,
      textures: info?.memory.textures ?? 0,
      activeLoopCount: this.activeLoopCount,
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    this.stopLoop();

    window.removeEventListener('scroll', this.handleWindowScroll);
    window.removeEventListener('resize', this.handleWindowResize);
    window.removeEventListener('orientationchange', this.handleWindowResize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    this.interaction?.dispose();
    this.interaction = null;

    if (this.canvas) {
      this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
      this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    }

    this.disposeSceneObjects();
    this.assetManager.dispose();

    this.scene?.clear();
    this.scene = null;

    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }

    if (this.canvas && this.canvas.parentElement === this.container) {
      this.container.removeChild(this.canvas);
    }
    this.canvas = null;

    this.listeners.clear();
  }

  private init(): void {
    const canvas = document.createElement('canvas');
    canvas.className = 'experience-canvas__webgl';
    canvas.setAttribute('aria-hidden', 'true');
    this.canvas = canvas;

    const testContext = canvas.getContext('webgl2', {
      alpha: false,
      antialias: true,
      powerPreference: 'default',
      desynchronized: false,
    });

    if (!testContext) {
      this.webglStatus = 'unavailable';
      this.webglVersionLabel = 'Unavailable';
      this.rendererName = 'None (Static Fallback Active)';
      this.canvas = null;
      this.syncScrollProgress();
      this.timeline.setProgressImmediate(this.timeline.getRawProgress());
      window.addEventListener('scroll', this.handleWindowScroll, { passive: true });
      window.addEventListener('resize', this.handleWindowResize, { passive: true });
      this.emitSnapshotNow();
      return;
    }

    try {
      const renderer = new THREE.WebGLRenderer({
        canvas,
        context: testContext,
        alpha: false,
        antialias: true,
        powerPreference: 'default',
      });

      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.04;

      this.renderer = renderer;
      this.container.appendChild(canvas);

      this.webglVersionLabel = renderer.capabilities.isWebGL2 ? 'WebGL 2' : 'WebGL 1';
      this.rendererName = this.detectRendererName(testContext);
      this.webglStatus = 'ready';

      this.scene = new THREE.Scene();
      this.buildSceneObjects();

      this.interaction = new InteractionManager({
        targetElement: this.container,
        onDecision: (decision) => {
          if (decision.kind === 'confirmed' && decision.tap) {
            this.applyTapWorldProjection(
              decision.tap.ndcX,
              decision.tap.ndcY,
              decision.tap.sequence,
            );
          }
          this.emitSnapshotNow();
        },
      });
      this.interaction.setRecoveryDuration(this.tuning.recoveryDurationSec);

      canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
      canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);

      window.addEventListener('scroll', this.handleWindowScroll, { passive: true });
      window.addEventListener('resize', this.handleWindowResize, { passive: true });
      window.addEventListener('orientationchange', this.handleWindowResize, { passive: true });
      document.addEventListener('visibilitychange', this.handleVisibilityChange);

      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(() => {
          this.syncViewportSize();
          this.syncScrollProgress();
        });
        this.resizeObserver.observe(this.container);
      }

      this.syncViewportSize();
      this.syncScrollProgress();
      this.timeline.setProgressImmediate(this.timeline.getRawProgress());
      this.lastTickMs = performance.now();

      if (!document.hidden) {
        this.startLoop();
      }
      this.emitSnapshotNow();
    } catch {
      this.webglStatus = 'unavailable';
      this.webglVersionLabel = 'Initialization Error';
      this.rendererName = 'None (Static Fallback Active)';
      if (canvas.parentElement === this.container) {
        this.container.removeChild(canvas);
      }
      this.canvas = null;
      this.emitSnapshotNow();
    }
  }

  private buildSceneObjects(): void {
    if (!this.scene) return;
    const presetConfig = this.quality.getPresetConfig();

    this.environment = new EnvironmentDirector(presetConfig);
    this.scene.add(this.environment.getRoot());

    this.flowerEngine = new FlowerEngine(this.flowerInspection.config.petalCount);
    this.flowerEngine.getRoot().visible = false;
    this.scene.add(this.flowerEngine.getRoot());

    this.sampledSlots = this.computeSampledSlots(presetConfig.particleCount);
    this.sampledFlowerTargets = sampleFlowerTargets(
      this.flowerEngine.getPetalConfigs(),
      presetConfig.particleCount,
    );
    this.particleEngine = new ParticleEngine(
      this.sampledSlots[0],
      this.sampledSlots[1],
      this.sampledFlowerTargets,
    );
    this.scene.add(this.particleEngine.getObject());

    this.photoSurface = new PhotoSurface();
    this.scene.add(this.photoSurface.getObject());
  }

  private disposeSceneObjects(): void {
    if (this.scene) {
      if (this.flowerEngine) {
        this.scene.remove(this.flowerEngine.getRoot());
      }
      if (this.photoSurface) {
        this.scene.remove(this.photoSurface.getObject());
      }
      if (this.particleEngine) {
        this.scene.remove(this.particleEngine.getObject());
      }
      if (this.environment) {
        this.scene.remove(this.environment.getRoot());
      }
    }

    this.flowerEngine?.dispose();
    this.flowerEngine = null;

    this.photoSurface?.dispose();
    this.photoSurface = null;

    this.particleEngine?.dispose();
    this.particleEngine = null;

    this.environment?.dispose();
    this.environment = null;
  }

  private computeSampledSlots(
    particleCount: number,
  ): [SampledPhotoData, SampledPhotoData, SampledPhotoData] {
    return [
      this.assetManager.buildSampledDataset(this.activeSlotIndices[0], particleCount),
      this.assetManager.buildSampledDataset(this.activeSlotIndices[1], particleCount),
      this.assetManager.buildSampledDataset(this.activeSlotIndices[2], particleCount),
    ];
  }

  private rebuildSampledTargets(): void {
    const count = this.quality.getPresetConfig().particleCount;
    this.sampledSlots = this.computeSampledSlots(count);
    if (this.flowerEngine) {
      this.sampledFlowerTargets = sampleFlowerTargets(
        this.flowerEngine.getPetalConfigs(),
        count,
      );
    }
    if (this.particleEngine && this.sampledFlowerTargets) {
      this.particleEngine.setTargets(
        this.sampledSlots[0],
        this.sampledSlots[1],
        this.sampledFlowerTargets,
      );
    }
  }

  private applyActiveQualityChanges(): void {
    const config = this.quality.getPresetConfig();
    this.environment?.applyQualityConfig(config);
    if (
      this.particleEngine &&
      this.particleEngine.getParticleCount() !== config.particleCount
    ) {
      this.rebuildSampledTargets();
    }
    this.syncViewportSize();
  }

  private applyTapWorldProjection(
    ndcX: number,
    ndcY: number,
    sequence: number,
  ): void {
    if (sequence === this.lastAppliedTapSequence) return;
    this.lastAppliedTapSequence = sequence;
    this.cameraDirector.projectNdcToPlaneZ0(ndcX, ndcY, this.tapWorldPos);
  }

  private detectRendererName(gl: WebGL2RenderingContext): string {
    try {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) {
        const unmasked = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
        if (typeof unmasked === 'string' && unmasked.length > 0) {
          return unmasked;
        }
      }
      const rendererStr = gl.getParameter(gl.RENDERER);
      return typeof rendererStr === 'string' ? rendererStr : 'WebGL 2 Renderer';
    } catch {
      return 'WebGL 2 Renderer';
    }
  }

  private syncViewportSize(): void {
    const rect = this.container.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width || window.innerWidth));
    const height = Math.max(1, Math.round(rect.height || window.innerHeight));

    this.viewportWidth = width;
    this.viewportHeight = height;

    this.quality.setViewport(width, height, window.devicePixelRatio || 1);
    this.cameraDirector.resize(width, height);

    if (this.renderer) {
      const effectiveDpr = this.quality.getEffectiveDpr();
      this.renderer.setPixelRatio(effectiveDpr);
      this.renderer.setSize(width, height, false);
    }
  }

  private syncScrollProgress(): void {
    const docEl = document.documentElement;
    const viewportHeight = docEl.clientHeight || window.innerHeight;
    const scrollTop = window.scrollY || docEl.scrollTop || 0;
    const maxScroll = Math.max(0, docEl.scrollHeight - viewportHeight);
    this.timeline.setScrollMetrics(scrollTop, maxScroll);
  }

  private scrollToProgress(progress: number, instant = false): void {
    const docEl = document.documentElement;
    const viewportHeight = docEl.clientHeight || window.innerHeight;
    const maxScroll = Math.max(0, docEl.scrollHeight - viewportHeight);
    const targetTop = Math.round(maxScroll * Math.max(0, Math.min(1, progress)));
    this.lastProgrammaticScrollTop = targetTop;
    window.scrollTo({
      top: targetTop,
      behavior: instant || this.timeline.isReducedMotion() ? 'instant' : 'smooth',
    });
  }

  private startLoop(): void {
    if (this.disposed || this.rafId !== null) return;
    this.activeLoopCount = 1;
    this.rafId = window.requestAnimationFrame(this.tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.activeLoopCount = 0;
  }

  private readonly tick = (nowMs: number): void => {
    if (this.disposed) return;

    const rawDtMs = this.lastTickMs > 0 ? nowMs - this.lastTickMs : 16.67;
    this.lastTickMs = nowMs;

    const dtSeconds = Math.max(0.001, Math.min(rawDtMs / 1000, 0.05));
    this.elapsedSeconds += dtSeconds;

    if (this.isAutoPlaying && !this.timeline.isReducedMotion()) {
      const nextP = this.timeline.getRawProgress() + dtSeconds * 0.042;
      if (nextP >= 1.0) {
        this.scrollToProgress(1.0, true);
        this.isAutoPlaying = false;
      } else {
        this.scrollToProgress(nextP, true);
      }
    }

    if (
      this.webglStatus === 'ready' &&
      this.renderer &&
      this.scene &&
      this.environment &&
      this.particleEngine &&
      this.photoSurface &&
      this.sampledSlots
    ) {
      const timelineState = this.timeline.update(dtSeconds);
      const choreography = evaluateBotanicalChoreography(timelineState.visualProgress);

      const presetChanged = this.quality.recordFrameTime(rawDtMs, nowMs);
      if (presetChanged) {
        this.pendingQualityRebuild = true;
      }
      if (this.pendingQualityRebuild) {
        const isSafeWindow =
          choreography.sharpPhotoOpacity > 0.85 ||
          timelineState.visualProgress < 0.03 ||
          this.quality.getSnapshot().p95FrameTimeMs > 36;
        if (isSafeWindow) {
          this.pendingQualityRebuild = false;
          this.applyActiveQualityChanges();
        }
      }

      if (this.interaction) {
        this.interaction.update(dtSeconds, nowMs, timelineState.reducedMotion);
      }

      const hover = this.interaction?.getHoverOffset() ?? { x: 0, y: 0 };
      const interactionState = this.interaction?.getSnapshot(nowMs);
      const disturbanceEnvelope = interactionState?.disturbanceStrength ?? 0;

      if (
        interactionState?.lastDecision?.kind === 'confirmed' &&
        interactionState.lastDecision.tap &&
        interactionState.lastDecision.tap.sequence !== this.lastAppliedTapSequence
      ) {
        this.applyTapWorldProjection(
          interactionState.lastDecision.tap.ndcX,
          interactionState.lastDecision.tap.ndcY,
          interactionState.lastDecision.tap.sequence,
        );
      }

      const [slotA, slotB] = this.sampledSlots;
      const dpr = this.quality.getEffectiveDpr();
      const aspect = this.viewportWidth / Math.max(1, this.viewportHeight);

      if (this.flowerInspection.enabled && this.flowerEngine) {
        // Isolated Gate 3A Botanical Inspection Mode
        this.particleEngine.getObject().visible = false;
        this.photoSurface.getObject().visible = false;

        this.cameraDirector.updateInspectionOrbit({
          distance: this.flowerInspection.cameraDistance,
          azimuthDeg: this.flowerInspection.cameraAzimuthDeg,
          elevationDeg: this.flowerInspection.cameraElevationDeg,
          targetY: this.flowerInspection.cameraTargetY,
          hoverX: hover.x,
          hoverY: hover.y,
          reducedMotion: timelineState.reducedMotion,
        });

        this.environment.update({
          visualProgress: 0.58,
          elapsedSeconds: this.elapsedSeconds,
          pixelRatio: dpr,
          reducedMotion: timelineState.reducedMotion,
          disturbanceEnvelope,
          tapWorldPos: this.tapWorldPos,
          vortexEnergy: 0.25,
          restingCalmness: 0.25,
          celestialShift: 0,
          envWeights: {
            midnight: 0.15,
            bloom: 0.85,
            petals: 0,
            celestial: 0,
            photoStillness: 0,
          },
          slotWeightA: 1,
          slotWeightB: 0,
          paletteA: {
            dominantHex: '#2c1124',
            accentHex: '#e6b8b0',
            warmth: this.flowerInspection.config.warmth,
            meanLuminance: 0.35,
            meanSaturation: 0.45,
          },
          paletteB: slotB.palette,
          tuning: { ...this.tuning, paletteMode: 'photo-adaptive', showCalibrationCore: false },
        });

        this.flowerEngine.update({
          config: this.flowerInspection.config,
          elapsedSeconds: this.elapsedSeconds,
          reducedMotion: timelineState.reducedMotion,
          opacity: 1.0,
          celestialShift: 0.0,
          tapStrength: disturbanceEnvelope,
          tapWorldPos: this.tapWorldPos,
        });
      } else {
        this.particleEngine.getObject().visible = true;

        const blendedPlaneW =
          slotA.planeWidth * choreography.slotWeightA +
          slotB.planeWidth * choreography.slotWeightB;
        const blendedPlaneH =
          slotA.planeHeight * choreography.slotWeightA +
          slotB.planeHeight * choreography.slotWeightB;

        this.cameraDirector.update({
          visualProgress: timelineState.visualProgress,
          elapsedSeconds: this.elapsedSeconds,
          hoverX: hover.x,
          hoverY: hover.y,
          reducedMotion: timelineState.reducedMotion,
          planeWidth: blendedPlaneW,
          planeHeight: blendedPlaneH,
          vortexEnergy: choreography.vortexEnergy,
          restingCalmness: choreography.restingCalmness,
          flowerOpacity: choreography.flowerOpacity,
          macroWeight: choreography.macroWeight,
          separationProgress: choreography.separationProgress,
          celestialShift: choreography.celestialShift,
        });

        this.environment.update({
          visualProgress: timelineState.visualProgress,
          elapsedSeconds: this.elapsedSeconds,
          pixelRatio: dpr,
          reducedMotion: timelineState.reducedMotion,
          disturbanceEnvelope,
          tapWorldPos: this.tapWorldPos,
          vortexEnergy: choreography.vortexEnergy,
          restingCalmness: choreography.restingCalmness,
          celestialShift: choreography.celestialShift,
          envWeights: choreography.envWeights,
          slotWeightA: choreography.slotWeightA,
          slotWeightB: choreography.slotWeightB,
          paletteA: slotA.palette,
          paletteB: slotB.palette,
          tuning: this.tuning,
        });

        if (this.flowerEngine) {
          this.flowerEngine.update({
            config: {
              ...DEFAULT_FLOWER_INSPECTION_STATE.config,
              bloomProgress: choreography.bloomProgress,
              separationProgress: choreography.separationProgress,
            },
            elapsedSeconds: this.elapsedSeconds,
            reducedMotion: timelineState.reducedMotion,
            opacity: choreography.flowerOpacity,
            scale: choreography.flowerScale,
            celestialShift: choreography.celestialShift,
            tapStrength: disturbanceEnvelope,
            tapWorldPos: this.tapWorldPos,
            lighting: this.environment.getLightingSnapshot(),
          });
        }

        this.particleEngine.update({
          visualProgress: timelineState.visualProgress,
          elapsedSeconds: this.elapsedSeconds,
          pixelRatio: dpr,
          aspect,
          reducedMotion: timelineState.reducedMotion,
          sharpOpacity: choreography.sharpPhotoOpacity,
          flowerOpacity: choreography.flowerOpacity,
          particleVisibility: choreography.particleVisibility,
          celestialShift: choreography.celestialShift,
          tapWorldPos: this.tapWorldPos,
          disturbanceEnvelope,
          tuning: this.tuning,
        });

        const activeSlotIndex =
          choreography.activeSharpSlot === 'A'
            ? this.activeSlotIndices[0]
            : choreography.activeSharpSlot === 'B'
              ? this.activeSlotIndices[1]
              : -1;
        const activeSample =
          choreography.activeSharpSlot === 'A'
            ? slotA
            : choreography.activeSharpSlot === 'B'
              ? slotB
              : null;

        this.photoSurface.update({
          texture:
            activeSlotIndex >= 0
              ? this.assetManager.getOrCreateTexture(activeSlotIndex)
              : null,
          planeWidth: activeSample?.planeWidth ?? 1,
          planeHeight: activeSample?.planeHeight ?? 1,
          opacity: choreography.sharpPhotoOpacity,
          tapWorldPos: this.tapWorldPos,
          disturbanceRadius: this.tuning.disturbanceRadius,
          disturbanceEnvelope,
        });
      }

      this.renderer.render(this.scene, this.cameraDirector.getCamera());

      const chapterChanged =
        timelineState.activeChapterIndex !== this.lastEmittedChapterIndex;
      const sharpChanged = choreography.activeSharpSlot !== this.lastEmittedSharpSlot;
      if (chapterChanged || sharpChanged || nowMs - this.lastSnapshotEmitMs >= 100) {
        this.lastEmittedChapterIndex = timelineState.activeChapterIndex;
        this.lastEmittedSharpSlot = choreography.activeSharpSlot;
        this.lastSnapshotEmitMs = nowMs;
        this.emitSnapshotNow();
      }
    }

    if (!this.disposed && this.webglStatus === 'ready' && !document.hidden) {
      this.rafId = window.requestAnimationFrame(this.tick);
    } else {
      this.rafId = null;
      this.activeLoopCount = 0;
    }
  };

  private emitSnapshotNow(): void {
    const snapshot = this.getDiagnosticsSnapshot();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}
