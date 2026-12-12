import { useState } from 'react';
import type {
  AtmospherePresetId,
  EngineDiagnosticsSnapshot,
  GraphicsLabSceneId,
  ParticleRenderMode,
  QualityOverrideParams,
} from '../engine/types.ts';

export interface GraphicsLabOverlayProps {
  snapshot: EngineDiagnosticsSnapshot;
  onSelectScene: (scene: GraphicsLabSceneId) => void;
  onOverridesChange: (patch: Partial<QualityOverrideParams>) => void;
  onCameraAngle: (azDeg: number, elDeg: number, dist: number) => void;
  onExitLab: () => void;
}

const LAB_SCENES: ReadonlyArray<{ id: GraphicsLabSceneId; label: string }> = [
  { id: 'typography', label: '1. Type' },
  { id: 'photo', label: '2. Photo' },
  { id: 'heart-tap', label: '3. Heart Tap' },
  { id: 'rose', label: '4. Rose' },
  { id: 'petals', label: '5. Petals' },
  { id: 'atmosphere', label: '6. Atmosphere' },
  { id: 'celestial', label: '7. Celestial' },
  { id: 'combined', label: '8. Orbit' },
];

const PHOTO_MODES: ReadonlyArray<{ id: ParticleRenderMode; label: string }> = [
  { id: 'adaptive-splat', label: 'Adaptive Splat' },
  { id: 'gaussian-splat', label: 'Gaussian' },
  { id: 'instanced-quad', label: 'Billboard Quad' },
  { id: 'legacy-soft', label: 'Legacy Baseline' },
];

const ATMOSPHERES: ReadonlyArray<{ id: AtmospherePresetId; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'botanical-crimson', label: 'Crimson' },
  { id: 'celestial-midnight', label: 'Celestial' },
  { id: 'photographic-stillness', label: 'Stillness' },
];

const CAMERA_VIEWS: ReadonlyArray<{
  label: string;
  az: number;
  el: number;
  dist: number;
}> = [
  { label: 'Front', az: 0, el: 12, dist: 3.5 },
  { label: '3/4 View', az: 24, el: 22, dist: 3.4 },
  { label: 'Top Macro', az: 8, el: 64, dist: 2.25 },
  { label: 'Side', az: 82, el: 10, dist: 3.6 },
];

/**
 * Isolated 8-scene Cinematic Graphics Laboratory (`?lab=graphics`) sharing the
 * persistent production renderer for direct A/B comparisons on smartphone & desktop.
 */
export function GraphicsLabOverlay({
  snapshot,
  onSelectScene,
  onOverridesChange,
  onCameraAngle,
  onExitLab,
}: GraphicsLabOverlayProps) {
  const [hidden, setHidden] = useState(false);
  const ov = snapshot.qualityOverrides;
  const hw = snapshot.hardware;

  if (hidden) {
    return (
      <div className="lab-hud-collapsed" data-ui-interactive="true">
        <button
          type="button"
          className="mob-diag__btn mob-diag__btn--active"
          onClick={() => setHidden(false)}
        >
          Show Lab UI ({snapshot.labScene})
        </button>
      </div>
    );
  }

  return (
    <aside
      className="lab-dock"
      data-lab="graphics"
      aria-label="Cinematic Graphics Laboratory"
      data-ui-interactive="true"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="lab-dock__header">
        <span className="mob-diag__badge">
          GRAPHICS LAB · {hw.canvasBufferWidth}×{hw.canvasBufferHeight} ({snapshot.quality.dpr.toFixed(2)}×) ·{' '}
          {snapshot.quality.approxFps} FPS
        </span>
        <div className="mob-diag__bar-actions">
          <button
            type="button"
            className="mob-diag__toggle"
            onClick={() => setHidden(true)}
          >
            Hide UI
          </button>
          <button type="button" className="mob-diag__toggle" onClick={onExitLab}>
            Story Mode
          </button>
        </div>
      </div>

      <div className="lab-dock__scenes" role="tablist" aria-label="Laboratory inspection scenes">
        {LAB_SCENES.map((s) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={snapshot.labScene === s.id}
            className={`mob-diag__btn ${
              snapshot.labScene === s.id ? 'mob-diag__btn--active' : ''
            }`}
            onClick={() => onSelectScene(s.id)}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="lab-dock__ab">
        {(snapshot.labScene === 'photo' || snapshot.labScene === 'heart-tap') && (
          <div className="mob-diag__controls">
            {PHOTO_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`mob-diag__btn ${
                  ov.particleRenderMode === m.id ? 'mob-diag__btn--active' : ''
                }`}
                onClick={() => onOverridesChange({ particleRenderMode: m.id })}
              >
                {m.label}
              </button>
            ))}
          </div>
        )}

        {(snapshot.labScene === 'rose' ||
          snapshot.labScene === 'petals' ||
          snapshot.labScene === 'celestial' ||
          snapshot.labScene === 'combined') && (
          <div className="mob-diag__controls">
            <button
              type="button"
              className={`mob-diag__btn ${
                ov.improvedBotanicalEnabled ? 'mob-diag__btn--active' : ''
              }`}
              onClick={() =>
                onOverridesChange({
                  improvedBotanicalEnabled: !ov.improvedBotanicalEnabled,
                })
              }
            >
              {ov.improvedBotanicalEnabled ? 'Botanical: Improved' : 'Botanical: Baseline'}
            </button>
            {CAMERA_VIEWS.map((v) => (
              <button
                key={v.label}
                type="button"
                className="mob-diag__btn"
                onClick={() => onCameraAngle(v.az, v.el, v.dist)}
              >
                {v.label}
              </button>
            ))}
          </div>
        )}

        <div className="mob-diag__controls">
          {ATMOSPHERES.map((a) => (
            <button
              key={a.id}
              type="button"
              className={`mob-diag__btn ${
                ov.atmosphereOverride === a.id ? 'mob-diag__btn--active' : ''
              }`}
              onClick={() => onOverridesChange({ atmosphereOverride: a.id })}
            >
              {a.label}
            </button>
          ))}
          <button
            type="button"
            className={`mob-diag__btn ${
              ov.opticalEffectsEnabled ? 'mob-diag__btn--active' : ''
            }`}
            onClick={() =>
              onOverridesChange({ opticalEffectsEnabled: !ov.opticalEffectsEnabled })
            }
          >
            {ov.opticalEffectsEnabled ? 'Optical: ON' : 'Optical: OFF'}
          </button>
        </div>
      </div>
    </aside>
  );
}
