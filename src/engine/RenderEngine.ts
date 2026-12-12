import * as THREE from 'three';
import { CameraDirector } from './CameraDirector.ts';
import { EnvironmentDirector } from './EnvironmentDirector.ts';
import { InteractionManager } from './InteractionManager.ts';
import { QualityManager } from './QualityManager.ts';
import { TimelineDirector } from './TimelineDirector.ts';
import type {
  EngineDiagnosticsSnapshot,
  GestureDecision,
  QualityMode,
  WebGLStatus,
} from './types.ts';

export type EngineSnapshotListener = (snapshot: EngineDiagnosticsSnapshot) => void;

export interface RenderEngineOptions {
  container: HTMLElement;
  reducedMotion?: boolean;
  initialQualityMode?: QualityMode;
}

/**
 * Authoritative single-renderer, single-loop WebGL 2 graphics engine.
 * Safe under React StrictMode double-mounts, background tab pauses,
 * resize/orientation shifts, and WebGL context loss/restoration.
 */
export class RenderEngine {
  private readonly container: HTMLElement;
  private readonly timeline: TimelineDirector;
  private readonly quality: QualityManager;
  private readonly cameraDirector: CameraDirector;
  private readonly listeners = new Set<EngineSnapshotListener>();

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private environment: EnvironmentDirector | null = null;
  private interaction: InteractionManager | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private rafId: number | null = null;
  private activeLoopCount = 0;
  private lastTickMs = 0;
  private elapsedSeconds = 0;
  private lastSnapshotEmitMs = 0;
  private lastEmittedChapterIndex = -1;

  private webglStatus: WebGLStatus = 'initializing';
  private webglVersionLabel = 'Unavailable';
  private rendererName = 'Unknown';
  private viewportWidth = 1;
  private viewportHeight = 1;
  private disposed = false;

  private readonly handleWindowScroll = (): void => {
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
    this.stopLoop();
    this.emitSnapshotNow();
  };

  private readonly handleContextRestored = (): void => {
    if (this.disposed || !this.renderer) return;
    this.webglStatus = 'ready';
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

    this.init();
  }

  public subscribe(listener: EngineSnapshotListener): () => void {
    this.listeners.add(listener);
    listener(this.getDiagnosticsSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public setReducedMotion(enabled: boolean): void {
    this.timeline.setReducedMotion(enabled);
    this.emitSnapshotNow();
  }

  public setQualityMode(mode: QualityMode): void {
    const changed = this.quality.setMode(mode, performance.now());
    if (changed && this.environment) {
      this.environment.applyQualityConfig(this.quality.getPresetConfig());
      this.syncViewportSize();
    }
    this.emitSnapshotNow();
  }

  public jumpToChapter(chapterId: string): void {
    const targetProgress =
      chapterId === 'arrival'
        ? 0
        : this.timeline.getChapterCenterProgress(chapterId);
    this.scrollToProgress(targetProgress);
  }

  public replayFromStart(): void {
    this.scrollToProgress(0);
    this.emitSnapshotNow();
  }

  public triggerAccessibleTap(): GestureDecision | null {
    if (!this.interaction) return null;
    const decision = this.interaction.triggerKeyboardTap(0, 0);
    this.emitSnapshotNow();
    return decision;
  }

  public getDiagnosticsSnapshot(): EngineDiagnosticsSnapshot {
    const info = this.renderer?.info;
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

    this.environment?.dispose();
    this.environment = null;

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

    // Verify WebGL 2 context availability before constructing THREE.WebGLRenderer.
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
      renderer.toneMappingExposure = 1.05;

      this.renderer = renderer;
      this.container.appendChild(canvas);

      this.webglVersionLabel = renderer.capabilities.isWebGL2 ? 'WebGL 2' : 'WebGL 1';
      this.rendererName = this.detectRendererName(testContext);
      this.webglStatus = 'ready';

      const scene = new THREE.Scene();
      this.scene = scene;

      this.environment = new EnvironmentDirector(this.quality.getPresetConfig());
      scene.add(this.environment.getRoot());

      this.interaction = new InteractionManager({
        targetElement: this.container,
        onDecision: () => {
          this.emitSnapshotNow();
        },
      });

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

  private scrollToProgress(progress: number): void {
    const docEl = document.documentElement;
    const viewportHeight = docEl.clientHeight || window.innerHeight;
    const maxScroll = Math.max(0, docEl.scrollHeight - viewportHeight);
    const targetTop = Math.round(maxScroll * Math.max(0, Math.min(1, progress)));
    window.scrollTo({
      top: targetTop,
      behavior: this.timeline.isReducedMotion() ? 'auto' : 'smooth',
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

    // Clamp delta time to prevent jumps after debugger pauses or tab throttling.
    const dtSeconds = Math.max(0.001, Math.min(rawDtMs / 1000, 0.05));
    this.elapsedSeconds += dtSeconds;

    if (this.webglStatus === 'ready' && this.renderer && this.scene && this.environment) {
      const presetChanged = this.quality.recordFrameTime(rawDtMs, nowMs);
      if (presetChanged) {
        this.environment.applyQualityConfig(this.quality.getPresetConfig());
        this.syncViewportSize();
      }

      const timelineState = this.timeline.update(dtSeconds);

      if (this.interaction) {
        this.interaction.update(dtSeconds, nowMs, timelineState.reducedMotion);
      }

      const hover = this.interaction?.getHoverOffset() ?? { x: 0, y: 0 };
      const interactionState = this.interaction?.getSnapshot(nowMs);

      this.cameraDirector.update(
        timelineState.visualProgress,
        this.elapsedSeconds,
        hover.x,
        hover.y,
        timelineState.reducedMotion,
      );

      this.environment.update({
        visualProgress: timelineState.visualProgress,
        elapsedSeconds: this.elapsedSeconds,
        pixelRatio: this.quality.getEffectiveDpr(),
        reducedMotion: timelineState.reducedMotion,
        disturbanceStrength: interactionState?.disturbanceStrength ?? 0,
        disturbanceOriginX: interactionState?.disturbanceOriginX ?? 0,
        disturbanceOriginY: interactionState?.disturbanceOriginY ?? 0,
      });

      this.renderer.render(this.scene, this.cameraDirector.getCamera());

      const chapterChanged =
        timelineState.activeChapterIndex !== this.lastEmittedChapterIndex;
      if (chapterChanged || nowMs - this.lastSnapshotEmitMs >= 100) {
        this.lastEmittedChapterIndex = timelineState.activeChapterIndex;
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
