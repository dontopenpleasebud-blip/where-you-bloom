import { useEffect, useRef } from 'react';
import { RenderEngine } from '../engine/RenderEngine.ts';
import type { EngineDiagnosticsSnapshot, WebGLStatus } from '../engine/types.ts';

export interface ExperienceCanvasProps {
  reducedMotion: boolean;
  webglStatus: WebGLStatus;
  onEngineReady: (engine: RenderEngine | null) => void;
  onSnapshot: (snapshot: EngineDiagnosticsSnapshot) => void;
}

/**
 * Hosts the single persistent WebGL 2 canvas container and renders an accessible
 * static fallback whenever WebGL 2 is unavailable or context is temporarily lost.
 */
export function ExperienceCanvas({
  reducedMotion,
  webglStatus,
  onEngineReady,
  onSnapshot,
}: ExperienceCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RenderEngine | null>(null);
  const initialReducedMotionRef = useRef(reducedMotion);
  const onEngineReadyRef = useRef(onEngineReady);
  const onSnapshotRef = useRef(onSnapshot);

  useEffect(() => {
    onEngineReadyRef.current = onEngineReady;
    onSnapshotRef.current = onSnapshot;
  }, [onEngineReady, onSnapshot]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const engine = new RenderEngine({
      container,
      reducedMotion: initialReducedMotionRef.current,
    });
    engineRef.current = engine;
    onEngineReadyRef.current(engine);

    const unsubscribe = engine.subscribe((snapshot) => {
      onSnapshotRef.current(snapshot);
    });

    return () => {
      unsubscribe();
      engine.dispose();
      engineRef.current = null;
      onEngineReadyRef.current(null);
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setReducedMotion(reducedMotion);
  }, [reducedMotion]);

  return (
    <div
      ref={containerRef}
      className="experience-canvas"
      data-webgl-status={webglStatus}
    >
      {webglStatus === 'unavailable' && (
        <div className="experience-canvas__fallback" role="status">
          <p className="experience-canvas__status-pill">
            WebGL 2 is unavailable in this browser environment. Displaying the
            accessible static midnight-plum atmosphere while preserving native
            reading and navigation.
          </p>
        </div>
      )}

      {webglStatus === 'context-lost' && (
        <div className="experience-canvas__fallback" role="status">
          <p className="experience-canvas__status-pill">
            Graphics context was paused by the device. Restoring the living
            atmosphere automatically when resources become available.
          </p>
        </div>
      )}
    </div>
  );
}
