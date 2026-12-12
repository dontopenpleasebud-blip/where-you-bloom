import { useState } from 'react';
import {
  GATE4_CHAPTERS,
  type EngineDiagnosticsSnapshot,
  type ParticleRenderMode,
  type QualityMode,
  type QualityOverrideParams,
} from '../engine/types.ts';

export interface MobileDiagnosticsOverlayProps {
  snapshot: EngineDiagnosticsSnapshot;
  onQualityModeChange: (mode: QualityMode) => void;
  onOverridesChange: (patch: Partial<QualityOverrideParams>) => void;
  onOpenLab: () => void;
}

const QUALITY_OPTIONS: ReadonlyArray<{ mode: QualityMode; label: string }> = [
  { mode: 'auto', label: 'Auto' },
  { mode: 'conservative', label: 'Low' },
  { mode: 'balanced', label: 'Mid' },
  { mode: 'refined', label: 'High' },
];

const DPR_OPTIONS: ReadonlyArray<{ value: number | null; label: string }> = [
  { value: null, label: 'Auto' },
  { value: 1.0, label: '1.0×' },
  { value: 1.25, label: '1.25×' },
  { value: 1.5, label: '1.5×' },
  { value: 2.0, label: '2.0×' },
];

const PARTICLE_OPTIONS: ReadonlyArray<{ value: number | null; label: string }> = [
  { value: null, label: 'Auto' },
  { value: 16000, label: '16k' },
  { value: 26000, label: '26k' },
  { value: 38000, label: '38k' },
  { value: 64000, label: '64k' },
];

const SIZE_OPTIONS: ReadonlyArray<{ value: number; label: string }> = [
  { value: 0.85, label: '0.85×' },
  { value: 1.0, label: '1.0×' },
  { value: 1.25, label: '1.25×' },
  { value: 1.5, label: '1.5×' },
];

const RENDER_MODES: ReadonlyArray<{ value: ParticleRenderMode; label: string }> = [
  { value: 'adaptive-splat', label: 'Adaptive' },
  { value: 'gaussian-splat', label: 'Gaussian' },
  { value: 'instanced-quad', label: 'Quad' },
  { value: 'legacy-soft', label: 'Legacy' },
];

/**
 * Production-safe hardware, resolution, subsystem budget & WebGL diagnostics overlay
 * activated solely via `?diagnostics=1`. Zero external telemetry and zero private asset exposure.
 */
export function MobileDiagnosticsOverlay({
  snapshot,
  onQualityModeChange,
  onOverridesChange,
  onOpenLab,
}: MobileDiagnosticsOverlayProps) {
  const [collapsed, setCollapsed] = useState(false);

  const chapter =
    GATE4_CHAPTERS[snapshot.timeline.activeChapterIndex] ?? GATE4_CHAPTERS[0];
  const hw = snapshot.hardware;
  const ov = snapshot.qualityOverrides;
  const budgets = snapshot.quality.subsystemBudgets;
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
          DIAG · {hw.buildCommit} · {snapshot.quality.activePreset.toUpperCase()} ·{' '}
          {snapshot.quality.approxFps} FPS
        </span>
        <div className="mob-diag__bar-actions">
          <button
            type="button"
            className="mob-diag__toggle"
            onClick={onOpenLab}
          >
            {snapshot.labEnabled ? 'Exit Lab' : 'Lab'}
          </button>
          <button
            type="button"
            className="mob-diag__toggle"
            onClick={() => setCollapsed((v) => !v)}
            aria-expanded={!collapsed}
          >
            {collapsed ? 'Expand' : 'Compact'}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="mob-diag__body">
          <div className="mob-diag__group">
            <span className="mob-diag__group-label">Quality</span>
            <div className="mob-diag__controls" role="group" aria-label="Quality preset override">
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
          </div>

          <div className="mob-diag__group">
            <span className="mob-diag__group-label">DPR Scale</span>
            <div className="mob-diag__controls" role="group" aria-label="Resolution scale override">
              {DPR_OPTIONS.map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  className={`mob-diag__btn ${
                    ov.resolutionScale === opt.value ? 'mob-diag__btn--active' : ''
                  }`}
                  onClick={() => onOverridesChange({ resolutionScale: opt.value })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mob-diag__group">
            <span className="mob-diag__group-label">Particles</span>
            <div className="mob-diag__controls" role="group" aria-label="Particle count override">
              {PARTICLE_OPTIONS.map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  className={`mob-diag__btn ${
                    ov.particleCount === opt.value ? 'mob-diag__btn--active' : ''
                  }`}
                  onClick={() => onOverridesChange({ particleCount: opt.value })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mob-diag__group">
            <span className="mob-diag__group-label">Pt Size / Mode</span>
            <div className="mob-diag__controls" role="group" aria-label="Particle size and render mode">
              {SIZE_OPTIONS.map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  className={`mob-diag__btn ${
                    Math.abs(ov.particleSizeScale - opt.value) < 0.04 ? 'mob-diag__btn--active' : ''
                  }`}
                  onClick={() => onOverridesChange({ particleSizeScale: opt.value })}
                >
                  {opt.label}
                </button>
              ))}
              {RENDER_MODES.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  className={`mob-diag__btn ${
                    ov.particleRenderMode === m.value ? 'mob-diag__btn--active' : ''
                  }`}
                  onClick={() => onOverridesChange({ particleRenderMode: m.value })}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <dl className="mob-diag__grid">
            <dt>Commit / Chapter</dt>
            <dd>
              {hw.buildCommit} · {chapter.index + 1}/{GATE4_CHAPTERS.length} {chapter.id} (
              {(snapshot.timeline.visualProgress * 100).toFixed(1)}%)
            </dd>

            <dt>WebGL / GPU</dt>
            <dd>
              {snapshot.webglVersionLabel} ({snapshot.webglStatus}) · {snapshot.rendererName}
            </dd>

            <dt>Precision / Limits</dt>
            <dd>
              {hw.shaderPrecisionLabel} · {hw.maxTextureSize}px tex · [{hw.pointSizeMin}–
              {hw.pointSizeMax}]pt
            </dd>

            <dt>CSS / Visual VP</dt>
            <dd>
              {snapshot.viewportWidth}×{snapshot.viewportHeight} / {hw.visualViewportWidth}×
              {hw.visualViewportHeight} px
            </dd>

            <dt>Draw Buffer</dt>
            <dd>
              {hw.canvasBufferWidth} × {hw.canvasBufferHeight} px (
              {((hw.canvasBufferWidth * hw.canvasBufferHeight) / 1_000_000).toFixed(2)} MP)
            </dd>

            <dt>DPR (Native / Eff.)</dt>
            <dd>
              {snapshot.quality.rawDpr.toFixed(2)}× / {snapshot.quality.dpr.toFixed(2)}× (cap{' '}
              {(budgets.maxCanvasPixels / 1_000_000).toFixed(2)}MP)
            </dd>

            <dt>Particles / Ambient</dt>
            <dd>
              {snapshot.quality.particleCount.toLocaleString()} +{' '}
              {snapshot.quality.ambientParticleCount.toLocaleString()} amb (
              {snapshot.points.toLocaleString()} pts)
            </dd>

            <dt>Petals / Tris / Calls</dt>
            <dd>
              {snapshot.flowerStats.petalCount} / {snapshot.triangles.toLocaleString()} /{' '}
              {snapshot.drawCalls} · ~{snapshot.estimatedGpuMemoryMb} MB
            </dd>

            <dt>Frame (FPS / Med / P95 / Max)</dt>
            <dd>
              {snapshot.quality.approxFps} fps · {snapshot.quality.medianFrameTimeMs.toFixed(1)} /{' '}
              {snapshot.quality.p95FrameTimeMs.toFixed(1)} / {maxMs.toFixed(1)} ms
            </dd>

            <dt>Quality Reasons</dt>
            <dd>{snapshot.quality.qualityReasons.slice(-2).join(' · ') || 'None'}</dd>

            <dt>Losses / Errors</dt>
            <dd className={hw.renderErrors.length > 0 ? 'mob-diag__err' : ''}>
              {hw.contextLossCount} loss ·{' '}
              {hw.renderErrors.length === 0 ? 'None' : hw.renderErrors.join(' | ')}
            </dd>
          </dl>
        </div>
      )}
    </aside>
  );
}
