import { useState } from 'react';
import {
  GATE4_CHAPTERS,
  type EngineDiagnosticsSnapshot,
  type QualityMode,
} from '../engine/types.ts';

export interface MobileDiagnosticsOverlayProps {
  snapshot: EngineDiagnosticsSnapshot;
  onQualityModeChange: (mode: QualityMode) => void;
}

const QUALITY_OPTIONS: ReadonlyArray<{ mode: QualityMode; label: string }> = [
  { mode: 'auto', label: 'Auto' },
  { mode: 'conservative', label: 'Low' },
  { mode: 'balanced', label: 'Mid' },
  { mode: 'refined', label: 'High' },
];

/**
 * Compact mobile-safe hardware & render diagnostics HUD enabled only via `?diagnostics=1`.
 * Displays GPU, drawingBuffer, DPR, frame timing, WebGL errors, and temporary quality override.
 * Never logs or exposes private photograph filenames or contents.
 */
export function MobileDiagnosticsOverlay({
  snapshot,
  onQualityModeChange,
}: MobileDiagnosticsOverlayProps) {
  const [collapsed, setCollapsed] = useState(false);

  const chapter =
    GATE4_CHAPTERS[snapshot.timeline.activeChapterIndex] ?? GATE4_CHAPTERS[0];
  const hw = snapshot.hardware;
  const maxMs = snapshot.quality.maxFrameTimeMs ?? 0;

  return (
    <aside
      className="mob-diag"
      data-diagnostics="1"
      aria-label="Mobile WebGL diagnostics"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="mob-diag__bar">
        <span className="mob-diag__badge">
          DIAG · {snapshot.quality.activePreset.toUpperCase()} · {snapshot.quality.approxFps} FPS
        </span>
        <button
          type="button"
          className="mob-diag__toggle"
          onClick={() => setCollapsed((v) => !v)}
          aria-expanded={!collapsed}
        >
          {collapsed ? 'Expand' : 'Compact'}
        </button>
      </div>

      {!collapsed && (
        <div className="mob-diag__body">
          <div className="mob-diag__controls" role="group" aria-label="Quality override">
            {QUALITY_OPTIONS.map((opt) => (
              <button
                key={opt.mode}
                type="button"
                className={`mob-diag__btn ${
                  snapshot.quality.mode === opt.mode ? 'mob-diag__btn--active' : ''
                }`}
                onClick={() => onQualityModeChange(opt.mode)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <dl className="mob-diag__grid">
            <dt>Chapter</dt>
            <dd>
              {chapter.index + 1}/{GATE4_CHAPTERS.length} · {chapter.id} (
              {(snapshot.timeline.visualProgress * 100).toFixed(1)}%)
            </dd>

            <dt>Browser</dt>
            <dd title={hw.userAgent}>{hw.userAgent}</dd>

            <dt>Platform</dt>
            <dd>{hw.platform || 'Unknown'}</dd>

            <dt>WebGL</dt>
            <dd>
              {snapshot.webglVersionLabel} ({snapshot.webglStatus})
            </dd>

            <dt>GPU</dt>
            <dd>{snapshot.rendererName}</dd>

            <dt>CSS Viewport</dt>
            <dd>
              {snapshot.viewportWidth} × {snapshot.viewportHeight} px
            </dd>

            <dt>Draw Buffer</dt>
            <dd>
              {hw.canvasBufferWidth} × {hw.canvasBufferHeight} px
            </dd>

            <dt>DPR (Native / Eff.)</dt>
            <dd>
              {snapshot.quality.rawDpr.toFixed(2)}× / {snapshot.quality.dpr.toFixed(2)}×
            </dd>

            <dt>Quality Preset</dt>
            <dd>
              {snapshot.quality.activePreset} ({snapshot.quality.mode})
            </dd>

            <dt>Particles</dt>
            <dd>
              {snapshot.quality.particleCount.toLocaleString()} +{' '}
              {snapshot.quality.ambientParticleCount.toLocaleString()} amb (
              {snapshot.points.toLocaleString()} pts)
            </dd>

            <dt>Petals / Tris / Calls</dt>
            <dd>
              {snapshot.flowerStats.petalCount} / {snapshot.triangles.toLocaleString()} /{' '}
              {snapshot.drawCalls}
            </dd>

            <dt>Frame (FPS / Med / P95 / Max)</dt>
            <dd>
              {snapshot.quality.approxFps} fps · {snapshot.quality.medianFrameTimeMs.toFixed(1)} /{' '}
              {snapshot.quality.p95FrameTimeMs.toFixed(1)} / {maxMs.toFixed(1)} ms
            </dd>

            <dt>Limits (Tex / Pt / Prec)</dt>
            <dd>
              {hw.maxTextureSize}px · [{hw.pointSizeMin}–{hw.pointSizeMax}] ·{' '}
              {hw.shaderPrecisionLabel}
            </dd>

            <dt>Context Losses</dt>
            <dd>{hw.contextLossCount}</dd>

            <dt>Errors</dt>
            <dd className={hw.renderErrors.length > 0 ? 'mob-diag__err' : ''}>
              {hw.renderErrors.length === 0 ? 'None' : hw.renderErrors.join(' | ')}
            </dd>
          </dl>
        </div>
      )}
    </aside>
  );
}
