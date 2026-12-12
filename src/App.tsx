import { useCallback, useEffect, useRef, useState } from 'react';
import { DevDiagnosticsPanel } from './components/DevDiagnosticsPanel.tsx';
import { ExperienceCanvas } from './components/ExperienceCanvas.tsx';
import { NarrativeOverlay } from './components/NarrativeOverlay.tsx';
import type { RenderEngine } from './engine/RenderEngine.ts';
import {
  DEFAULT_FLOWER_INSPECTION_STATE,
  DEFAULT_GATE2_TUNING,
  GATE2_CHAPTERS,
  type EngineDiagnosticsSnapshot,
  type FlowerInspectionState,
  type Gate2TuningParams,
  type PhotoMetadata,
  type QualityMode,
} from './engine/types.ts';

function getSystemReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const INITIAL_SNAPSHOT: EngineDiagnosticsSnapshot = {
  webglStatus: 'initializing',
  webglVersionLabel: 'WebGL 2',
  rendererName: 'Initializing',
  viewportWidth: 0,
  viewportHeight: 0,
  timeline: {
    rawProgress: 0,
    visualProgress: 0,
    velocity: 0,
    isSettled: true,
    scrollDirection: 0,
    activeChapterId: GATE2_CHAPTERS[0].id,
    activeChapterIndex: 0,
    chapterProgress: 0,
    reducedMotion: false,
  },
  quality: {
    mode: 'auto',
    activePreset: 'conservative',
    dpr: 1,
    rawDpr: 1,
    particleCount: 16000,
    ambientParticleCount: 900,
    medianFrameTimeMs: 0,
    p95FrameTimeMs: 0,
    approxFps: 0,
    sampleCount: 0,
  },
  interaction: {
    confirmedTapCount: 0,
    rejectedGestureCount: 0,
    lastDecision: null,
    disturbanceStrength: 0,
    disturbanceOriginX: 0,
    disturbanceOriginY: 0,
    isScrollQuiet: true,
    activePointerCount: 0,
  },
  activeSlotIndices: [0, 1, 2],
  photoCount: 3,
  activeSharpSlot: null,
  sharpPhotoOpacity: 0,
  isAutoPlaying: false,
  tuning: { ...DEFAULT_GATE2_TUNING },
  flowerInspection: {
    ...DEFAULT_FLOWER_INSPECTION_STATE,
    config: { ...DEFAULT_FLOWER_INSPECTION_STATE.config },
  },
  flowerStats: { petalCount: 38, vertexCount: 0 },
  drawCalls: 0,
  triangles: 0,
  points: 0,
  geometries: 0,
  textures: 0,
  activeLoopCount: 0,
};

export function App() {
  const engineRef = useRef<RenderEngine | null>(null);
  const [snapshot, setSnapshot] = useState<EngineDiagnosticsSnapshot>(INITIAL_SNAPSHOT);
  const [photos, setPhotos] = useState<PhotoMetadata[]>([]);
  const [reducedMotionOverride, setReducedMotionOverride] = useState<boolean | null>(null);
  const [systemReducedMotion, setSystemReducedMotion] = useState<boolean>(
    getSystemReducedMotion,
  );
  // Keep recipient-facing preview clean by default; toggle on demand via Controls pill.
  const [controlsVisible, setControlsVisible] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = (event: MediaQueryListEvent) => {
      setSystemReducedMotion(event.matches);
    };
    mediaQuery.addEventListener('change', handleChange);
    return () => {
      mediaQuery.removeEventListener('change', handleChange);
    };
  }, []);

  const effectiveReducedMotion = reducedMotionOverride ?? systemReducedMotion;

  const syncPhotoMetadata = useCallback((engine: RenderEngine | null) => {
    setPhotos(engine ? engine.getPhotoMetadata() : []);
  }, []);

  const handleEngineReady = useCallback(
    (engine: RenderEngine | null) => {
      engineRef.current = engine;
      syncPhotoMetadata(engine);
      if (engine && typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        if (params.get('inspect') === 'flower') {
          engine.updateFlowerInspection({ enabled: true });
        }
      }
    },
    [syncPhotoMetadata],
  );

  const handleSnapshot = useCallback((next: EngineDiagnosticsSnapshot) => {
    setSnapshot(next);
  }, []);

  const handleToggleReducedMotion = useCallback(() => {
    setReducedMotionOverride((prev) => {
      const current = prev ?? systemReducedMotion;
      return !current;
    });
  }, [systemReducedMotion]);

  const handleToggleControls = useCallback(() => {
    setControlsVisible((prev) => !prev);
  }, []);

  const handleJumpToChapter = useCallback((chapterId: string) => {
    engineRef.current?.jumpToChapter(chapterId);
  }, []);

  const handleScrubProgress = useCallback((progress: number) => {
    engineRef.current?.jumpToProgress(progress);
  }, []);

  const handleToggleAutoPlay = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setAutoPlaying(!snapshot.isAutoPlaying);
  }, [snapshot.isAutoPlaying]);

  const handleReplay = useCallback(() => {
    engineRef.current?.replayFromStart();
  }, []);

  const handleAccessibleTap = useCallback(() => {
    engineRef.current?.triggerAccessibleTap();
  }, []);

  const handleQualityModeChange = useCallback((mode: QualityMode) => {
    engineRef.current?.setQualityMode(mode);
  }, []);

  const handleAddLocalFiles = useCallback(
    async (files: FileList) => {
      const engine = engineRef.current;
      if (!engine) return { addedCount: 0, errors: ['Engine is not initialized.'] };
      const res = await engine.addLocalPhotos(files);
      syncPhotoMetadata(engine);
      return res;
    },
    [syncPhotoMetadata],
  );

  const handleReplacePhoto = useCallback(
    async (index: number, file: File) => {
      const engine = engineRef.current;
      if (!engine) return { addedCount: 0, errors: ['Engine is not initialized.'] };
      const res = await engine.replacePhotoAt(index, file);
      syncPhotoMetadata(engine);
      return res;
    },
    [syncPhotoMetadata],
  );

  const handleRemovePhoto = useCallback(
    (index: number) => {
      const engine = engineRef.current;
      if (!engine) return;
      engine.removePhotoAt(index);
      syncPhotoMetadata(engine);
    },
    [syncPhotoMetadata],
  );

  const handleResetDefaults = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.resetToSyntheticDefaults();
    syncPhotoMetadata(engine);
  }, [syncPhotoMetadata]);

  const handleAssignSlot = useCallback((slot: 0 | 1 | 2, photoIndex: number) => {
    engineRef.current?.setSlotPhotoIndex(slot, photoIndex);
  }, []);

  const handleUpdateTuning = useCallback((patch: Partial<Gate2TuningParams>) => {
    engineRef.current?.updateTuning(patch);
  }, []);

  const handleUpdateFlowerInspection = useCallback(
    (patch: Partial<FlowerInspectionState>) => {
      engineRef.current?.updateFlowerInspection(patch);
    },
    [],
  );

  return (
    <>
      <ExperienceCanvas
        reducedMotion={effectiveReducedMotion}
        webglStatus={snapshot.webglStatus}
        onEngineReady={handleEngineReady}
        onSnapshot={handleSnapshot}
      />

      <NarrativeOverlay
        chapters={GATE2_CHAPTERS}
        activeChapterIndex={snapshot.timeline.activeChapterIndex}
        chapterProgress={snapshot.timeline.chapterProgress}
        reducedMotion={effectiveReducedMotion}
        isAutoPlaying={snapshot.isAutoPlaying}
        controlsVisible={controlsVisible}
        isInspectionMode={snapshot.flowerInspection.enabled}
        onToggleReducedMotion={handleToggleReducedMotion}
        onToggleControls={handleToggleControls}
        onToggleAutoPlay={handleToggleAutoPlay}
        onJumpToChapter={handleJumpToChapter}
        onReplay={handleReplay}
        onAccessibleTap={handleAccessibleTap}
      />

      <DevDiagnosticsPanel
        snapshot={snapshot}
        photos={photos}
        visible={controlsVisible}
        onHide={() => setControlsVisible(false)}
        onQualityModeChange={handleQualityModeChange}
        onAddLocalFiles={handleAddLocalFiles}
        onReplacePhoto={handleReplacePhoto}
        onRemovePhoto={handleRemovePhoto}
        onResetDefaults={handleResetDefaults}
        onAssignSlot={handleAssignSlot}
        onScrubProgress={handleScrubProgress}
        onToggleAutoPlay={handleToggleAutoPlay}
        onReplay={handleReplay}
        onUpdateTuning={handleUpdateTuning}
        onUpdateFlowerInspection={handleUpdateFlowerInspection}
      />
    </>
  );
}

export default App;
