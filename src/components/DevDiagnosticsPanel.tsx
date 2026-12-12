import { useRef, useState } from 'react';
import { MAX_LOADED_PHOTOS } from '../engine/AssetManager.ts';
import type {
  EngineDiagnosticsSnapshot,
  FlowerInspectionState,
  Gate2TuningParams,
  PaletteOverrideMode,
  PhotoMetadata,
  QualityMode,
} from '../engine/types.ts';

export interface DevDiagnosticsPanelProps {
  snapshot: EngineDiagnosticsSnapshot;
  photos: readonly PhotoMetadata[];
  visible: boolean;
  onHide: () => void;
  onQualityModeChange: (mode: QualityMode) => void;
  onAddLocalFiles: (files: FileList) => Promise<{ addedCount: number; errors: string[] }>;
  onReplacePhoto: (index: number, file: File) => Promise<{ addedCount: number; errors: string[] }>;
  onRemovePhoto: (index: number) => void;
  onResetDefaults: () => void;
  onAssignSlot: (slot: 0 | 1 | 2, photoIndex: number) => void;
  onScrubProgress: (progress: number) => void;
  onToggleAutoPlay: () => void;
  onReplay: () => void;
  onUpdateTuning: (patch: Partial<Gate2TuningParams>) => void;
  onUpdateFlowerInspection: (patch: Partial<FlowerInspectionState>) => void;
}

const QUALITY_MODES: readonly { id: QualityMode; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'conservative', label: 'Low (16k)' },
  { id: 'balanced', label: 'Mid (34k)' },
  { id: 'refined', label: 'High (64k)' },
];

const PALETTE_MODES: readonly { id: PaletteOverrideMode; label: string }[] = [
  { id: 'photo-adaptive', label: 'Photo Adaptive' },
  { id: 'midnight-plum', label: 'Plum' },
  { id: 'warm-champagne', label: 'Champagne' },
  { id: 'custom', label: 'Custom' },
];

/**
 * Collapsible development panel for private local photo selection,
 * Gate 2 visual/shader tuning, playback controls, and telemetry.
 */
export function DevDiagnosticsPanel({
  snapshot,
  photos,
  visible,
  onHide,
  onQualityModeChange,
  onAddLocalFiles,
  onReplacePhoto,
  onRemovePhoto,
  onResetDefaults,
  onAssignSlot,
  onScrubProgress,
  onToggleAutoPlay,
  onReplay,
  onUpdateTuning,
  onUpdateFlowerInspection,
}: DevDiagnosticsPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const replaceIndexRef = useRef<number>(0);

  const [photoStatus, setPhotoStatus] = useState<string>('');
  const [photoErrors, setPhotoErrors] = useState<string[]>([]);
  const [isLoadingPhotos, setIsLoadingPhotos] = useState<boolean>(false);

  if (!visible) return null;

  const { timeline, quality, interaction, tuning } = snapshot;
  const rawPct = (timeline.rawProgress * 100).toFixed(1);
  const visualPct = (timeline.visualProgress * 100).toFixed(1);

  const lastDecisionText = interaction.lastDecision
    ? interaction.lastDecision.kind === 'confirmed'
      ? `confirmed (${interaction.lastDecision.tap?.source ?? 'pointer'})`
      : `rejected (${interaction.lastDecision.reason ?? 'unknown'})`
    : 'none';

  const handleFileSelection = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsLoadingPhotos(true);
    setPhotoErrors([]);
    setPhotoStatus('Decoding local photographs in browser memory…');
    try {
      const result = await onAddLocalFiles(files);
      setPhotoErrors(result.errors);
      setPhotoStatus(
        result.addedCount > 0
          ? `Loaded ${result.addedCount} local photograph${result.addedCount === 1 ? '' : 's'} (localhost memory only).`
          : '',
      );
    } finally {
      setIsLoadingPhotos(false);
      e.target.value = '';
    }
  };

  const handleReplaceSelection = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsLoadingPhotos(true);
    setPhotoErrors([]);
    try {
      const result = await onReplacePhoto(replaceIndexRef.current, file);
      setPhotoErrors(result.errors);
      setPhotoStatus(result.addedCount > 0 ? 'Replaced photograph cleanly.' : '');
    } finally {
      setIsLoadingPhotos(false);
      e.target.value = '';
    }
  };

  return (
    <aside
      id="gate2-controls-drawer"
      className="dev-drawer"
      aria-label="Development controls and diagnostics"
      data-ui-interactive="true"
    >
      <div className="dev-drawer__header">
        <h2 className="dev-drawer__title">Developer Controls &amp; Telemetry</h2>
        <button
          type="button"
          className="dev-chip"
          onClick={onHide}
          aria-label="Hide controls panel"
        >
          Hide
        </button>
      </div>

      <div className="dev-drawer__body">
        {/* 1. Local Private Photo Loader */}
        <section className="dev-section">
          <h3 className="dev-section__title">
            Local Photographs ({photos.length}/{MAX_LOADED_PHOTOS})
          </h3>
          <p className="dev-note">
            Files decode locally in browser memory only. Never uploaded or persisted.
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            multiple
            className="sr-only"
            onChange={handleFileSelection}
            aria-label="Choose local photograph files"
          />
          <input
            ref={replaceInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            className="sr-only"
            onChange={handleReplaceSelection}
            aria-label="Replace photograph file"
          />

          <div className="dev-row">
            <button
              type="button"
              className="dev-chip dev-chip--active"
              disabled={isLoadingPhotos}
              onClick={() => fileInputRef.current?.click()}
            >
              {isLoadingPhotos ? 'Decoding…' : 'Select local photos'}
            </button>
            <button
              type="button"
              className="dev-chip"
              disabled={isLoadingPhotos}
              onClick={() => {
                onResetDefaults();
                setPhotoErrors([]);
                setPhotoStatus('Restored synthetic demonstration studies.');
              }}
            >
              Use synthetic studies
            </button>
          </div>

          {photoStatus && <p className="dev-note">{photoStatus}</p>}
          {photoErrors.map((err, idx) => (
            <p key={idx} className="dev-error">
              {err}
            </p>
          ))}

          <div className="dev-photo-list">
            {photos.map((photo, idx) => {
              const isA = snapshot.activeSlotIndices[0] === idx;
              const isB = snapshot.activeSlotIndices[1] === idx;
              const isC = snapshot.activeSlotIndices[2] === idx;
              return (
                <div key={photo.id} className="dev-photo-item">
                  <div className="dev-photo-item__top">
                    <span className="dev-photo-item__label" title={photo.label}>
                      {photo.label}
                    </span>
                    <span className="dev-photo-item__swatches" aria-hidden="true">
                      <span
                        className="dev-swatch"
                        style={{ backgroundColor: photo.palette.dominantHex }}
                      />
                      <span
                        className="dev-swatch"
                        style={{ backgroundColor: photo.palette.accentHex }}
                      />
                    </span>
                  </div>
                  <div className="dev-row">
                    <button
                      type="button"
                      className={`dev-chip ${isA ? 'dev-chip--active' : ''}`}
                      onClick={() => onAssignSlot(0, idx)}
                    >
                      Slot I
                    </button>
                    <button
                      type="button"
                      className={`dev-chip ${isB ? 'dev-chip--active' : ''}`}
                      onClick={() => onAssignSlot(1, idx)}
                    >
                      Slot II
                    </button>
                    <button
                      type="button"
                      className={`dev-chip ${isC ? 'dev-chip--active' : ''}`}
                      onClick={() => onAssignSlot(2, idx)}
                    >
                      Slot III
                    </button>
                    <button
                      type="button"
                      className="dev-chip"
                      onClick={() => {
                        replaceIndexRef.current = idx;
                        replaceInputRef.current?.click();
                      }}
                    >
                      Replace
                    </button>
                    {photos.length > 1 && (
                      <button
                        type="button"
                        className="dev-chip"
                        onClick={() => onRemovePhoto(idx)}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 2. Timeline & Playback */}
        <section className="dev-section">
          <h3 className="dev-section__title">Timeline &amp; Playback</h3>
          <div className="dev-row">
            <button
              type="button"
              className={`dev-chip ${snapshot.isAutoPlaying ? 'dev-chip--active' : ''}`}
              disabled={timeline.reducedMotion}
              onClick={onToggleAutoPlay}
            >
              {snapshot.isAutoPlaying ? 'Pause' : 'Play preview'}
            </button>
            <button type="button" className="dev-chip" onClick={onReplay}>
              Replay
            </button>
          </div>
          <label className="dev-slider-row">
            <span>Timeline progress</span>
            <span>
              {rawPct}% / {visualPct}%
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.002}
              value={timeline.rawProgress}
              onChange={(e) => onScrubProgress(Number(e.target.value))}
            />
          </label>
        </section>

        {/* 3. Quality & Telemetry */}
        <section className="dev-section">
          <h3 className="dev-section__title">Quality &amp; Telemetry</h3>
          <div className="dev-row">
            {QUALITY_MODES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`dev-chip ${quality.mode === item.id ? 'dev-chip--active' : ''}`}
                onClick={() => onQualityModeChange(item.id)}
                aria-pressed={quality.mode === item.id}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="dev-metrics-grid">
            <span className="dev-metrics-grid__key">WebGL</span>
            <span className="dev-metrics-grid__val">
              {snapshot.webglVersionLabel} ({snapshot.webglStatus})
            </span>

            <span className="dev-metrics-grid__key">Viewport / DPR</span>
            <span className="dev-metrics-grid__val">
              {snapshot.viewportWidth}×{snapshot.viewportHeight} @ {quality.dpr.toFixed(2)}
            </span>

            <span className="dev-metrics-grid__key">Preset / Particles</span>
            <span className="dev-metrics-grid__val">
              {quality.activePreset} / {quality.particleCount} (+{quality.ambientParticleCount})
            </span>

            <span className="dev-metrics-grid__key">Sharp surface</span>
            <span className="dev-metrics-grid__val">
              {snapshot.activeSharpSlot ?? 'none'} ({(snapshot.sharpPhotoOpacity * 100).toFixed(0)}%)
            </span>

            <span className="dev-metrics-grid__key">Draw calls / Tris</span>
            <span className="dev-metrics-grid__val">
              {snapshot.drawCalls} / {snapshot.triangles}
            </span>

            <span className="dev-metrics-grid__key">Rose petals / verts</span>
            <span className="dev-metrics-grid__val">
              {snapshot.flowerStats.petalCount} / {snapshot.flowerStats.vertexCount}
            </span>

            <span className="dev-metrics-grid__key">Frame med / p95</span>
            <span className="dev-metrics-grid__val">
              {quality.medianFrameTimeMs.toFixed(1)} / {quality.p95FrameTimeMs.toFixed(1)} ms (~
              {quality.approxFps} fps)
            </span>

            <span className="dev-metrics-grid__key">Active loops</span>
            <span className="dev-metrics-grid__val">{snapshot.activeLoopCount}</span>

            <span className="dev-metrics-grid__key">Taps / Rejected</span>
            <span className="dev-metrics-grid__val">
              {interaction.confirmedTapCount} / {interaction.rejectedGestureCount}
            </span>

            <span className="dev-metrics-grid__key">Last gesture</span>
            <span className="dev-metrics-grid__val">{lastDecisionText}</span>
          </div>
        </section>

        {/* 4. Visual & Physics Tuning */}
        <section className="dev-section">
          <h3 className="dev-section__title">Particle &amp; Atmosphere Tuning</h3>

          <label className="dev-slider-row">
            <span>Particle size</span>
            <span>{tuning.particleSize.toFixed(2)}×</span>
            <input
              type="range"
              min={0.5}
              max={2.0}
              step={0.05}
              value={tuning.particleSize}
              onChange={(e) => onUpdateTuning({ particleSize: Number(e.target.value) })}
            />
          </label>

          <label className="dev-slider-row">
            <span>Turbulence strength</span>
            <span>{tuning.turbulenceStrength.toFixed(2)}</span>
            <input
              type="range"
              min={0}
              max={2.0}
              step={0.05}
              value={tuning.turbulenceStrength}
              onChange={(e) => onUpdateTuning({ turbulenceStrength: Number(e.target.value) })}
            />
          </label>

          <label className="dev-slider-row">
            <span>Vortex strength</span>
            <span>{tuning.vortexStrength.toFixed(2)}</span>
            <input
              type="range"
              min={0.3}
              max={2.0}
              step={0.05}
              value={tuning.vortexStrength}
              onChange={(e) => onUpdateTuning({ vortexStrength: Number(e.target.value) })}
            />
          </label>

          <label className="dev-slider-row">
            <span>Disturbance radius</span>
            <span>{tuning.disturbanceRadius.toFixed(2)}</span>
            <input
              type="range"
              min={0.3}
              max={1.6}
              step={0.04}
              value={tuning.disturbanceRadius}
              onChange={(e) => onUpdateTuning({ disturbanceRadius: Number(e.target.value) })}
            />
          </label>

          <label className="dev-slider-row">
            <span>Disturbance strength</span>
            <span>{tuning.disturbanceStrength.toFixed(2)}</span>
            <input
              type="range"
              min={0.2}
              max={2.0}
              step={0.05}
              value={tuning.disturbanceStrength}
              onChange={(e) => onUpdateTuning({ disturbanceStrength: Number(e.target.value) })}
            />
          </label>

          <label className="dev-slider-row">
            <span>Recovery duration</span>
            <span>{tuning.recoveryDurationSec.toFixed(2)} s</span>
            <input
              type="range"
              min={0.4}
              max={3.5}
              step={0.05}
              value={tuning.recoveryDurationSec}
              onChange={(e) => onUpdateTuning({ recoveryDurationSec: Number(e.target.value) })}
            />
          </label>

          <label className="dev-slider-row">
            <span>Atmospheric density</span>
            <span>{tuning.atmosphericDensity.toFixed(2)}×</span>
            <input
              type="range"
              min={0}
              max={2.0}
              step={0.05}
              value={tuning.atmosphericDensity}
              onChange={(e) => onUpdateTuning({ atmosphericDensity: Number(e.target.value) })}
            />
          </label>

          <div className="dev-row" role="group" aria-label="Environment palette mode">
            {PALETTE_MODES.map((pm) => (
              <button
                key={pm.id}
                type="button"
                className={`dev-chip ${tuning.paletteMode === pm.id ? 'dev-chip--active' : ''}`}
                onClick={() => onUpdateTuning({ paletteMode: pm.id })}
              >
                {pm.label}
              </button>
            ))}
          </div>

          {tuning.paletteMode === 'custom' && (
            <div className="dev-color-row">
              <label>
                <span>Backdrop</span>
                <input
                  type="color"
                  value={tuning.customDominantHex}
                  onChange={(e) => onUpdateTuning({ customDominantHex: e.target.value })}
                />
              </label>
              <label>
                <span>Accent</span>
                <input
                  type="color"
                  value={tuning.customAccentHex}
                  onChange={(e) => onUpdateTuning({ customAccentHex: e.target.value })}
                />
              </label>
            </div>
          )}

          <div className="dev-row">
            <button
              type="button"
              className={`dev-chip ${tuning.showCalibrationCore ? 'dev-chip--active' : ''}`}
              onClick={() =>
                onUpdateTuning({ showCalibrationCore: !tuning.showCalibrationCore })
              }
            >
              Gate 1 calibration rig: {tuning.showCalibrationCore ? 'On' : 'Off'}
            </button>
          </div>
        </section>
        {/* 5. Gate 3A Isolated Botanical Inspection */}
        <section className="dev-section">
          <h3 className="dev-section__title">Gate 3A Rose Inspection</h3>
          <div className="dev-row">
            <button
              type="button"
              className={`dev-chip ${snapshot.flowerInspection.enabled ? 'dev-chip--active' : ''}`}
              onClick={() =>
                onUpdateFlowerInspection({
                  enabled: !snapshot.flowerInspection.enabled,
                })
              }
            >
              Isolated Rose Mode: {snapshot.flowerInspection.enabled ? 'On' : 'Off'}
            </button>
          </div>

          {snapshot.flowerInspection.enabled && (
            <>
              <div className="dev-row">
                <button
                  type="button"
                  className="dev-chip"
                  onClick={() =>
                    onUpdateFlowerInspection({
                      cameraAzimuthDeg: 0,
                      cameraElevationDeg: 18,
                      cameraDistance: 3.3,
                      cameraTargetY: 0.12,
                    })
                  }
                >
                  Front
                </button>
                <button
                  type="button"
                  className="dev-chip"
                  onClick={() =>
                    onUpdateFlowerInspection({
                      cameraAzimuthDeg: 86,
                      cameraElevationDeg: 14,
                      cameraDistance: 3.3,
                      cameraTargetY: 0.06,
                    })
                  }
                >
                  Side
                </button>
                <button
                  type="button"
                  className="dev-chip"
                  onClick={() =>
                    onUpdateFlowerInspection({
                      cameraAzimuthDeg: 12,
                      cameraElevationDeg: 76,
                      cameraDistance: 2.9,
                      cameraTargetY: 0.16,
                    })
                  }
                >
                  Top
                </button>
                <button
                  type="button"
                  className="dev-chip"
                  onClick={() =>
                    onUpdateFlowerInspection({
                      cameraAzimuthDeg: 32,
                      cameraElevationDeg: 30,
                      cameraDistance: 3.35,
                      cameraTargetY: 0.16,
                    })
                  }
                >
                  3/4
                </button>
                <button
                  type="button"
                  className="dev-chip"
                  onClick={() =>
                    onUpdateFlowerInspection({
                      cameraAzimuthDeg: 22,
                      cameraElevationDeg: 36,
                      cameraDistance: 1.75,
                      cameraTargetY: 0.24,
                    })
                  }
                >
                  Macro
                </button>
              </div>

              <label className="dev-slider-row">
                <span>Bloom progress</span>
                <span>{(snapshot.flowerInspection.config.bloomProgress * 100).toFixed(0)}%</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={snapshot.flowerInspection.config.bloomProgress}
                  onChange={(e) =>
                    onUpdateFlowerInspection({
                      config: {
                        ...snapshot.flowerInspection.config,
                        bloomProgress: Number(e.target.value),
                      },
                    })
                  }
                />
              </label>

              <label className="dev-slider-row">
                <span>Petal separation</span>
                <span>{(snapshot.flowerInspection.config.separationProgress * 100).toFixed(0)}%</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={snapshot.flowerInspection.config.separationProgress}
                  onChange={(e) =>
                    onUpdateFlowerInspection({
                      config: {
                        ...snapshot.flowerInspection.config,
                        separationProgress: Number(e.target.value),
                      },
                    })
                  }
                />
              </label>

              <label className="dev-slider-row">
                <span>Petal count</span>
                <span>{snapshot.flowerInspection.config.petalCount}</span>
                <input
                  type="range"
                  min={18}
                  max={48}
                  step={1}
                  value={snapshot.flowerInspection.config.petalCount}
                  onChange={(e) =>
                    onUpdateFlowerInspection({
                      config: {
                        ...snapshot.flowerInspection.config,
                        petalCount: Number(e.target.value),
                      },
                    })
                  }
                />
              </label>

              <label className="dev-slider-row">
                <span>Petal width</span>
                <span>{snapshot.flowerInspection.config.petalWidth.toFixed(2)}×</span>
                <input
                  type="range"
                  min={0.6}
                  max={1.5}
                  step={0.02}
                  value={snapshot.flowerInspection.config.petalWidth}
                  onChange={(e) =>
                    onUpdateFlowerInspection({
                      config: {
                        ...snapshot.flowerInspection.config,
                        petalWidth: Number(e.target.value),
                      },
                    })
                  }
                />
              </label>

              <label className="dev-slider-row">
                <span>Curvature</span>
                <span>{snapshot.flowerInspection.config.curvature.toFixed(2)}</span>
                <input
                  type="range"
                  min={0.4}
                  max={1.8}
                  step={0.05}
                  value={snapshot.flowerInspection.config.curvature}
                  onChange={(e) =>
                    onUpdateFlowerInspection({
                      config: {
                        ...snapshot.flowerInspection.config,
                        curvature: Number(e.target.value),
                      },
                    })
                  }
                />
              </label>

              <label className="dev-slider-row">
                <span>Cupping</span>
                <span>{snapshot.flowerInspection.config.cupping.toFixed(2)}</span>
                <input
                  type="range"
                  min={0.3}
                  max={1.8}
                  step={0.05}
                  value={snapshot.flowerInspection.config.cupping}
                  onChange={(e) =>
                    onUpdateFlowerInspection({
                      config: {
                        ...snapshot.flowerInspection.config,
                        cupping: Number(e.target.value),
                      },
                    })
                  }
                />
              </label>

              <label className="dev-slider-row">
                <span>Edge curl</span>
                <span>{snapshot.flowerInspection.config.edgeCurl.toFixed(2)}</span>
                <input
                  type="range"
                  min={0}
                  max={2.0}
                  step={0.05}
                  value={snapshot.flowerInspection.config.edgeCurl}
                  onChange={(e) =>
                    onUpdateFlowerInspection({
                      config: {
                        ...snapshot.flowerInspection.config,
                        edgeCurl: Number(e.target.value),
                      },
                    })
                  }
                />
              </label>

              <label className="dev-slider-row">
                <span>Wind strength</span>
                <span>{snapshot.flowerInspection.config.windStrength.toFixed(2)}</span>
                <input
                  type="range"
                  min={0}
                  max={2.0}
                  step={0.05}
                  value={snapshot.flowerInspection.config.windStrength}
                  onChange={(e) =>
                    onUpdateFlowerInspection({
                      config: {
                        ...snapshot.flowerInspection.config,
                        windStrength: Number(e.target.value),
                      },
                    })
                  }
                />
              </label>

              <label className="dev-slider-row">
                <span>Camera distance</span>
                <span>{snapshot.flowerInspection.cameraDistance.toFixed(2)}</span>
                <input
                  type="range"
                  min={1.4}
                  max={6.5}
                  step={0.05}
                  value={snapshot.flowerInspection.cameraDistance}
                  onChange={(e) =>
                    onUpdateFlowerInspection({
                      cameraDistance: Number(e.target.value),
                    })
                  }
                />
              </label>

              <label className="dev-slider-row">
                <span>Camera rotation</span>
                <span>{snapshot.flowerInspection.cameraAzimuthDeg.toFixed(0)}°</span>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={2}
                  value={snapshot.flowerInspection.cameraAzimuthDeg}
                  onChange={(e) =>
                    onUpdateFlowerInspection({
                      cameraAzimuthDeg: Number(e.target.value),
                    })
                  }
                />
              </label>

              <div className="dev-color-row">
                <label>
                  <span>Base</span>
                  <input
                    type="color"
                    value={snapshot.flowerInspection.config.baseColorHex}
                    onChange={(e) =>
                      onUpdateFlowerInspection({
                        config: {
                          ...snapshot.flowerInspection.config,
                          baseColorHex: e.target.value,
                        },
                      })
                    }
                  />
                </label>
                <label>
                  <span>Mid</span>
                  <input
                    type="color"
                    value={snapshot.flowerInspection.config.midColorHex}
                    onChange={(e) =>
                      onUpdateFlowerInspection({
                        config: {
                          ...snapshot.flowerInspection.config,
                          midColorHex: e.target.value,
                        },
                      })
                    }
                  />
                </label>
                <label>
                  <span>Tip</span>
                  <input
                    type="color"
                    value={snapshot.flowerInspection.config.tipColorHex}
                    onChange={(e) =>
                      onUpdateFlowerInspection({
                        config: {
                          ...snapshot.flowerInspection.config,
                          tipColorHex: e.target.value,
                        },
                      })
                    }
                  />
                </label>
              </div>
            </>
          )}
        </section>
      </div>
    </aside>
  );
}
