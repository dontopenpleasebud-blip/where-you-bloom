import * as THREE from 'three';
import {
  AssetManager,
  type PhotoLoadResult,
} from './AssetManager.ts';
import { FlowerEngine } from './botanical/FlowerEngine.ts';
import { sampleFlowerTargets } from './botanical/FlowerFormationSampler.ts';
import { CameraDirector } from './CameraDirector.ts';
import { EnvironmentDirector } from './EnvironmentDirector.ts';
import { sampleHeartFormation } from './formations/HeartFormationSampler.ts';
import { sampleTextGlyphFormation } from './formations/TextGlyphSampler.ts';
import { MemoryGalleryEngine } from './gallery/MemoryGalleryEngine.ts';
import { InteractionManager } from './InteractionManager.ts';
import {
  assignMosaicTiles,
  computeTileColorSignatures,
} from './mosaic/MosaicAssigner.ts';
import { MosaicEngine } from './mosaic/MosaicEngine.ts';
import {
  getPerMemoryParticleBudget,
  MemoryOrbitEngine,
  ORBIT_SLOT_COUNT,
} from './orbit/MemoryOrbitEngine.ts';
import {
  ParticleEngine,
  type ParticleFormationBuffer,
} from './ParticleEngine.ts';
import { computePortraitPlaneSize } from './PhotoSampler.ts';
import { PhotoSurface } from './PhotoSurface.ts';
import { QualityManager } from './QualityManager.ts';
import { CrystalMemoryEngine } from './reveals/CrystalMemoryEngine.ts';
import { LivingRibbonEngine } from './reveals/LivingRibbonEngine.ts';
import { TimelineDirector } from './TimelineDirector.ts';
import {
  evaluateUniverseChoreography,
  type UniverseChoreographyState,
} from './UniverseChoreography.ts';
import {
  DEFAULT_FLOWER_INSPECTION_STATE,
  DEFAULT_GATE2_TUNING,
  DEFAULT_QUALITY_OVERRIDES,
  QUALITY_PRESETS,
  type EngineDiagnosticsSnapshot,
  type FlowerInspectionState,
  type FocusedPhotoState,
  type Gate2TuningParams,
  type GestureDecision,
  type GraphicsLabSceneId,
  type InspectionMode,
  type PaletteOverrideMode,
  type PhotoMetadata,
  type QualityMode,
  type QualityOverrideParams,
  type WebGLStatus,
} from './types.ts';

export type EngineSnapshotListener = (snapshot: EngineDiagnosticsSnapshot) => void;

export interface RenderEngineOptions {
  container: HTMLElement;
  reducedMotion?: boolean;
  initialQualityMode?: QualityMode;
}

const MAX_FORMATION_CACHE_ENTRIES = 10;
const PARTICLE_BUFFER_CAPACITY = QUALITY_PRESETS.refined.particleCount;

/**
 * Authoritative single-renderer, single-loop WebGL 2 universe engine coordinating
 * dynamic photo collections, dual-buffer particles, procedural living rose,
 * interactive 3D memory gallery, instanced mosaic, crystal glass enclosure, and silk ribbons.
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
  private galleryEngine: MemoryGalleryEngine | null = null;
  private mosaicEngine: MosaicEngine | null = null;
  private crystalEngine: CrystalMemoryEngine | null = null;
  private ribbonEngine: LivingRibbonEngine | null = null;
  private memoryOrbitEngine: MemoryOrbitEngine | null = null;
  private interaction: InteractionManager | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private activeSlotIndices: [number, number, number] = [0, 1, 2];
  private readonly formationCache = new Map<string, ParticleFormationBuffer>();
  private flowerBudBuffer: ParticleFormationBuffer | null = null;
  private flowerDetachedBuffer: ParticleFormationBuffer | null = null;
  private typographyBuffer: ParticleFormationBuffer | null = null;
  private heartBuffer: ParticleFormationBuffer | null = null;
  private heartLuminousBuffer: ParticleFormationBuffer | null = null;
  private activePhotoWorldWidth = 2.2;
  private orbitFocusedSlot: number | null = null;

  private tuning: Gate2TuningParams = { ...DEFAULT_GATE2_TUNING };
  private flowerInspection: FlowerInspectionState = {
    ...DEFAULT_FLOWER_INSPECTION_STATE,
    config: { ...DEFAULT_FLOWER_INSPECTION_STATE.config },
  };
  private inspectionMode: InspectionMode = 'none';
  private inspectionProgress = 0.5;
  private focusedPhoto: FocusedPhotoState | null = null;
  private labEnabled = false;
  private labScene: GraphicsLabSceneId = 'photo';
  private qualityOverrides: QualityOverrideParams = { ...DEFAULT_QUALITY_OVERRIDES };
  private labCameraAzimuthDeg = 20;
  private labCameraElevationDeg = 22;
  private labCameraDistance = 0;
  private idleWarmupTimerId: number | null = null;
  private idleWarmupIndex = 1;

  private currentChoreography: UniverseChoreographyState = evaluateUniverseChoreography(0);
  private readonly tapWorldPos = new THREE.Vector3(0, 0, 0);
  private lastAppliedTapSequence = 0;

  private rafId: number | null = null;
  private activeLoopCount = 0;
  private lastTickMs = 0;
  private elapsedSeconds = 0;
  private lastSnapshotEmitMs = 0;
  private lastEmittedChapterIndex = -1;
  private lastEmittedSharpBeat: number | null = null;

  private isAutoPlaying = false;
  private lastProgrammaticScrollTop = -1;
  private pendingMosaicRebuild = false;

  private webglStatus: WebGLStatus = 'initializing';
  private webglVersionLabel = 'Unavailable';
  private rendererName = 'Unknown';
  private viewportWidth = 1;
  private viewportHeight = 1;
  private disposed = false;
  private contextLossCount = 0;
  private maxTextureSize = 0;
  private pointSizeMin = 1;
  private pointSizeMax = 1;
  private shaderPrecisionLabel = 'Unknown';
  private readonly renderErrors: string[] = [];
  private readonly drawingBufferScratch = new THREE.Vector2(0, 0);
  private glErrorCheckCounter = 0;

  private readonly handleWindowScroll = (): void => {
    const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
    if (
      this.isAutoPlaying &&
      this.lastProgrammaticScrollTop >= 0 &&
      Math.abs(scrollTop - this.lastProgrammaticScrollTop) > 6
    ) {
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
    this.contextLossCount += 1;
    this.pushRenderError(`WebGL context lost (#${this.contextLossCount})`);
    this.webglStatus = 'context-lost';
    this.isAutoPlaying = false;
    this.stopLoop();
    this.assetManager.invalidateTexturesForContextLoss();
    this.disposeSceneObjects();
    this.emitSnapshotNow();
  };

  private readonly handleContextRestored = (): void => {
    if (this.disposed || !this.renderer || !this.scene) return;
    this.webglStatus = 'ready';
    const gl = this.renderer.getContext();
    if (gl instanceof WebGL2RenderingContext) {
      this.detectHardwareCapabilities(gl);
    }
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
      initialPreset: 'balanced',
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

  public async addLocalPhotos(
    files: FileList | readonly File[],
    onProgress?: (loaded: number, total: number) => void,
    replaceExisting = false,
  ): Promise<PhotoLoadResult> {
    const result = await this.assetManager.addLocalFiles(files, onProgress, replaceExisting);
    if (!this.disposed && result.addedCount > 0) {
      this.onCollectionMutated();
    }
    return result;
  }

  public async loadBundledAssetUrls(urls: readonly string[]): Promise<PhotoLoadResult> {
    const result = await this.assetManager.loadBundledAssetUrls(urls);
    if (!this.disposed && result.addedCount > 0) {
      this.onCollectionMutated();
    }
    if (result.errors.length > 0) {
      for (const err of result.errors) {
        this.pushRenderError(err);
      }
    }
    return result;
  }

  public async replacePhotoAt(index: number, file: File): Promise<PhotoLoadResult> {
    const result = await this.assetManager.replacePhotoAt(index, file);
    if (!this.disposed && result.addedCount > 0) {
      this.onCollectionMutated();
    }
    return result;
  }

  public removePhotoAt(index: number): void {
    if (this.assetManager.removePhotoAt(index)) {
      this.onCollectionMutated();
    }
  }

  public reorderPhoto(fromIndex: number, toIndex: number): void {
    if (this.assetManager.reorderPhoto(fromIndex, toIndex)) {
      this.onCollectionMutated();
    }
  }

  public setHeroPhoto(id: string): void {
    this.assetManager.setHeroPhoto(id);
    this.rebuildMosaic();
    this.emitSnapshotNow();
  }

  public setMosaicTarget(id: string): void {
    this.assetManager.setMosaicTarget(id);
    this.rebuildMosaic();
    this.emitSnapshotNow();
  }

  public setPhotoCaption(id: string, caption: string): void {
    this.assetManager.setPhotoCaption(id, caption);
    this.emitSnapshotNow();
  }

  public setPhotoEnvOverride(id: string, mode: PaletteOverrideMode | null): void {
    this.assetManager.setPhotoEnvOverride(id, mode);
    this.emitSnapshotNow();
  }

  public resetToSyntheticDefaults(): void {
    this.assetManager.loadSyntheticDefaults();
    this.onCollectionMutated();
  }

  public setSlotPhotoIndex(slot: 0 | 1 | 2, photoIndex: number): void {
    const count = this.assetManager.getPhotoCount();
    if (count === 0) return;
    const clamped = ((Math.floor(photoIndex) % count) + count) % count;
    if (this.activeSlotIndices[slot] === clamped) return;
    this.activeSlotIndices[slot] = clamped;
    this.emitSnapshotNow();
  }

  public updateTuning(patch: Partial<Gate2TuningParams>): void {
    const prevTint = this.tuning.mosaicTintStrength;
    const prevBudget = this.tuning.mosaicTileBudget;
    const prevRecipient = this.tuning.recipientName;
    this.tuning = { ...this.tuning, ...patch };
    if (typeof patch.recoveryDurationSec === 'number') {
      this.interaction?.setRecoveryDuration(patch.recoveryDurationSec);
    }
    if (this.tuning.recipientName !== prevRecipient) {
      this.typographyBuffer = null;
      this.particleEngine?.invalidateCacheKeys();
    }
    if (
      this.tuning.mosaicTintStrength !== prevTint ||
      this.tuning.mosaicTileBudget !== prevBudget
    ) {
      this.pendingMosaicRebuild = true;
    }
    this.emitSnapshotNow();
  }

  public setInspectionMode(mode: InspectionMode, progress?: number): void {
    this.inspectionMode = mode;
    if (typeof progress === 'number') {
      this.inspectionProgress = Math.max(0, Math.min(1, progress));
    }
    this.flowerInspection = {
      ...this.flowerInspection,
      enabled: mode === 'flower',
    };
    this.emitSnapshotNow();
  }

  public setLabMode(enabled: boolean, scene?: GraphicsLabSceneId): void {
    this.labEnabled = enabled;
    if (scene) {
      this.labScene = scene;
      this.inspectionMode = 'none';
    }
    this.emitSnapshotNow();
  }

  public setLabCamera(azimuthDeg: number, elevationDeg: number, distance: number): void {
    this.labCameraAzimuthDeg = azimuthDeg;
    this.labCameraElevationDeg = elevationDeg;
    this.labCameraDistance = distance;
  }

  public setQualityOverrides(patch: Partial<QualityOverrideParams>): void {
    this.qualityOverrides = { ...this.qualityOverrides, ...patch };
    this.quality.setOverrides({
      resolutionScale: this.qualityOverrides.resolutionScale,
      particleCount: this.qualityOverrides.particleCount,
      opticalEffectsEnabled: this.qualityOverrides.opticalEffectsEnabled,
    });
    if (patch.particleRenderMode !== undefined) {
      this.particleEngine?.setRenderMode(patch.particleRenderMode);
    }
    const budgets = this.quality.getSubsystemBudgets();
    this.particleEngine?.setActiveParticleCount(budgets.photoParticleCount);
    this.syncViewportSize();
    this.emitSnapshotNow();
  }

  public updateFlowerInspection(patch: Partial<FlowerInspectionState>): void {
    const nextEnabled =
      typeof patch.enabled === 'boolean' ? patch.enabled : this.flowerInspection.enabled;
    this.inspectionMode = nextEnabled
      ? 'flower'
      : this.inspectionMode === 'flower'
        ? 'none'
        : this.inspectionMode;
    this.flowerInspection = {
      ...this.flowerInspection,
      ...patch,
      enabled: nextEnabled,
      config: patch.config
        ? { ...this.flowerInspection.config, ...patch.config }
        : this.flowerInspection.config,
    };
    this.emitSnapshotNow();
  }

  public clearFocusedPhoto(): void {
    let changed = false;
    if (this.focusedPhoto) {
      this.focusedPhoto = null;
      changed = true;
    }
    if (this.orbitFocusedSlot !== null) {
      this.orbitFocusedSlot = null;
      changed = true;
    }
    if (changed) {
      this.emitSnapshotNow();
    }
  }

  public focusPhotoByIndex(
    photoIndex: number,
    source: 'gallery' | 'mosaic' | 'orbit' = 'gallery',
    tileRow?: number,
    tileCol?: number,
  ): void {
    const records = this.assetManager.getRecords();
    const safeIdx = this.assetManager.resolveWrappedIndex(photoIndex);
    const rec = records[safeIdx];
    if (!rec) return;
    this.focusedPhoto = {
      active: true,
      photoIndex: safeIdx,
      source,
      tileRow,
      tileCol,
      label: rec.label,
      caption: rec.caption,
    };
    this.emitSnapshotNow();
  }

  public setAutoPlaying(enabled: boolean): void {
    if (this.timeline.isReducedMotion() && enabled) return;
    this.isAutoPlaying = enabled;
    if (enabled && this.timeline.getRawProgress() >= 0.995) {
      this.scrollToProgress(0, true);
    }
    this.emitSnapshotNow();
  }

  public setReducedMotion(enabled: boolean): void {
    this.timeline.setReducedMotion(enabled);
    if (enabled) this.isAutoPlaying = false;
    this.emitSnapshotNow();
  }

  public setQualityMode(mode: QualityMode): void {
    this.quality.setMode(mode, performance.now());
    this.applyQualityChangesSafely();
    this.emitSnapshotNow();
  }

  public jumpToChapter(chapterId: string): void {
    this.isAutoPlaying = false;
    this.focusedPhoto = null;
    this.orbitFocusedSlot = null;
    const targetProgress =
      chapterId === 'ambient-opening' || chapterId === 'typography-opening'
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
    this.focusedPhoto = null;
    this.scrollToProgress(0, false);
    this.emitSnapshotNow();
  }

  public triggerAccessibleTap(): GestureDecision | null {
    if (!this.interaction) return null;
    const decision = this.interaction.triggerKeyboardTap(0, 0);
    if (decision.tap) {
      this.handleConfirmedTap(decision.tap.ndcX, decision.tap.ndcY, decision.tap.sequence);
    }
    this.emitSnapshotNow();
    return decision;
  }

  public getDiagnosticsSnapshot(): EngineDiagnosticsSnapshot {
    const info = this.renderer?.info;
    const ch = this.currentChoreography;
    const seqPlan = this.assetManager.getSequencePlan();
    const activeBeatIdx = ch.activePhotoBeat ?? ch.activePaletteBeat;
    const activePhotoIndex = seqPlan.slotIndices[activeBeatIdx] ?? 0;

    // Conservative VRAM estimate covering particles, mosaic atlas, active textures & rose mesh
    const pCount = this.particleEngine?.getCapacity() ?? PARTICLE_BUFFER_CAPACITY;
    const particleMb = (pCount * 72) / (1024 * 1024);
    const atlasMb = (1024 * 1024 * 4) / (1024 * 1024);
    const texCount = info?.memory.textures ?? 1;
    const estimatedGpuMemoryMb = Number((particleMb + atlasMb + texCount * 2.2).toFixed(1));
    if (this.renderer) {
      this.renderer.getDrawingBufferSize(this.drawingBufferScratch);
    } else {
      this.drawingBufferScratch.set(0, 0);
    }
    const nav = typeof navigator !== 'undefined' ? navigator : null;
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    const buildCommit =
      typeof __BUILD_COMMIT__ !== 'undefined' ? __BUILD_COMMIT__ : 'local';

    return {
      webglStatus: this.webglStatus,
      webglVersionLabel: this.webglVersionLabel,
      rendererName: this.rendererName,
      viewportWidth: this.viewportWidth,
      viewportHeight: this.viewportHeight,
      hardware: {
        userAgent: nav?.userAgent ?? 'Unknown',
        platform: nav?.platform ?? 'Unknown',
        buildCommit,
        visualViewportWidth: Math.round(vv?.width ?? this.viewportWidth),
        visualViewportHeight: Math.round(vv?.height ?? this.viewportHeight),
        canvasBufferWidth: Math.round(this.drawingBufferScratch.x),
        canvasBufferHeight: Math.round(this.drawingBufferScratch.y),
        maxTextureSize: this.maxTextureSize,
        pointSizeMin: this.pointSizeMin,
        pointSizeMax: this.pointSizeMax,
        shaderPrecisionLabel: this.shaderPrecisionLabel,
        contextLossCount: this.contextLossCount,
        renderErrors: [...this.renderErrors],
      },
      qualityOverrides: { ...this.qualityOverrides },
      labEnabled: this.labEnabled,
      labScene: this.labScene,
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
      activeSharpSlot: ch.activePhotoBeat === 0 ? 'A' : ch.activePhotoBeat !== null ? 'B' : null,
      activePhotoIndex,
      sharpPhotoOpacity: ch.sharpPhotoOpacity,
      isAutoPlaying: this.isAutoPlaying,
      tuning: { ...this.tuning },
      flowerInspection: {
        ...this.flowerInspection,
        config: { ...this.flowerInspection.config },
      },
      inspectionMode: this.inspectionMode,
      inspectionProgress: this.inspectionProgress,
      focusedPhoto: this.focusedPhoto ? { ...this.focusedPhoto } : null,
      flowerStats: this.flowerEngine
        ? this.flowerEngine.getStats()
        : { petalCount: 0, vertexCount: 0 },
      mosaicStats: this.mosaicEngine
        ? this.mosaicEngine.getStats()
        : { tileCount: 0, cols: 0, rows: 0 },
      orbitParticleCount: this.memoryOrbitEngine?.getActiveParticleCount() ?? 0,
      activeNoteText: ch.activeNoteText,
      activeNoteScrollT: ch.activeNoteScrollT,
      activePhotoWorldWidth: this.activePhotoWorldWidth,
      interactionRoutingMode: ch.interactionMode,
      finalMessageOpacity: ch.finalMessageOpacity,
      estimatedGpuMemoryMb,
      drawCalls: info?.render.calls ?? 0,
      triangles: info?.render.triangles ?? 0,
      points: info?.render.points ?? 0,
      geometries: info?.memory.geometries ?? 0,
      textures: texCount,
      activeLoopCount: this.activeLoopCount,
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    this.stopLoop();
    if (this.idleWarmupTimerId !== null) {
      window.clearTimeout(this.idleWarmupTimerId);
      this.idleWarmupTimerId = null;
    }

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
    this.formationCache.clear();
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
      this.detectHardwareCapabilities(testContext);
      this.webglStatus = 'ready';

      this.scene = new THREE.Scene();
      this.buildSceneObjects();

      this.interaction = new InteractionManager({
        targetElement: this.container,
        onDecision: (decision) => {
          if (decision.kind === 'confirmed' && decision.tap) {
            this.handleConfirmedTap(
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
      this.scheduleIdleWarmup();
      this.emitSnapshotNow();
    } catch (err) {
      this.pushRenderError(err instanceof Error ? err.message : 'WebGLRenderer initialization failed');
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

    // Sample botanical surface formations ONCE cleanly into CPU cache
    this.ensureBotanicalFormations();

    const firstPhoto = this.getOrCreateFormation('photo:0');
    const budgets = this.quality.getSubsystemBudgets();
    this.particleEngine = new ParticleEngine(
      PARTICLE_BUFFER_CAPACITY,
      firstPhoto,
      firstPhoto,
    );
    this.particleEngine.setActiveParticleCount(budgets.photoParticleCount);
    this.particleEngine.setRenderMode(this.qualityOverrides.particleRenderMode);
    this.scene.add(this.particleEngine.getObject());

    this.photoSurface = new PhotoSurface();
    this.scene.add(this.photoSurface.getObject());

    this.galleryEngine = new MemoryGalleryEngine();
    this.galleryEngine.getRoot().visible = false;
    this.scene.add(this.galleryEngine.getRoot());

    this.crystalEngine = new CrystalMemoryEngine();
    this.crystalEngine.getRoot().visible = false;
    this.scene.add(this.crystalEngine.getRoot());

    this.ribbonEngine = new LivingRibbonEngine();
    this.scene.add(this.ribbonEngine.getObject());

    this.memoryOrbitEngine = new MemoryOrbitEngine();
    this.memoryOrbitEngine.setPerSlotBudget(getPerMemoryParticleBudget(presetConfig.id));
    this.scene.add(this.memoryOrbitEngine.getObject());
    this.rebuildOrbitCluster();

    this.rebuildMosaic();
  }

  private disposeSceneObjects(): void {
    if (this.scene) {
      if (this.flowerEngine) this.scene.remove(this.flowerEngine.getRoot());
      if (this.photoSurface) this.scene.remove(this.photoSurface.getObject());
      if (this.particleEngine) this.scene.remove(this.particleEngine.getObject());
      if (this.galleryEngine) this.scene.remove(this.galleryEngine.getRoot());
      if (this.mosaicEngine) this.scene.remove(this.mosaicEngine.getRoot());
      if (this.crystalEngine) this.scene.remove(this.crystalEngine.getRoot());
      if (this.ribbonEngine) this.scene.remove(this.ribbonEngine.getObject());
      if (this.memoryOrbitEngine) this.scene.remove(this.memoryOrbitEngine.getObject());
      if (this.environment) this.scene.remove(this.environment.getRoot());
    }

    this.flowerEngine?.dispose();
    this.flowerEngine = null;

    this.photoSurface?.dispose();
    this.photoSurface = null;

    this.particleEngine?.dispose();
    this.particleEngine = null;

    this.galleryEngine?.dispose();
    this.galleryEngine = null;

    this.mosaicEngine?.dispose();
    this.mosaicEngine = null;

    this.crystalEngine?.dispose();
    this.crystalEngine = null;

    this.ribbonEngine?.dispose();
    this.ribbonEngine = null;

    this.memoryOrbitEngine?.dispose();
    this.memoryOrbitEngine = null;

    this.environment?.dispose();
    this.environment = null;
  }

  private onCollectionMutated(): void {
    const count = this.assetManager.getPhotoCount();
    this.activeSlotIndices = [
      0,
      count > 1 ? 1 : 0,
      count > 2 ? 2 : count > 1 ? 1 : 0,
    ];
    this.formationCache.clear();
    this.particleEngine?.invalidateCacheKeys();
    this.focusedPhoto = null;
    this.orbitFocusedSlot = null;
    this.rebuildOrbitCluster();
    this.rebuildMosaic();
    this.emitSnapshotNow();
  }

  private rebuildOrbitCluster(): void {
    if (!this.memoryOrbitEngine || this.disposed) return;
    const buffers: ParticleFormationBuffer[] = [];
    for (let s = 0; s < ORBIT_SLOT_COUNT; s++) {
      buffers.push(this.getOrCreateFormation(`photo:${s}`));
    }
    this.memoryOrbitEngine.setSlotFormations(buffers);
  }

  private ensureBotanicalFormations(): void {
    if (!this.flowerEngine || (this.flowerBudBuffer && this.flowerDetachedBuffer)) return;
    this.quality.markCpuSetupFrame('Botanical surface sampling');
    const sampled = sampleFlowerTargets(
      this.flowerEngine.getPetalConfigs(),
      PARTICLE_BUFFER_CAPACITY,
    );
    this.flowerBudBuffer = {
      key: 'rosebud',
      positions: sampled.positions,
      colors: sampled.colors,
      particleCount: sampled.particleCount,
    };
    this.flowerDetachedBuffer = {
      key: 'detached-petals',
      positions: sampled.detachedPositions,
      colors: sampled.colors,
      particleCount: sampled.particleCount,
    };
  }

  /**
   * Resolves formation targets for any key ('photo:<beat>', 'rosebud', 'detached-petals')
   * using a bounded LRU-like map capped at MAX_FORMATION_CACHE_ENTRIES.
   */
  private getOrCreateFormation(key: string): ParticleFormationBuffer {
    if (key.startsWith('typography:')) {
      if (!this.typographyBuffer) {
        this.typographyBuffer = sampleTextGlyphFormation({
          headline: 'Happy Birthday',
          recipientName: this.tuning.recipientName,
          particleCount: PARTICLE_BUFFER_CAPACITY,
          isNarrowViewport: this.viewportWidth < 768,
        });
      }
      return this.typographyBuffer;
    }
    if (key === 'heart-3d') {
      if (!this.heartBuffer) {
        this.heartBuffer = sampleHeartFormation(PARTICLE_BUFFER_CAPACITY, {
          key: 'heart-3d',
          luminousGoldMix: 0.25,
          seed: 9142027,
        });
      }
      return this.heartBuffer;
    }
    if (key === 'heart-luminous') {
      if (!this.heartLuminousBuffer) {
        this.heartLuminousBuffer = sampleHeartFormation(PARTICLE_BUFFER_CAPACITY, {
          key: 'heart-luminous',
          luminousGoldMix: 0.80,
          seed: 9142029,
        });
      }
      return this.heartLuminousBuffer;
    }
    if (key === 'rosebud') {
      this.ensureBotanicalFormations();
      if (this.flowerBudBuffer) return this.flowerBudBuffer;
    }
    if (key === 'detached-petals') {
      this.ensureBotanicalFormations();
      if (this.flowerDetachedBuffer) return this.flowerDetachedBuffer;
    }

    const cached = this.formationCache.get(key);
    if (cached) {
      // Refresh LRU insertion order
      this.formationCache.delete(key);
      this.formationCache.set(key, cached);
      return cached;
    }

    this.quality.markCpuSetupFrame(`Sampled ${key}`);
    const seqPlan = this.assetManager.getSequencePlan();
    const beatStr = key.startsWith('photo:') ? key.slice(6) : '0';
    const beatNum = Math.max(0, Number.parseInt(beatStr, 10) || 0);
    const photoIdx = seqPlan.slotIndices[beatNum] ?? 0;

    const sampled = this.assetManager.buildSampledDataset(
      photoIdx,
      PARTICLE_BUFFER_CAPACITY,
    );
    const buffer: ParticleFormationBuffer = {
      key,
      positions: sampled.positions,
      colors: sampled.colors,
      features: sampled.features,
      particleCount: sampled.particleCount,
    };

    if (this.formationCache.size >= MAX_FORMATION_CACHE_ENTRIES) {
      const oldestKey = this.formationCache.keys().next().value;
      if (oldestKey) {
        this.formationCache.delete(oldestKey);
      }
    }
    this.formationCache.set(key, buffer);
    return buffer;
  }

  private rebuildMosaic(): void {
    if (!this.scene || this.disposed) return;

    const records = this.assetManager.getRecords();
    if (records.length === 0) return;

    const seqPlan = this.assetManager.getSequencePlan();
    const mosaicIdx = this.assetManager.resolveWrappedIndex(seqPlan.mosaicTargetIndex);
    const heroPhoto = records[mosaicIdx];
    const signatures = computeTileColorSignatures(records);
    const preset = this.quality.getPresetConfig();
    const scale = Math.sqrt(Math.max(0.45, Math.min(1.6, this.tuning.mosaicTileBudget)));

    const assignment = assignMosaicTiles({
      heroPhoto,
      signatures,
      cols: Math.round(preset.mosaicCols * scale),
      rows: Math.round(preset.mosaicRows * scale),
      tintStrength: this.tuning.mosaicTintStrength,
    });
    const atlas = this.assetManager.getOrCreateTileAtlas();

    if (this.mosaicEngine) {
      this.mosaicEngine.setAssignment(assignment, atlas.texture);
    } else {
      this.mosaicEngine = new MosaicEngine(assignment, atlas.texture);
      this.mosaicEngine.getRoot().visible = false;
      this.scene.add(this.mosaicEngine.getRoot());
    }
  }

  private scheduleIdleWarmup(): void {
    if (typeof window === 'undefined' || this.disposed) return;
    if (this.idleWarmupTimerId !== null) {
      window.clearTimeout(this.idleWarmupTimerId);
    }
    this.idleWarmupIndex = 1;
    const step = () => {
      if (this.disposed || this.webglStatus !== 'ready') return;
      if (this.idleWarmupIndex <= 6) {
        this.getOrCreateFormation(`photo:${this.idleWarmupIndex}`);
        this.idleWarmupIndex += 1;
        this.idleWarmupTimerId = window.setTimeout(step, 160);
      } else {
        this.getOrCreateFormation('heart-3d');
        this.idleWarmupTimerId = null;
      }
    };
    this.idleWarmupTimerId = window.setTimeout(step, 420);
  }

  /**
   * O(1) quality scaling without buffer re-sampling on preset switches,
   * while deferring expensive Mosaic grid changes until outside mosaic views.
   */
  private applyQualityChangesSafely(): void {
    const config = this.quality.getPresetConfig();
    const budgets = this.quality.getSubsystemBudgets();
    this.environment?.applyQualityConfig(config);
    this.particleEngine?.setActiveParticleCount(budgets.photoParticleCount);
    this.memoryOrbitEngine?.setPerSlotBudget(budgets.orbitPerMemoryCap);
    this.pendingMosaicRebuild = true;
    this.syncViewportSize();
  }

  /**
   * Scene-aware tap router:
   * Dismiss focus -> Dev inspection gallery/mosaic pick -> Orbit memory focus ->
   * Projected localized Heart SDF tap (photo appreciation) or Living Botanical bend (flower chapters).
   */
  private handleConfirmedTap(ndcX: number, ndcY: number, sequence: number): void {
    if (sequence === this.lastAppliedTapSequence) return;
    this.lastAppliedTapSequence = sequence;

    const camera = this.cameraDirector.getCamera();

    // Priority 1: dismiss active focused gallery/mosaic/orbit inspect
    if (this.focusedPhoto || this.orbitFocusedSlot !== null) {
      this.focusedPhoto = null;
      this.orbitFocusedSlot = null;
      this.emitSnapshotNow();
      return;
    }

    const ch = this.currentChoreography;

    // Priority 2: isolated dev gallery inspection card pick
    if (
      (ch.galleryVisibility > 0.35 || this.inspectionMode === 'gallery') &&
      this.galleryEngine
    ) {
      const pick = this.galleryEngine.pickMemoryAtNdc(ndcX, ndcY, camera);
      if (pick) {
        this.focusPhotoByIndex(pick.photoIndex, 'gallery');
        return;
      }
    }

    // Priority 3: isolated dev mosaic tile pick
    if (
      ((ch.mosaicVisibility > 0.35 && ch.mosaicAssemblyProgress >= 0.72 && ch.mosaicHeroFade < 0.5) ||
        (this.inspectionMode === 'mosaic' && this.inspectionProgress >= 0.72)) &&
      this.mosaicEngine
    ) {
      const tilePick = this.mosaicEngine.pickTileAtNdc(ndcX, ndcY, camera);
      if (tilePick) {
        this.focusPhotoByIndex(
          tilePick.tile.photoIndex,
          'mosaic',
          tilePick.tile.row + 1,
          tilePick.tile.col + 1,
        );
        return;
      }
    }

    // Priority 4: Gate 4R Orbit chapter -> tap orbiting particle photograph to highlight it cleanly
    if (ch.interactionMode === 'orbit' && ch.orbitVisibility > 0.35 && this.memoryOrbitEngine) {
      const slot = this.memoryOrbitEngine.pickOrbitSlotAtNdc(
        ndcX,
        ndcY,
        camera,
        this.elapsedSeconds,
        this.timeline.isReducedMotion(),
        this.viewportWidth / Math.max(1, this.viewportHeight),
      );
      if (slot !== null) {
        this.orbitFocusedSlot = slot;
        const seqPlan = this.assetManager.getSequencePlan();
        this.focusPhotoByIndex(seqPlan.slotIndices[slot] ?? 0, 'orbit');
        return;
      }
    }

    // Priority 5: project localized world ripple for scoped Photo Heart SDF or Botanical response
    this.cameraDirector.projectNdcToPlaneZ0(ndcX, ndcY, this.tapWorldPos);
  }

  private pushRenderError(message: string): void {
    if (!message || this.renderErrors.includes(message)) return;
    if (this.renderErrors.length >= 8) {
      this.renderErrors.shift();
    }
    this.renderErrors.push(message);
  }

  private detectHardwareCapabilities(gl: WebGL2RenderingContext): void {
    try {
      const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
      if (typeof maxTex === 'number' && Number.isFinite(maxTex)) {
        this.maxTextureSize = maxTex;
      }
      const ptRange = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) as
        | Float32Array
        | [number, number]
        | null;
      if (ptRange && ptRange.length >= 2) {
        this.pointSizeMin = Number(ptRange[0]) || 1;
        this.pointSizeMax = Number(ptRange[1]) || 1;
      }
      const highFmt = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
      const medFmt = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.MEDIUM_FLOAT);
      if (highFmt && highFmt.precision > 0) {
        this.shaderPrecisionLabel = `highp (${highFmt.precision}b)`;
      } else if (medFmt && medFmt.precision > 0) {
        this.shaderPrecisionLabel = `mediump (${medFmt.precision}b fallback)`;
      } else {
        this.shaderPrecisionLabel = 'lowp / unavailable';
      }
    } catch {
      this.shaderPrecisionLabel = 'Query error';
    }
  }

  private detectRendererName(gl: WebGL2RenderingContext): string {
    try {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) {
        const unmasked = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
        if (typeof unmasked === 'string' && unmasked.length > 0) return unmasked;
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
      this.renderer.setPixelRatio(this.quality.getEffectiveDpr());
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

    if (this.isAutoPlaying && !this.timeline.isReducedMotion() && !this.focusedPhoto) {
      const nextP = this.timeline.getRawProgress() + dtSeconds * 0.032;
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
      this.photoSurface
    ) {
      const timelineState = this.timeline.update(dtSeconds);
      const ch = evaluateUniverseChoreography(timelineState.visualProgress, {
        particleOnlyPhotos: this.tuning.particleOnlyPhotos,
      });
      this.currentChoreography = ch;

      this.quality.setSensitiveTransitionHold(
        ch.vortexEnergy > 0.25 || ch.separationProgress > 0.15,
      );
      if (this.quality.recordFrameTime(rawDtMs, nowMs)) {
        this.applyQualityChangesSafely();
      }
      // Rebuild mosaic tile geometry only when mosaic is off-screen or explicitly inspecting mosaic
      if (
        this.pendingMosaicRebuild &&
        (ch.mosaicVisibility < 0.05 || this.inspectionMode === 'mosaic')
      ) {
        this.pendingMosaicRebuild = false;
        this.rebuildMosaic();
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
        this.handleConfirmedTap(
          interactionState.lastDecision.tap.ndcX,
          interactionState.lastDecision.tap.ndcY,
          interactionState.lastDecision.tap.sequence,
        );
      }

      const dpr = this.quality.getEffectiveDpr();
      const aspect = this.viewportWidth / Math.max(1, this.viewportHeight);
      const records = this.assetManager.getRecords();
      const seqPlan = this.assetManager.getSequencePlan();

      if (this.labEnabled) {
        this.renderGraphicsLabScene(
          timelineState.reducedMotion,
          dpr,
          aspect,
          hover,
          disturbanceEnvelope,
        );
      } else if (this.inspectionMode !== 'none') {
        this.renderIsolatedInspectionMode(
          timelineState.reducedMotion,
          dpr,
          aspect,
          hover,
          disturbanceEnvelope,
        );
      } else {
        // Main continuous Gate 4 Photographic Universe
        const activePhotoIdx = seqPlan.slotIndices[ch.activePaletteBeat] ?? 0;
        const nextBeatIdx = Math.min(seqPlan.slotIndices.length - 1, ch.activePaletteBeat + 1);
        const nextPhotoIdx = seqPlan.slotIndices[nextBeatIdx] ?? 0;
        const activeRec = records[activePhotoIdx] ?? records[0];
        const nextRec = records[nextPhotoIdx] ?? activeRec;

        const focusRec = this.focusedPhoto
          ? records[this.focusedPhoto.photoIndex] ?? activeRec
          : null;
        const displayRec = focusRec ?? (ch.activePhotoBeat !== null
          ? records[seqPlan.slotIndices[ch.activePhotoBeat] ?? 0] ?? activeRec
          : activeRec);

        const planeSize = computePortraitPlaneSize(displayRec.width, displayRec.height);
        this.activePhotoWorldWidth = planeSize.planeWidth;

        this.cameraDirector.update({
          visualProgress: timelineState.visualProgress,
          elapsedSeconds: this.elapsedSeconds,
          hoverX: hover.x,
          hoverY: hover.y,
          reducedMotion: timelineState.reducedMotion,
          planeWidth: planeSize.planeWidth,
          planeHeight: planeSize.planeHeight,
          vortexEnergy: ch.vortexEnergy,
          restingCalmness: ch.restingCalmness,
          flowerOpacity: ch.flowerOpacity,
          flowerFormMorph: ch.flowerFormMorph,
          orbitVisibility: ch.orbitVisibility,
          macroWeight: ch.macroWeight,
          separationProgress: ch.separationProgress,
          celestialShift: ch.particleCelestialMix,
          galleryVisibility: ch.galleryVisibility,
          galleryFocused: Boolean(this.focusedPhoto),
          crystalVisibility: ch.crystalVisibility,
          ribbonVisibility: ch.ribbonVisibility,
          mosaicVisibility: ch.mosaicVisibility,
          mosaicAssemblyProgress: ch.mosaicAssemblyProgress,
          mosaicHeroFade: ch.mosaicHeroFade,
        });

        this.environment.update({
          visualProgress: timelineState.visualProgress,
          elapsedSeconds: this.elapsedSeconds,
          pixelRatio: dpr,
          reducedMotion: timelineState.reducedMotion,
          disturbanceEnvelope,
          tapWorldPos: this.tapWorldPos,
          vortexEnergy: ch.vortexEnergy,
          restingCalmness: ch.restingCalmness,
          celestialShift: ch.particleCelestialMix,
          envWeights: ch.envWeights,
          activePhotoPalette: activeRec.palette,
          nextPhotoPalette: nextRec.palette,
          photoBlendT: 0.15,
          photoBeatIndex: ch.activePaletteBeat,
          photoEnvOverride: activeRec.envOverride,
          atmosphereOverride: this.qualityOverrides.atmosphereOverride,
          opticalEffectsEnabled:
            this.qualityOverrides.opticalEffectsEnabled &&
            this.quality.getSubsystemBudgets().opticalEffectsEnabled,
          tuning: this.tuning,
        });

        const lighting = this.environment.getLightingSnapshot();

        // Preload upcoming formation before transition boundaries while resting calmly
        if (ch.activePhotoBeat !== null && ch.activePhotoBeat < 6) {
          this.getOrCreateFormation(`photo:${ch.activePhotoBeat + 1}`);
        } else if (ch.activePhotoBeat === 6) {
          this.ensureBotanicalFormations();
        }

        // Update dynamic dual-buffer ParticleEngine without allocating per-frame arrays
        const srcBuf = this.getOrCreateFormation(ch.srcFormationKey);
        const dstBuf = this.getOrCreateFormation(ch.dstFormationKey);
        this.particleEngine.ensureFormationPair(srcBuf, dstBuf);
        this.particleEngine.getObject().visible = true;
        const heartHalfExtent =
          planeSize.planeWidth * 0.145 * Math.max(0.4, this.tuning.disturbanceRadius / 0.78);
        const particleTapEnv =
          ch.interactionMode === 'photo-heart' || ch.interactionMode === 'typography'
            ? disturbanceEnvelope
            : ch.interactionMode === 'transit'
              ? disturbanceEnvelope * 0.15
              : 0;
        const photoScreenH = this.cameraDirector.computePhotoScreenHeightPx(
          planeSize.planeHeight,
          this.viewportHeight,
        );
        this.particleEngine.update({
          localT: ch.particleLocalT,
          mode: ch.particleMode,
          elapsedSeconds: this.elapsedSeconds,
          pixelRatio: dpr,
          aspect,
          reducedMotion: timelineState.reducedMotion,
          sharpOpacity: this.focusedPhoto && !this.tuning.particleOnlyPhotos ? 1.0 : ch.sharpPhotoOpacity,
          particleVisibility:
            ch.interactionMode === 'orbit' && this.orbitFocusedSlot !== null
              ? 0.0
              : ch.particleVisibility,
          ambientMix: ch.particleAmbientMix,
          celestialMix: ch.particleCelestialMix,
          restingLock: ch.particleRestingLock,
          heartHalfExtent,
          heartActive: ch.interactionMode === 'photo-heart',
          photoScreenHeightPx: photoScreenH,
          photoAspect: displayRec.aspect,
          particleSizeScale: this.qualityOverrides.particleSizeScale,
          tapWorldPos: this.tapWorldPos,
          disturbanceEnvelope: particleTapEnv,
          tuning: this.tuning,
        });

        // Living Botanical Evolution: Rose -> Petal Vortex -> Sacred Blush Lotus -> Celestial Flower
        if (this.flowerEngine) {
          const budgets = this.quality.getSubsystemBudgets();
          this.flowerEngine.update({
            config: {
              ...DEFAULT_FLOWER_INSPECTION_STATE.config,
              petalCount: budgets.petalCount,
              bloomProgress: ch.bloomProgress,
              separationProgress: ch.separationProgress,
            },
            elapsedSeconds: this.elapsedSeconds,
            reducedMotion: timelineState.reducedMotion,
            opacity: this.orbitFocusedSlot !== null ? 0.18 : ch.flowerOpacity,
            scale: ch.flowerScale,
            celestialShift: ch.particleCelestialMix,
            formMorph: ch.flowerFormMorph,
            improvedBotanical: this.qualityOverrides.improvedBotanicalEnabled,
            opticalEffectsEnabled:
              this.qualityOverrides.opticalEffectsEnabled && budgets.opticalEffectsEnabled,
            tapStrength: ch.interactionMode === 'botanical' ? disturbanceEnvelope : 0,
            tapWorldPos: this.tapWorldPos,
            lighting,
          });
        }

        // Gate 4R Final 7 Orbiting Particle Memories (1 pooled GPU Points draw call)
        this.memoryOrbitEngine?.update({
          opacity: ch.orbitVisibility,
          emergence: ch.orbitEmergence,
          elapsedSeconds: this.elapsedSeconds,
          pixelRatio: dpr,
          aspect,
          reducedMotion: timelineState.reducedMotion,
          focusedSlot: this.orbitFocusedSlot,
        });

        // Gate 4C Silk Ribbons & Crystal enclosure
        this.ribbonEngine?.update({
          visibility: this.focusedPhoto ? 0 : ch.ribbonVisibility,
          revealProgress: ch.ribbonReveal,
          waveAmp: this.tuning.ribbonWaveAmp,
          widthScale: this.tuning.ribbonWidth,
          elapsedSeconds: this.elapsedSeconds,
          reducedMotion: timelineState.reducedMotion,
          keyLightDir: lighting.keyDir,
        });

        this.crystalEngine?.update({
          visibility: this.focusedPhoto ? 0 : ch.crystalVisibility,
          revealProgress: ch.crystalReveal,
          iorRim: this.tuning.crystalIorRim,
          separationScale: this.tuning.crystalSeparation,
          elapsedSeconds: this.elapsedSeconds,
          reducedMotion: timelineState.reducedMotion,
          keyLightDir: lighting.keyDir,
        });

        // Gate 4A Spatial 3D Memory Gallery
        if (this.galleryEngine) {
          const galleryActive =
            ch.galleryVisibility > 0.004 &&
            (!this.focusedPhoto || this.focusedPhoto.source === 'gallery');
          if (galleryActive) {
            const galleryDescriptors = seqPlan.slotIndices.map((idx) => {
              const r = records[idx] ?? records[0];
              return {
                photoIndex: idx,
                width: r.width,
                height: r.height,
                texture: this.assetManager.getOrCreateTexture(idx),
              };
            });
            this.galleryEngine.update({
              visibility: ch.galleryVisibility,
              galleryProgress: ch.galleryProgress,
              spacing: this.tuning.gallerySpacing,
              aspect,
              elapsedSeconds: this.elapsedSeconds,
              reducedMotion: timelineState.reducedMotion,
              focusedPhotoIndex: this.focusedPhoto ? this.focusedPhoto.photoIndex : null,
              descriptors: galleryDescriptors,
            });
          } else {
            this.galleryEngine.update({
              visibility: 0,
              galleryProgress: 0,
              spacing: this.tuning.gallerySpacing,
              aspect,
              elapsedSeconds: this.elapsedSeconds,
              reducedMotion: timelineState.reducedMotion,
              focusedPhotoIndex: null,
              descriptors: [],
            });
          }
        }

        // Gate 4B Instanced Living Mosaic (cleanly hides grid during focused tile inspection so planes never z-overlap)
        this.mosaicEngine?.update({
          opacity: this.focusedPhoto ? 0 : ch.mosaicVisibility,
          assemblyProgress: ch.mosaicAssemblyProgress,
          heroFade: ch.mosaicHeroFade,
          elapsedSeconds: this.elapsedSeconds,
          reducedMotion: timelineState.reducedMotion,
        });

        // Pre-warm upcoming gallery textures across Silk Ribbon reveal to prevent first-gallery-frame decode spike
        if (ch.ribbonVisibility > 0.25 && records.length > 0) {
          for (const idx of seqPlan.slotIndices.slice(0, 4)) {
            this.assetManager.getOrCreateTexture(idx);
          }
        }

        // Sharp untinted resting PhotoSurface (renders crisp active photo OR focused mosaic tile inspect!)
        const showFocusPlane = this.focusedPhoto?.source === 'mosaic';
        const sharpTargetIdx = showFocusPlane
          ? this.focusedPhoto!.photoIndex
          : ch.activePhotoBeat !== null
            ? seqPlan.slotIndices[ch.activePhotoBeat] ?? 0
            : -1;
        const sharpSample = sharpTargetIdx >= 0 ? records[sharpTargetIdx] ?? null : null;
        const sharpSize = sharpSample
          ? computePortraitPlaneSize(sharpSample.width, sharpSample.height)
          : { planeWidth: 1, planeHeight: 1 };

        this.photoSurface.update({
          texture:
            sharpTargetIdx >= 0 ? this.assetManager.getOrCreateTexture(sharpTargetIdx) : null,
          planeWidth: sharpSize.planeWidth,
          planeHeight: sharpSize.planeHeight,
          opacity: showFocusPlane ? 1.0 : this.focusedPhoto ? 0 : ch.sharpPhotoOpacity,
          tapWorldPos: this.tapWorldPos,
          disturbanceRadius: this.tuning.disturbanceRadius,
          disturbanceEnvelope: showFocusPlane ? 0 : disturbanceEnvelope,
        });

        // Periodic bounded texture release when far outside gallery/mosaic so GPU RAM stays lean
        if (ch.galleryVisibility < 0.01 && ch.mosaicVisibility < 0.01 && records.length > 5) {
          const keep = new Set<number>([activePhotoIdx, nextPhotoIdx]);
          if (sharpTargetIdx >= 0) keep.add(sharpTargetIdx);
          if (this.focusedPhoto) keep.add(this.focusedPhoto.photoIndex);
          this.assetManager.releaseUnusedFullTextures(keep);
        }
      }

      this.renderer.render(this.scene, this.cameraDirector.getCamera());

      this.glErrorCheckCounter += 1;
      if (this.glErrorCheckCounter <= 10 || this.glErrorCheckCounter % 30 === 0) {
        const gl = this.renderer.getContext();
        const glErr = gl.getError();
        if (glErr !== gl.NO_ERROR) {
          this.pushRenderError(`WebGL error code: 0x${glErr.toString(16)}`);
        }
      }

      const chapterChanged =
        timelineState.activeChapterIndex !== this.lastEmittedChapterIndex;
      const sharpChanged = ch.activePhotoBeat !== this.lastEmittedSharpBeat;
      if (chapterChanged || sharpChanged || nowMs - this.lastSnapshotEmitMs >= 100) {
        this.lastEmittedChapterIndex = timelineState.activeChapterIndex;
        this.lastEmittedSharpBeat = ch.activePhotoBeat;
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

  private renderIsolatedInspectionMode(
    reducedMotion: boolean,
    dpr: number,
    aspect: number,
    hover: { x: number; y: number },
    disturbanceEnvelope: number,
  ): void {
    if (!this.environment || !this.particleEngine || !this.photoSurface) return;

    const records = this.assetManager.getRecords();
    const seqPlan = this.assetManager.getSequencePlan();
    const primaryRec = records[seqPlan.mosaicTargetIndex] ?? records[0];

    this.particleEngine.getObject().visible = false;
    this.photoSurface.getObject().visible = false;
    this.flowerEngine?.update({
      config: this.flowerInspection.config,
      elapsedSeconds: this.elapsedSeconds,
      reducedMotion,
      opacity: this.inspectionMode === 'flower' ? 1.0 : 0,
      celestialShift: 0,
      tapStrength: disturbanceEnvelope,
      tapWorldPos: this.tapWorldPos,
    });
    this.galleryEngine?.update({
      visibility: 0,
      galleryProgress: 0,
      spacing: this.tuning.gallerySpacing,
      aspect,
      elapsedSeconds: this.elapsedSeconds,
      reducedMotion,
      focusedPhotoIndex: null,
      descriptors: [],
    });
    this.mosaicEngine?.update({
      opacity: 0,
      assemblyProgress: 0,
      heroFade: 0,
      elapsedSeconds: this.elapsedSeconds,
      reducedMotion,
    });
    this.crystalEngine?.update({
      visibility: 0,
      revealProgress: 0,
      iorRim: this.tuning.crystalIorRim,
      separationScale: this.tuning.crystalSeparation,
      elapsedSeconds: this.elapsedSeconds,
      reducedMotion,
    });
    this.ribbonEngine?.update({
      visibility: 0,
      revealProgress: 0,
      waveAmp: this.tuning.ribbonWaveAmp,
      widthScale: this.tuning.ribbonWidth,
      elapsedSeconds: this.elapsedSeconds,
      reducedMotion,
    });
    this.memoryOrbitEngine?.update({
      opacity: 0,
      emergence: 0,
      elapsedSeconds: this.elapsedSeconds,
      pixelRatio: dpr,
      aspect,
      reducedMotion,
      focusedSlot: null,
    });

    if (this.inspectionMode === 'flower') {
      this.cameraDirector.updateInspectionOrbit({
        distance: this.flowerInspection.cameraDistance,
        azimuthDeg: this.flowerInspection.cameraAzimuthDeg,
        elevationDeg: this.flowerInspection.cameraElevationDeg,
        targetY: this.flowerInspection.cameraTargetY,
        hoverX: hover.x,
        hoverY: hover.y,
        reducedMotion,
      });
    } else {
      const planeSize = computePortraitPlaneSize(primaryRec.width, primaryRec.height);
      const dist = this.inspectionMode === 'mosaic' && this.inspectionProgress > 0.72
        ? 5.0 - Math.sin(this.inspectionProgress * Math.PI) * 0.6
        : 5.2;
      this.cameraDirector.updateInspectionOrbit({
        distance: dist,
        azimuthDeg: this.inspectionMode === 'crystal' ? 16 : 0,
        elevationDeg: 6,
        targetY: 0,
        hoverX: hover.x,
        hoverY: hover.y,
        reducedMotion,
      });

      if (this.inspectionMode === 'gallery' && this.galleryEngine) {
        const descs = seqPlan.slotIndices.map((idx) => {
          const r = records[idx] ?? records[0];
          return {
            photoIndex: idx,
            width: r.width,
            height: r.height,
            texture: this.assetManager.getOrCreateTexture(idx),
          };
        });
        this.galleryEngine.update({
          visibility: 1,
          galleryProgress: this.inspectionProgress,
          spacing: this.tuning.gallerySpacing,
          aspect,
          elapsedSeconds: this.elapsedSeconds,
          reducedMotion,
          focusedPhotoIndex: this.focusedPhoto ? this.focusedPhoto.photoIndex : null,
          descriptors: descs,
        });
      } else if (this.inspectionMode === 'mosaic' && this.mosaicEngine) {
        const heroFade = Math.max(0, (this.inspectionProgress - 0.85) / 0.15);
        this.mosaicEngine.update({
          opacity: this.focusedPhoto ? 0.25 : 1.0,
          assemblyProgress: this.inspectionProgress,
          heroFade,
          elapsedSeconds: this.elapsedSeconds,
          reducedMotion,
        });
        if (this.focusedPhoto) {
          const fRec = records[this.focusedPhoto.photoIndex] ?? primaryRec;
          const fSize = computePortraitPlaneSize(fRec.width, fRec.height);
          this.photoSurface.update({
            texture: this.assetManager.getOrCreateTexture(this.focusedPhoto.photoIndex),
            planeWidth: fSize.planeWidth,
            planeHeight: fSize.planeHeight,
            opacity: 1,
            tapWorldPos: this.tapWorldPos,
            disturbanceRadius: this.tuning.disturbanceRadius,
            disturbanceEnvelope: 0,
          });
        }
      } else if (this.inspectionMode === 'crystal' && this.crystalEngine) {
        const idx = seqPlan.slotIndices[3] ?? 0;
        const r = records[idx] ?? primaryRec;
        const pSize = computePortraitPlaneSize(r.width, r.height);
        this.crystalEngine.update({
          visibility: 1,
          revealProgress: this.inspectionProgress,
          iorRim: this.tuning.crystalIorRim,
          separationScale: this.tuning.crystalSeparation,
          elapsedSeconds: this.elapsedSeconds,
          reducedMotion,
        });
        this.photoSurface.update({
          texture: this.assetManager.getOrCreateTexture(idx),
          planeWidth: pSize.planeWidth,
          planeHeight: pSize.planeHeight,
          opacity: Math.max(0.15, Math.min(1, (this.inspectionProgress - 0.25) / 0.5)),
          tapWorldPos: this.tapWorldPos,
          disturbanceRadius: this.tuning.disturbanceRadius,
          disturbanceEnvelope,
        });
      } else if (this.inspectionMode === 'ribbon' && this.ribbonEngine) {
        const idx = seqPlan.slotIndices[2] ?? 0;
        const r = records[idx] ?? primaryRec;
        const pSize = computePortraitPlaneSize(r.width, r.height);
        this.ribbonEngine.update({
          visibility: 1,
          revealProgress: this.inspectionProgress,
          waveAmp: this.tuning.ribbonWaveAmp,
          widthScale: this.tuning.ribbonWidth,
          elapsedSeconds: this.elapsedSeconds,
          reducedMotion,
        });
        this.photoSurface.update({
          texture: this.assetManager.getOrCreateTexture(idx),
          planeWidth: pSize.planeWidth,
          planeHeight: pSize.planeHeight,
          opacity: Math.max(0.08, Math.min(1, (this.inspectionProgress - 0.35) / 0.5)),
          tapWorldPos: this.tapWorldPos,
          disturbanceRadius: this.tuning.disturbanceRadius,
          disturbanceEnvelope,
        });
      } else {
        void planeSize;
      }
    }

    this.environment.update({
      visualProgress: 0.5,
      elapsedSeconds: this.elapsedSeconds,
      pixelRatio: dpr,
      reducedMotion,
      disturbanceEnvelope,
      tapWorldPos: this.tapWorldPos,
      vortexEnergy: 0.25,
      restingCalmness: 0.25,
      celestialShift: 0,
      envWeights: {
        midnight: this.inspectionMode === 'mosaic' ? 0.35 : 0.15,
        bloom: this.inspectionMode === 'flower' ? 0.85 : 0.1,
        petals: 0,
        celestial: 0,
        photoStillness: this.inspectionMode === 'gallery' ? 0.7 : 0.1,
        crystal: this.inspectionMode === 'crystal' ? 0.85 : 0,
        silk: this.inspectionMode === 'ribbon' ? 0.85 : 0,
      },
      activePhotoPalette: primaryRec.palette,
      tuning: { ...this.tuning, paletteMode: 'photo-adaptive', showCalibrationCore: false },
    });
  }

  /**
   * Isolated 8-scene Cinematic Graphics Laboratory (`?lab=graphics`) sharing the
   * persistent renderer, shaders, and budgets for direct A/B mobile & desktop visual tuning.
   */
  private renderGraphicsLabScene(
    reducedMotion: boolean,
    dpr: number,
    aspect: number,
    hover: { x: number; y: number },
    disturbanceEnvelope: number,
  ): void {
    if (!this.environment || !this.particleEngine || !this.photoSurface) return;

    const records = this.assetManager.getRecords();
    const seqPlan = this.assetManager.getSequencePlan();
    const beatIdx = this.activeSlotIndices[0] ?? 0;
    const activeIdx = seqPlan.slotIndices[beatIdx] ?? 0;
    const rec = records[activeIdx] ?? records[0];
    const planeSize = computePortraitPlaneSize(rec.width, rec.height);
    this.activePhotoWorldWidth = planeSize.planeWidth;

    const budgets = this.quality.getSubsystemBudgets();
    const opticalOn =
      this.qualityOverrides.opticalEffectsEnabled && budgets.opticalEffectsEnabled;
    const impBot = this.qualityOverrides.improvedBotanicalEnabled;

    this.photoSurface.getObject().visible = false;
    this.galleryEngine?.update({
      visibility: 0,
      galleryProgress: 0,
      spacing: 1,
      aspect,
      elapsedSeconds: this.elapsedSeconds,
      reducedMotion,
      focusedPhotoIndex: null,
      descriptors: [],
    });
    this.mosaicEngine?.update({
      opacity: 0,
      assemblyProgress: 0,
      heroFade: 0,
      elapsedSeconds: this.elapsedSeconds,
      reducedMotion,
    });
    this.crystalEngine?.update({
      visibility: 0,
      revealProgress: 0,
      iorRim: 1,
      separationScale: 1,
      elapsedSeconds: this.elapsedSeconds,
      reducedMotion,
    });
    this.ribbonEngine?.update({
      visibility: 0,
      revealProgress: 0,
      waveAmp: 1,
      widthScale: 1,
      elapsedSeconds: this.elapsedSeconds,
      reducedMotion,
    });

    let particleVisible = false;
    let srcKey = 'photo:0';
    let dstKey = 'photo:0';
    const localT = 1;
    let restingLock = 1;
    let ambientMix = 0;
    let heartActive = false;
    let forceTapEnv = disturbanceEnvelope;
    let flowerOpacity = 0;
    let bloomProgress = 0.84;
    let separationProgress = 0;
    let formMorph = 0;
    let celShift = 0;
    let orbitOpacity = 0;
    let atmPreset = this.qualityOverrides.atmosphereOverride;

    const photoDist = Math.max(4.6, this.labCameraDistance || (aspect < 0.78 ? 5.25 : 4.75));
    let camAz = this.labCameraAzimuthDeg;
    let camEl = this.labCameraElevationDeg;
    let camDist = photoDist;
    let camTargetY = 0;

    switch (this.labScene) {
      case 'typography':
        particleVisible = true;
        srcKey = 'typography:happy-birthday';
        dstKey = 'typography:happy-birthday';
        camAz = 0;
        camEl = 0;
        if (atmPreset === 'auto') atmPreset = 'celestial-midnight';
        break;
      case 'photo':
        particleVisible = true;
        srcKey = `photo:${beatIdx}`;
        dstKey = `photo:${beatIdx}`;
        camAz = 0;
        camEl = 0;
        if (atmPreset === 'auto') atmPreset = 'photographic-stillness';
        break;
      case 'heart-tap':
        particleVisible = true;
        srcKey = `photo:${beatIdx}`;
        dstKey = `photo:${beatIdx}`;
        camAz = 0;
        camEl = 0;
        heartActive = true;
        forceTapEnv =
          disturbanceEnvelope > 0.02
            ? disturbanceEnvelope
            : 0.45 + 0.45 * Math.sin(this.elapsedSeconds * 1.8);
        if (atmPreset === 'auto') atmPreset = 'photographic-stillness';
        break;
      case 'rose':
        flowerOpacity = 1;
        bloomProgress = 0.88;
        camDist = this.labCameraDistance || 3.4;
        camTargetY = 0.04;
        if (atmPreset === 'auto') atmPreset = 'botanical-crimson';
        break;
      case 'petals':
        flowerOpacity = 1;
        bloomProgress = 0.96;
        separationProgress = 0.56;
        camDist = this.labCameraDistance || 4.1;
        camEl = 16;
        if (atmPreset === 'auto') atmPreset = 'botanical-crimson';
        break;
      case 'atmosphere':
        particleVisible = true;
        srcKey = 'typography:happy-birthday';
        dstKey = 'typography:happy-birthday';
        restingLock = 0.35;
        ambientMix = 0.72;
        camAz = 0;
        camEl = 6;
        if (atmPreset === 'auto') atmPreset = 'botanical-crimson';
        break;
      case 'celestial':
        flowerOpacity = 1;
        bloomProgress = 1.0;
        formMorph = 2.0;
        celShift = 1.0;
        camDist = this.labCameraDistance || 3.65;
        camEl = 28;
        if (atmPreset === 'auto') atmPreset = 'celestial-midnight';
        break;
      case 'combined':
        flowerOpacity = 1;
        bloomProgress = 1.0;
        formMorph = 2.0;
        celShift = 1.0;
        orbitOpacity = 1;
        camAz = 8;
        camEl = 16;
        camDist = this.labCameraDistance || (aspect < 0.78 ? 5.3 : 4.75);
        if (atmPreset === 'auto') atmPreset = 'celestial-midnight';
        break;
    }

    this.cameraDirector.updateInspectionOrbit({
      distance: camDist,
      azimuthDeg: camAz,
      elevationDeg: camEl,
      targetY: camTargetY,
      hoverX: hover.x,
      hoverY: hover.y,
      reducedMotion,
    });

    this.environment.update({
      visualProgress: celShift > 0.5 ? 0.92 : 0.76,
      elapsedSeconds: this.elapsedSeconds,
      pixelRatio: dpr,
      reducedMotion,
      disturbanceEnvelope: forceTapEnv,
      tapWorldPos: this.tapWorldPos,
      vortexEnergy: separationProgress,
      restingCalmness: particleVisible && flowerOpacity === 0 ? 0.85 : 0.25,
      celestialShift: celShift,
      envWeights: {
        midnight: atmPreset === 'celestial-midnight' ? 0.4 : 0.1,
        bloom: atmPreset === 'botanical-crimson' ? 0.8 : 0.1,
        petals: separationProgress,
        celestial: celShift,
        photoStillness: atmPreset === 'photographic-stillness' ? 0.85 : 0.1,
        crystal: 0,
        silk: 0,
      },
      activePhotoPalette: rec.palette,
      atmosphereOverride: atmPreset,
      opticalEffectsEnabled: opticalOn,
      tuning: this.tuning,
    });

    const lighting = this.environment.getLightingSnapshot();

    this.particleEngine.getObject().visible = particleVisible;
    if (particleVisible) {
      const sBuf = this.getOrCreateFormation(srcKey);
      const dBuf = this.getOrCreateFormation(dstKey);
      this.particleEngine.ensureFormationPair(sBuf, dBuf);
      const screenH = this.cameraDirector.computePhotoScreenHeightPx(
        planeSize.planeHeight,
        this.viewportHeight,
      );
      this.particleEngine.update({
        localT,
        mode: 'photo-morph',
        elapsedSeconds: this.elapsedSeconds,
        pixelRatio: dpr,
        aspect,
        reducedMotion,
        sharpOpacity: 0,
        particleVisibility: 1,
        ambientMix,
        celestialMix: celShift,
        restingLock,
        heartHalfExtent: planeSize.planeWidth * 0.15,
        heartActive,
        photoScreenHeightPx: screenH,
        photoAspect: rec.aspect,
        particleSizeScale: this.qualityOverrides.particleSizeScale,
        tapWorldPos: this.tapWorldPos,
        disturbanceEnvelope: forceTapEnv,
        tuning: this.tuning,
      });
    }

    this.flowerEngine?.update({
      config: {
        ...DEFAULT_FLOWER_INSPECTION_STATE.config,
        petalCount: budgets.petalCount,
        bloomProgress,
        separationProgress,
      },
      elapsedSeconds: this.elapsedSeconds,
      reducedMotion,
      opacity: flowerOpacity,
      scale: 1,
      celestialShift: celShift,
      formMorph,
      improvedBotanical: impBot,
      opticalEffectsEnabled: opticalOn,
      tapStrength: disturbanceEnvelope,
      tapWorldPos: this.tapWorldPos,
      lighting,
    });

    this.memoryOrbitEngine?.update({
      opacity: orbitOpacity,
      emergence: orbitOpacity,
      elapsedSeconds: this.elapsedSeconds,
      pixelRatio: dpr,
      aspect,
      reducedMotion,
      focusedSlot: this.orbitFocusedSlot,
    });
  }

  private emitSnapshotNow(): void {
    const snapshot = this.getDiagnosticsSnapshot();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}
