import { useCallback, useEffect, useRef, useState } from 'react';
import { DevDiagnosticsPanel } from './components/DevDiagnosticsPanel.tsx';
import { ExperienceCanvas } from './components/ExperienceCanvas.tsx';
import { GraphicsLabOverlay } from './components/GraphicsLabOverlay.tsx';
import { MobileDiagnosticsOverlay } from './components/MobileDiagnosticsOverlay.tsx';
import { NarrativeOverlay } from './components/NarrativeOverlay.tsx';
import { BUNDLED_ASSET_PHOTO_URLS } from './engine/BundledPhotoUrls.ts';
import {
  clearCachedDirectoryHandle,
  isLocalhostOrigin,
  loadCachedDirectoryHandle,
  readImagesFromDirectoryHandle,
} from './engine/LocalPhotoCache.ts';
import type { RenderEngine } from './engine/RenderEngine.ts';
import {
  DEFAULT_FLOWER_INSPECTION_STATE,
  DEFAULT_GATE2_TUNING,
  DEFAULT_QUALITY_OVERRIDES,
  GATE4_CHAPTERS,
  QUALITY_PRESETS,
  type EngineDiagnosticsSnapshot,
  type FlowerInspectionState,
  type Gate2TuningParams,
  type GraphicsLabSceneId,
  type InspectionMode,
  type PaletteOverrideMode,
  type PhotoMetadata,
  type QualityMode,
  type QualityOverrideParams,
} from './engine/types.ts';

function getSystemReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const VALID_INSPECT_MODES = new Set<InspectionMode>([
  'flower',
  'gallery',
  'mosaic',
  'crystal',
  'ribbon',
]);

const VALID_LAB_SCENES = new Set<GraphicsLabSceneId>([
  'typography',
  'photo',
  'heart-tap',
  'rose',
  'petals',
  'atmosphere',
  'celestial',
  'combined',
]);

const INITIAL_SNAPSHOT: EngineDiagnosticsSnapshot = {
  webglStatus: 'initializing',
  webglVersionLabel: 'WebGL 2',
  rendererName: 'Initializing',
  viewportWidth: 0,
  viewportHeight: 0,
  hardware: {
    userAgent: '',
    platform: '',
    buildCommit: 'local',
    visualViewportWidth: 0,
    visualViewportHeight: 0,
    canvasBufferWidth: 0,
    canvasBufferHeight: 0,
    maxTextureSize: 0,
    pointSizeMin: 1,
    pointSizeMax: 1,
    shaderPrecisionLabel: 'Unknown',
    contextLossCount: 0,
    renderErrors: [],
  },
  qualityOverrides: { ...DEFAULT_QUALITY_OVERRIDES },
  labEnabled: false,
  labScene: 'photo',
  timeline: {
    rawProgress: 0,
    visualProgress: 0,
    velocity: 0,
    isSettled: true,
    scrollDirection: 0,
    activeChapterId: GATE4_CHAPTERS[0].id,
    activeChapterIndex: 0,
    chapterProgress: 0,
    reducedMotion: false,
  },
  quality: {
    mode: 'auto',
    activePreset: 'balanced',
    dpr: 1,
    rawDpr: 1,
    particleCount: QUALITY_PRESETS.balanced.particleCount,
    ambientParticleCount: QUALITY_PRESETS.balanced.ambientParticleCount,
    medianFrameTimeMs: 0,
    p95FrameTimeMs: 0,
    maxFrameTimeMs: 0,
    approxFps: 0,
    sampleCount: 0,
    subsystemBudgets: {
      maxDprMobile: QUALITY_PRESETS.balanced.maxDprMobile,
      maxDprDesktop: QUALITY_PRESETS.balanced.maxDprDesktop,
      maxCanvasPixels: QUALITY_PRESETS.balanced.maxCanvasPixels,
      photoParticleCount: QUALITY_PRESETS.balanced.particleCount,
      petalCount: QUALITY_PRESETS.balanced.petalCount,
      petalSegW: QUALITY_PRESETS.balanced.petalSegW,
      petalSegL: QUALITY_PRESETS.balanced.petalSegL,
      ambientParticleCount: QUALITY_PRESETS.balanced.ambientParticleCount,
      sculptureSegments: QUALITY_PRESETS.balanced.sculptureSegments,
      opticalEffectsEnabled: QUALITY_PRESETS.balanced.opticalEffectsEnabled,
      orbitPerMemoryCap: QUALITY_PRESETS.balanced.orbitPerMemoryCap,
    },
    qualityReasons: [],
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
  photoCount: 7,
  activeSharpSlot: null,
  activePhotoIndex: 0,
  sharpPhotoOpacity: 0,
  isAutoPlaying: false,
  tuning: { ...DEFAULT_GATE2_TUNING },
  flowerInspection: {
    ...DEFAULT_FLOWER_INSPECTION_STATE,
    config: { ...DEFAULT_FLOWER_INSPECTION_STATE.config },
  },
  inspectionMode: 'none',
  inspectionProgress: 0.5,
  focusedPhoto: null,
  flowerStats: { petalCount: 38, vertexCount: 0 },
  mosaicStats: { tileCount: 216, cols: 18, rows: 12 },
  orbitParticleCount: 11200,
  activeNoteText: null,
  activeNoteScrollT: 0,
  activePhotoWorldWidth: 2.2,
  interactionRoutingMode: 'typography',
  finalMessageOpacity: 0,
  estimatedGpuMemoryMb: 12.0,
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
  const [controlsVisible, setControlsVisible] = useState<boolean>(false);
  const [reconnectFolderName, setReconnectFolderName] = useState<string | null>(null);
  const [diagnosticsMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('diagnostics') === '1';
  });
  const cachedDirHandleRef = useRef<FileSystemDirectoryHandle | null>(null);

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

  // Keyboard Escape cleanly dismisses focused photo inspection
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        engineRef.current?.clearFocusedPhoto();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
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
        const labParam = params.get('lab');
        const sceneParam = params.get('scene') as GraphicsLabSceneId | null;
        if (labParam === 'graphics') {
          engine.setLabMode(
            true,
            sceneParam && VALID_LAB_SCENES.has(sceneParam) ? sceneParam : 'photo',
          );
        }
        const inspect = params.get('inspect') as InspectionMode | null;
        if (inspect && VALID_INSPECT_MODES.has(inspect)) {
          const pParam = Number(params.get('p'));
          engine.setInspectionMode(
            inspect,
            Number.isFinite(pParam) ? pParam : inspect === 'mosaic' ? 0.92 : 0.55,
          );
        }
        const useSynthetic = params.get('synthetic') === '1';
        if (!useSynthetic && BUNDLED_ASSET_PHOTO_URLS.length > 0) {
          void engine.loadBundledAssetUrls(BUNDLED_ASSET_PHOTO_URLS).then(() => {
            if (engineRef.current === engine) {
              syncPhotoMetadata(engine);
            }
          });
        } else if (isLocalhostOrigin()) {
          // Only fall back to cached local directory handle when synthetic mode is active or no assets exist
          void (async () => {
            const handle = await loadCachedDirectoryHandle();
            if (!handle || engineRef.current !== engine) return;
            cachedDirHandleRef.current = handle;
            const res = await readImagesFromDirectoryHandle(handle, false);
            if (engineRef.current !== engine) return;
            if (res.files.length > 0) {
              await engine.addLocalPhotos(res.files, undefined, true);
              syncPhotoMetadata(engine);
              setReconnectFolderName(null);
            } else if (res.needsPermissionPrompt) {
              setReconnectFolderName(res.folderName);
            }
          })();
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

  const handleReturnFromFocus = useCallback(() => {
    engineRef.current?.clearFocusedPhoto();
  }, []);

  const handleFocusPhoto = useCallback((photoIndex: number) => {
    engineRef.current?.focusPhotoByIndex(photoIndex, 'gallery');
  }, []);

  const handleQualityModeChange = useCallback((mode: QualityMode) => {
    engineRef.current?.setQualityMode(mode);
  }, []);

  const handleQualityOverridesChange = useCallback(
    (patch: Partial<QualityOverrideParams>) => {
      engineRef.current?.setQualityOverrides(patch);
    },
    [],
  );

  const handleLabSceneChange = useCallback((scene: GraphicsLabSceneId) => {
    engineRef.current?.setLabMode(true, scene);
  }, []);

  const handleToggleLab = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setLabMode(!snapshot.labEnabled);
  }, [snapshot.labEnabled]);

  const handleLabCamera = useCallback((az: number, el: number, dist: number) => {
    engineRef.current?.setLabCamera(az, el, dist);
  }, []);

  const handleAddLocalFiles = useCallback(
    async (
      files: FileList | readonly File[],
      onProgress?: (loaded: number, total: number) => void,
      replaceExisting = false,
    ) => {
      const engine = engineRef.current;
      if (!engine) return { addedCount: 0, errors: ['Engine is not initialized.'] };
      const res = await engine.addLocalPhotos(files, onProgress, replaceExisting);
      syncPhotoMetadata(engine);
      setReconnectFolderName(null);
      return res;
    },
    [syncPhotoMetadata],
  );

  const handleReconnectFolder = useCallback(async () => {
    const engine = engineRef.current;
    const handle = cachedDirHandleRef.current;
    if (!engine || !handle) return;
    const res = await readImagesFromDirectoryHandle(handle, true);
    if (res.files.length > 0) {
      await engine.addLocalPhotos(res.files, undefined, true);
      syncPhotoMetadata(engine);
      setReconnectFolderName(null);
    }
  }, [syncPhotoMetadata]);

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

  const handleReorderPhoto = useCallback(
    (fromIndex: number, toIndex: number) => {
      const engine = engineRef.current;
      if (!engine) return;
      engine.reorderPhoto(fromIndex, toIndex);
      syncPhotoMetadata(engine);
    },
    [syncPhotoMetadata],
  );

  const handleSetHeroPhoto = useCallback(
    (id: string) => {
      const engine = engineRef.current;
      if (!engine) return;
      engine.setHeroPhoto(id);
      syncPhotoMetadata(engine);
    },
    [syncPhotoMetadata],
  );

  const handleSetMosaicTarget = useCallback(
    (id: string) => {
      const engine = engineRef.current;
      if (!engine) return;
      engine.setMosaicTarget(id);
      syncPhotoMetadata(engine);
    },
    [syncPhotoMetadata],
  );

  const handleSetPhotoCaption = useCallback(
    (id: string, caption: string) => {
      const engine = engineRef.current;
      if (!engine) return;
      engine.setPhotoCaption(id, caption);
      syncPhotoMetadata(engine);
    },
    [syncPhotoMetadata],
  );

  const handleSetPhotoEnvOverride = useCallback(
    (id: string, mode: PaletteOverrideMode | null) => {
      const engine = engineRef.current;
      if (!engine) return;
      engine.setPhotoEnvOverride(id, mode);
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

  const handleUpdateTuning = useCallback((patch: Partial<Gate2TuningParams>) => {
    engineRef.current?.updateTuning(patch);
  }, []);

  const handleUpdateFlowerInspection = useCallback(
    (patch: Partial<FlowerInspectionState>) => {
      engineRef.current?.updateFlowerInspection(patch);
    },
    [],
  );

  const handleSetInspectionMode = useCallback(
    (mode: InspectionMode, progress?: number) => {
      engineRef.current?.setInspectionMode(mode, progress);
    },
    [],
  );

  const activePhotoMeta = photos[snapshot.activePhotoIndex];
  const resolvedNoteText =
    snapshot.activeNoteText && snapshot.interactionRoutingMode === 'photo-heart'
      ? activePhotoMeta?.caption?.trim() || snapshot.activeNoteText
      : snapshot.activeNoteText;

  return (
    <>
      <ExperienceCanvas
        reducedMotion={effectiveReducedMotion}
        webglStatus={snapshot.webglStatus}
        onEngineReady={handleEngineReady}
        onSnapshot={handleSnapshot}
      />

      <NarrativeOverlay
        chapters={GATE4_CHAPTERS}
        activeChapterIndex={snapshot.timeline.activeChapterIndex}
        chapterProgress={snapshot.timeline.chapterProgress}
        activeNoteText={resolvedNoteText}
        activeNoteScrollT={snapshot.activeNoteScrollT}
        finalMessageOpacity={snapshot.finalMessageOpacity}
        finalBirthdayMessage={snapshot.tuning.finalBirthdayMessage}
        focusedPhoto={snapshot.focusedPhoto}
        reducedMotion={effectiveReducedMotion}
        isAutoPlaying={snapshot.isAutoPlaying}
        controlsVisible={controlsVisible}
        inspectionMode={snapshot.inspectionMode}
        labEnabled={snapshot.labEnabled}
        onToggleReducedMotion={handleToggleReducedMotion}
        onToggleControls={handleToggleControls}
        onToggleAutoPlay={handleToggleAutoPlay}
        onJumpToChapter={handleJumpToChapter}
        onReplay={handleReplay}
        onAccessibleTap={handleAccessibleTap}
        onReturnFromFocus={handleReturnFromFocus}
        onAccessibleInspectFeatured={() => handleFocusPhoto(snapshot.activePhotoIndex)}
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
        onReorderPhoto={handleReorderPhoto}
        onSetHeroPhoto={handleSetHeroPhoto}
        onSetMosaicTarget={handleSetMosaicTarget}
        onSetPhotoCaption={handleSetPhotoCaption}
        onSetPhotoEnvOverride={handleSetPhotoEnvOverride}
        onResetDefaults={() => {
          void clearCachedDirectoryHandle();
          cachedDirHandleRef.current = null;
          setReconnectFolderName(null);
          handleResetDefaults();
        }}
        reconnectFolderName={reconnectFolderName}
        onReconnectFolder={handleReconnectFolder}
        onScrubProgress={handleScrubProgress}
        onToggleAutoPlay={handleToggleAutoPlay}
        onReplay={handleReplay}
        onUpdateTuning={handleUpdateTuning}
        onUpdateFlowerInspection={handleUpdateFlowerInspection}
        onSetInspectionMode={handleSetInspectionMode}
      />

      {diagnosticsMode && (
        <MobileDiagnosticsOverlay
          snapshot={snapshot}
          onQualityModeChange={handleQualityModeChange}
          onOverridesChange={handleQualityOverridesChange}
          onOpenLab={handleToggleLab}
        />
      )}

      {snapshot.labEnabled && (
        <GraphicsLabOverlay
          snapshot={snapshot}
          onSelectScene={handleLabSceneChange}
          onOverridesChange={handleQualityOverridesChange}
          onCameraAngle={handleLabCamera}
          onExitLab={() => engineRef.current?.setLabMode(false)}
        />
      )}
    </>
  );
}

export default App;
