import type { EngineDiagnosticsSnapshot, QualityMode } from '../engine/types.ts';

export interface DevDiagnosticsPanelProps {
  snapshot: EngineDiagnosticsSnapshot;
  visible: boolean;
  onHide: () => void;
  onQualityModeChange: (mode: QualityMode) => void;
}

const QUALITY_MODES: readonly { id: QualityMode; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'conservative', label: 'Low' },
  { id: 'balanced', label: 'Mid' },
  { id: 'refined', label: 'High' },
];

/**
 * Compact, collapsible development diagnostics HUD.
 * Marked with data-ui-interactive so clicks inside never trigger 3D tap disturbances.
 */
export function DevDiagnosticsPanel({
  snapshot,
  visible,
  onHide,
  onQualityModeChange,
}: DevDiagnosticsPanelProps) {
  if (!visible) return null;

  const { timeline, quality, interaction } = snapshot;
  const rawPct = (timeline.rawProgress * 100).toFixed(1);
  const visualPct = (timeline.visualProgress * 100).toFixed(1);

  const lastDecisionText = interaction.lastDecision
    ? interaction.lastDecision.kind === 'confirmed'
      ? `confirmed (${interaction.lastDecision.tap?.source ?? 'pointer'})`
      : `rejected (${interaction.lastDecision.reason ?? 'unknown'})`
    : 'none';

  return (
    <aside
      id="gate1-diagnostics-panel"
      className="dev-diagnostics"
      aria-label="Development engine diagnostics"
      data-ui-interactive="true"
    >
      <div className="dev-diagnostics__header">
        <h2 className="dev-diagnostics__title">Gate 1 Diagnostics</h2>
        <button
          type="button"
          className="dev-diagnostics__close"
          onClick={onHide}
          aria-label="Hide diagnostics panel"
        >
          Hide
        </button>
      </div>

      <div className="dev-diagnostics__grid">
        <span className="dev-diagnostics__key">WebGL</span>
        <span className="dev-diagnostics__val">
          {snapshot.webglVersionLabel} ({snapshot.webglStatus})
        </span>

        <span className="dev-diagnostics__key">Viewport / DPR</span>
        <span className="dev-diagnostics__val">
          {snapshot.viewportWidth}×{snapshot.viewportHeight} @ {quality.dpr.toFixed(2)}
        </span>

        <span className="dev-diagnostics__key">Timeline raw / vis</span>
        <span className="dev-diagnostics__val">
          {rawPct}% / {visualPct}% ({timeline.activeChapterId})
        </span>

        <span className="dev-diagnostics__key">Quality / Particles</span>
        <span className="dev-diagnostics__val">
          {quality.activePreset} / {quality.particleCount}
        </span>

        <span className="dev-diagnostics__key">Draw calls / Tris</span>
        <span className="dev-diagnostics__val">
          {snapshot.drawCalls} / {snapshot.triangles}
        </span>

        <span className="dev-diagnostics__key">Frame med / p95</span>
        <span className="dev-diagnostics__val">
          {quality.medianFrameTimeMs.toFixed(1)} / {quality.p95FrameTimeMs.toFixed(1)} ms (~
          {quality.approxFps} fps)
        </span>

        <span className="dev-diagnostics__key">Active loops</span>
        <span className="dev-diagnostics__val">{snapshot.activeLoopCount}</span>

        <span className="dev-diagnostics__key">Taps / Rejected</span>
        <span className="dev-diagnostics__val">
          {interaction.confirmedTapCount} / {interaction.rejectedGestureCount}
        </span>

        <span className="dev-diagnostics__key">Last gesture</span>
        <span className="dev-diagnostics__val">{lastDecisionText}</span>

        <span className="dev-diagnostics__key">Disturbance</span>
        <span className="dev-diagnostics__val">
          {interaction.disturbanceStrength.toFixed(2)} (quiet:{' '}
          {interaction.isScrollQuiet ? 'yes' : 'no'})
        </span>
      </div>

      <div className="dev-diagnostics__quality-row" role="group" aria-label="Quality mode">
        {QUALITY_MODES.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`dev-diagnostics__chip ${quality.mode === item.id ? 'dev-diagnostics__chip--active' : ''}`}
            onClick={() => onQualityModeChange(item.id)}
            aria-pressed={quality.mode === item.id}
          >
            {item.label}
          </button>
        ))}
      </div>
    </aside>
  );
}
