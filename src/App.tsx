import { useCallback, useEffect, useRef, useState } from 'react';
import { DevDiagnosticsPanel } from './components/DevDiagnosticsPanel.tsx';
import { ExperienceCanvas } from './components/ExperienceCanvas.tsx';
import { NarrativeOverlay } from './components/NarrativeOverlay.tsx';
import type { RenderEngine } from './engine/RenderEngine.ts';
import {
  GATE1_CHAPTERS,
  type EngineDiagnosticsSnapshot,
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
    activeChapterId: GATE1_CHAPTERS[0].id,
    activeChapterIndex: 0,
    chapterProgress: 0,
    reducedMotion: false,
  },
  quality: {
    mode: 'auto',
    activePreset: 'conservative',
    dpr: 1,
    rawDpr: 1,
    particleCount: 1600,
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
  const [reducedMotionOverride, setReducedMotionOverride] = useState<boolean | null>(null);
  const [systemReducedMotion, setSystemReducedMotion] = useState<boolean>(
    getSystemReducedMotion,
  );
  const [diagnosticsOverride, setDiagnosticsOverride] = useState<boolean | null>(null);
  const [isWideDesktop, setIsWideDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 960 : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => {
      setIsWideDesktop(window.innerWidth >= 960);
    };
    window.addEventListener('resize', handleResize, { passive: true });
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const diagnosticsVisible =
    diagnosticsOverride ?? (import.meta.env.DEV && isWideDesktop);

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

  const handleEngineReady = useCallback((engine: RenderEngine | null) => {
    engineRef.current = engine;
  }, []);

  const handleSnapshot = useCallback((next: EngineDiagnosticsSnapshot) => {
    setSnapshot(next);
  }, []);

  const handleToggleReducedMotion = useCallback(() => {
    setReducedMotionOverride((prev) => {
      const current = prev ?? systemReducedMotion;
      return !current;
    });
  }, [systemReducedMotion]);

  const handleToggleDiagnostics = useCallback(() => {
    setDiagnosticsOverride((prev) => {
      const current = prev ?? (import.meta.env.DEV && isWideDesktop);
      return !current;
    });
  }, [isWideDesktop]);

  const handleJumpToChapter = useCallback((chapterId: string) => {
    engineRef.current?.jumpToChapter(chapterId);
  }, []);

  const handleReplay = useCallback(() => {
    engineRef.current?.replayFromStart();
  }, []);

  const handleAccessibleTap = useCallback(() => {
    engineRef.current?.triggerAccessibleTap();
  }, []);

  const handleQualityModeChange = useCallback((mode: QualityMode) => {
    engineRef.current?.setQualityMode(mode);
  }, []);

  return (
    <>
      <ExperienceCanvas
        reducedMotion={effectiveReducedMotion}
        webglStatus={snapshot.webglStatus}
        onEngineReady={handleEngineReady}
        onSnapshot={handleSnapshot}
      />

      <NarrativeOverlay
        chapters={GATE1_CHAPTERS}
        activeChapterIndex={snapshot.timeline.activeChapterIndex}
        visualProgress={snapshot.timeline.visualProgress}
        reducedMotion={effectiveReducedMotion}
        diagnosticsVisible={diagnosticsVisible}
        onToggleReducedMotion={handleToggleReducedMotion}
        onToggleDiagnostics={handleToggleDiagnostics}
        onJumpToChapter={handleJumpToChapter}
        onReplay={handleReplay}
        onAccessibleTap={handleAccessibleTap}
      />

      <DevDiagnosticsPanel
        snapshot={snapshot}
        visible={diagnosticsVisible}
        onHide={() => setDiagnosticsOverride(false)}
        onQualityModeChange={handleQualityModeChange}
      />
    </>
  );
}

export default App;
