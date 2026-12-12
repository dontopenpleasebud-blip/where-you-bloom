import { useRef, useState } from 'react';
import { MAX_LOADED_PHOTOS } from '../engine/AssetManager.ts';
import {
  isLocalhostOrigin,
  readImagesFromDirectoryHandle,
  saveCachedDirectoryHandle,
  supportsDirectoryPicker,
} from '../engine/LocalPhotoCache.ts';
import type {
  EngineDiagnosticsSnapshot,
  FlowerInspectionState,
  Gate2TuningParams,
  InspectionMode,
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
  onAddLocalFiles: (
    files: FileList | readonly File[],
    onProgress?: (loaded: number, total: number) => void,
    replaceExisting?: boolean,
  ) => Promise<{ addedCount: number; errors: string[] }>;
  reconnectFolderName?: string | null;
  onReconnectFolder?: () => Promise<void>;
  onReplacePhoto: (index: number, file: File) => Promise<{ addedCount: number; errors: string[] }>;
  onRemovePhoto: (index: number) => void;
  onReorderPhoto: (fromIndex: number, toIndex: number) => void;
  onSetHeroPhoto: (id: string) => void;
  onSetMosaicTarget: (id: string) => void;
  onSetPhotoCaption: (id: string, caption: string) => void;
  onSetPhotoEnvOverride: (id: string, mode: PaletteOverrideMode | null) => void;
  onResetDefaults: () => void;
  onScrubProgress: (progress: number) => void;
  onToggleAutoPlay: () => void;
  onReplay: () => void;
  onUpdateTuning: (patch: Partial<Gate2TuningParams>) => void;
  onUpdateFlowerInspection: (patch: Partial<FlowerInspectionState>) => void;
  onSetInspectionMode: (mode: InspectionMode, progress?: number) => void;
}

const QUALITY_MODES: readonly { id: QualityMode; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'conservative', label: 'Low (16k)' },
  { id: 'balanced', label: 'Mid (34k)' },
  { id: 'refined', label: 'High (64k)' },
];

const PALETTE_MODES: readonly { id: PaletteOverrideMode; label: string }[] = [
  { id: 'photo-adaptive', label: 'Adaptive' },
  { id: 'midnight-plum', label: 'Plum' },
  { id: 'warm-champagne', label: 'Champagne' },
  { id: 'custom', label: 'Custom' },
];

const INSPECTION_MODES: readonly { id: InspectionMode; label: string }[] = [
  { id: 'none', label: 'Story' },
  { id: 'flower', label: 'Rose' },
  { id: 'gallery', label: 'Gallery' },
  { id: 'mosaic', label: 'Mosaic' },
  { id: 'crystal', label: 'Crystal' },
  { id: 'ribbon', label: 'Ribbons' },
];

function cycleEnvOverride(current: PaletteOverrideMode | null | undefined): PaletteOverrideMode | null {
  const order: Array<PaletteOverrideMode | null> = [
    null,
    'midnight-plum',
    'warm-champagne',
  ];
  const idx = order.indexOf(current ?? null);
  return order[(idx + 1) % order.length];
}

/**
 * Collapsible development panel for managing 1..15 local photos, ordering,
 * Hero/Mosaic assignments, isolated subsystem inspection, shader tuning, and telemetry.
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
  onReorderPhoto,
  onSetHeroPhoto,
  onSetMosaicTarget,
  onSetPhotoCaption,
  onSetPhotoEnvOverride,
  onResetDefaults,
  onScrubProgress,
  onToggleAutoPlay,
  onReplay,
  onUpdateTuning,
  onUpdateFlowerInspection,
  onSetInspectionMode,
  reconnectFolderName,
  onReconnectFolder,
}: DevDiagnosticsPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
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
    setPhotoStatus(`Decoding 0/${files.length} photographs locally…`);
    try {
      const result = await onAddLocalFiles(files, (loaded, total) => {
        setPhotoStatus(`Decoding ${loaded}/${total} photographs locally…`);
      });
      setPhotoErrors(result.errors);
      setPhotoStatus(
        result.addedCount > 0
          ? `Loaded ${result.addedCount} local photograph${result.addedCount === 1 ? '' : 's'} into browser memory.`
          : '',
      );
    } finally {
      setIsLoadingPhotos(false);
      e.target.value = '';
    }
  };

  const handleFolderSelectClick = async () => {
    if (supportsDirectoryPicker()) {
      try {
        const picker = (
          window as unknown as {
            showDirectoryPicker: (opts?: { mode?: 'read' }) => Promise<FileSystemDirectoryHandle>;
          }
        ).showDirectoryPicker;
        const dirHandle = await picker({ mode: 'read' });
        setIsLoadingPhotos(true);
        setPhotoErrors([]);
        const res = await readImagesFromDirectoryHandle(dirHandle, true);
        if (res.files.length === 0) {
          setPhotoErrors(['No supported JPEG/PNG/WebP/AVIF images found inside that folder.']);
          setIsLoadingPhotos(false);
          return;
        }
        if (isLocalhostOrigin()) {
          await saveCachedDirectoryHandle(dirHandle);
        }
        const loaded = await onAddLocalFiles(
          res.files,
          (done, total) => setPhotoStatus(`Decoding ${done}/${total} images from ${res.folderName}…`),
          true,
        );
        setPhotoErrors(loaded.errors);
        setPhotoStatus(
          loaded.addedCount > 0
            ? `Connected folder "${res.folderName}" (${loaded.addedCount} photos). Saved permission for localhost refresh.`
            : '',
        );
      } catch (err) {
        if ((err as { name?: string })?.name !== 'AbortError') {
          folderInputRef.current?.click();
        }
      } finally {
        setIsLoadingPhotos(false);
      }
      return;
    }
    folderInputRef.current?.click();
  };

  const handleFallbackFolderInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFiles = e.target.files;
    if (!rawFiles || rawFiles.length === 0) return;
    const sortedImages = Array.from(rawFiles)
      .filter((f) => /\.(jpe?g|png|webp|avif)$/i.test(f.name))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    if (sortedImages.length === 0) return;

    setIsLoadingPhotos(true);
    setPhotoErrors([]);
    try {
      const result = await onAddLocalFiles(
        sortedImages,
        (done, total) => setPhotoStatus(`Decoding ${done}/${total} folder photographs…`),
        true,
      );
      setPhotoErrors(result.errors);
      setPhotoStatus(
        result.addedCount > 0 ? `Loaded ${result.addedCount} sorted photographs from folder.` : '',
      );
    } finally {
      setIsLoadingPhotos(false);
      e.target.value = '';
    }
  };

  const handleDropPhotos = async (e: React.DragEvent<HTMLElement>) => {
    if (!e.dataTransfer?.files || e.dataTransfer.files.length === 0) return;
    e.preventDefault();
    const sorted = Array.from(e.dataTransfer.files).sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true }),
    );
    setIsLoadingPhotos(true);
    setPhotoErrors([]);
    try {
      const result = await onAddLocalFiles(sorted, (done, total) =>
        setPhotoStatus(`Decoding ${done}/${total} dropped photographs…`),
      );
      setPhotoErrors(result.errors);
      setPhotoStatus(result.addedCount > 0 ? `Loaded ${result.addedCount} dropped photographs.` : '');
    } finally {
      setIsLoadingPhotos(false);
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
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => void handleDropPhotos(e)}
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
        {/* 1. Dynamic Photo Collection Manager */}
        <section className="dev-section">
          <h3 className="dev-section__title">
            Photo Collection ({photos.length}/{MAX_LOADED_PHOTOS})
          </h3>
          <p className="dev-note">
            Local File API only. Never uploaded, committed, or persisted.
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
            ref={folderInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            multiple
            {...({ webkitdirectory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
            className="sr-only"
            onChange={handleFallbackFolderInput}
            aria-label="Choose local photograph folder"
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
              onClick={() => void handleFolderSelectClick()}
            >
              {isLoadingPhotos ? 'Decoding…' : 'Load test-photos folder'}
            </button>
            <button
              type="button"
              className="dev-chip"
              disabled={isLoadingPhotos}
              onClick={() => fileInputRef.current?.click()}
            >
              Select files
            </button>
            {reconnectFolderName && onReconnectFolder && (
              <button
                type="button"
                className="dev-chip dev-chip--active"
                disabled={isLoadingPhotos}
                onClick={() => void onReconnectFolder()}
              >
                Reconnect {reconnectFolderName}
              </button>
            )}
            <button
              type="button"
              className="dev-chip"
              disabled={isLoadingPhotos}
              onClick={() => {
                onResetDefaults();
                setPhotoErrors([]);
                setPhotoStatus('Restored 7 synthetic demonstration studies.');
              }}
            >
              Use 7 synthetic studies
            </button>
          </div>

          {photoStatus && <p className="dev-note">{photoStatus}</p>}
          {photoErrors.map((err, idx) => (
            <p key={idx} className="dev-error">
              {err}
            </p>
          ))}

          <div className="dev-photo-list">
            {photos.map((photo, idx) => (
              <div key={photo.id} className="dev-photo-item">
                <div className="dev-photo-item__top">
                  <span className="dev-photo-item__label" title={photo.label}>
                    #{idx + 1} · {photo.label}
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

                <input
                  type="text"
                  className="dev-caption-input"
                  value={photo.caption ?? ''}
                  placeholder="Optional poetic caption…"
                  aria-label={`Caption for photograph ${idx + 1}`}
                  onChange={(e) => onSetPhotoCaption(photo.id, e.target.value)}
                />

                <div className="dev-row">
                  <button
                    type="button"
                    className={`dev-chip ${photo.isHero ? 'dev-chip--active' : ''}`}
                    onClick={() => onSetHeroPhoto(photo.id)}
                  >
                    Hero
                  </button>
                  <button
                    type="button"
                    className={`dev-chip ${photo.isMosaicTarget ? 'dev-chip--active' : ''}`}
                    onClick={() => onSetMosaicTarget(photo.id)}
                  >
                    Mosaic
                  </button>
                  <button
                    type="button"
                    className={`dev-chip ${photo.envOverride ? 'dev-chip--active' : ''}`}
                    onClick={() => onSetPhotoEnvOverride(photo.id, cycleEnvOverride(photo.envOverride))}
                    title="Cycle environment override for this photo"
                  >
                    Env: {photo.envOverride ?? 'Auto'}
                  </button>
                  <button
                    type="button"
                    className="dev-chip"
                    disabled={idx === 0}
                    onClick={() => onReorderPhoto(idx, idx - 1)}
                    aria-label={`Move photograph ${idx + 1} earlier`}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="dev-chip"
                    disabled={idx === photos.length - 1}
                    onClick={() => onReorderPhoto(idx, idx + 1)}
                    aria-label={`Move photograph ${idx + 1} later`}
                  >
                    ↓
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
            ))}
          </div>
        </section>

        {/* 2. Isolated Subsystem Inspection Modes */}
        <section className="dev-section">
          <h3 className="dev-section__title">Subsystem Inspection</h3>
          <div className="dev-row">
            {INSPECTION_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`dev-chip ${snapshot.inspectionMode === m.id ? 'dev-chip--active' : ''}`}
                onClick={() => onSetInspectionMode(m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>

          {snapshot.inspectionMode !== 'none' && snapshot.inspectionMode !== 'flower' && (
            <label className="dev-slider-row">
              <span>Inspection progress</span>
              <span>{(snapshot.inspectionProgress * 100).toFixed(0)}%</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={snapshot.inspectionProgress}
                onChange={(e) =>
                  onSetInspectionMode(snapshot.inspectionMode, Number(e.target.value))
                }
              />
            </label>
          )}
        </section>

        {/* 3. Timeline & Playback */}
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
              step={0.005}
              value={timeline.rawProgress}
              onChange={(e) => onScrubProgress(Number(e.target.value))}
            />
          </label>
        </section>

        {/* 4. Quality & Real-Time Performance */}
        <section className="dev-section">
          <h3 className="dev-section__title">Quality &amp; Telemetry</h3>
          <div className="dev-row">
            {QUALITY_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`dev-chip ${quality.mode === m.id ? 'dev-chip--active' : ''}`}
                onClick={() => onQualityModeChange(m.id)}
              >
                {m.label}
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

            <span className="dev-metrics-grid__key">Mosaic tiles</span>
            <span className="dev-metrics-grid__val">
              {snapshot.mosaicStats.tileCount} ({snapshot.mosaicStats.cols}×{snapshot.mosaicStats.rows})
            </span>

            <span className="dev-metrics-grid__key">Rose petals / verts</span>
            <span className="dev-metrics-grid__val">
              {snapshot.flowerStats.petalCount} / {snapshot.flowerStats.vertexCount}
            </span>

            <span className="dev-metrics-grid__key">Orbit particles</span>
            <span className="dev-metrics-grid__val">
              {snapshot.orbitParticleCount} · Route: {snapshot.interactionRoutingMode}
            </span>

            <span className="dev-metrics-grid__key">Draw calls / Tris</span>
            <span className="dev-metrics-grid__val">
              {snapshot.drawCalls} / {snapshot.triangles}
            </span>

            <span className="dev-metrics-grid__key">GPU Est VRAM</span>
            <span className="dev-metrics-grid__val">
              ~{snapshot.estimatedGpuMemoryMb.toFixed(1)} MB ({snapshot.textures} tex)
            </span>

            <span className="dev-metrics-grid__key">Frame med / p95 / max</span>
            <span className="dev-metrics-grid__val">
              {quality.medianFrameTimeMs.toFixed(1)} / {quality.p95FrameTimeMs.toFixed(1)} / {(quality.maxFrameTimeMs ?? 0).toFixed(1)} ms (~{quality.approxFps} fps)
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

        {/* 5. Gate 4 Gallery, Mosaic, Crystal & Ribbon Tuning */}
        <section className="dev-section">
          <h3 className="dev-section__title">Gate 4 Visual &amp; Physics Tuning</h3>

          <label className="dev-slider-row">
            <span>Gallery spacing</span>
            <span>{tuning.gallerySpacing.toFixed(2)}×</span>
            <input
              type="range"
              min={0.65}
              max={1.6}
              step={0.05}
              value={tuning.gallerySpacing}
              onChange={(e) => onUpdateTuning({ gallerySpacing: Number(e.target.value) })}
            />
          </label>

          <label className="dev-slider-row">
            <span>Mosaic tile budget</span>
            <span>{tuning.mosaicTileBudget.toFixed(2)}×</span>
            <input
              type="range"
              min={0.5}
              max={1.5}
              step={0.05}
              value={tuning.mosaicTileBudget}
              onChange={(e) => onUpdateTuning({ mosaicTileBudget: Number(e.target.value) })}
            />
          </label>

          <label className="dev-slider-row">
            <span>Mosaic color balance</span>
            <span>{(tuning.mosaicTintStrength * 100).toFixed(0)}%</span>
            <input
              type="range"
              min={0}
              max={0.45}
              step={0.02}
              value={tuning.mosaicTintStrength}
              onChange={(e) => onUpdateTuning({ mosaicTintStrength: Number(e.target.value) })}
            />
          </label>

          <label className="dev-slider-row">
            <span>Crystal rim highlight</span>
            <span>{tuning.crystalIorRim.toFixed(2)}</span>
            <input
              type="range"
              min={0.3}
              max={1.7}
              step={0.05}
              value={tuning.crystalIorRim}
              onChange={(e) => onUpdateTuning({ crystalIorRim: Number(e.target.value) })}
            />
          </label>

          <label className="dev-slider-row">
            <span>Crystal parting spread</span>
            <span>{tuning.crystalSeparation.toFixed(2)}×</span>
            <input
              type="range"
              min={0.5}
              max={1.6}
              step={0.05}
              value={tuning.crystalSeparation}
              onChange={(e) => onUpdateTuning({ crystalSeparation: Number(e.target.value) })}
            />
          </label>

          <label className="dev-slider-row">
            <span>Ribbon wave amplitude</span>
            <span>{tuning.ribbonWaveAmp.toFixed(2)}</span>
            <input
              type="range"
              min={0.3}
              max={1.8}
              step={0.05}
              value={tuning.ribbonWaveAmp}
              onChange={(e) => onUpdateTuning({ ribbonWaveAmp: Number(e.target.value) })}
            />
          </label>

          <label className="dev-slider-row">
            <span>Ribbon width</span>
            <span>{tuning.ribbonWidth.toFixed(2)}×</span>
            <input
              type="range"
              min={0.6}
              max={1.6}
              step={0.05}
              value={tuning.ribbonWidth}
              onChange={(e) => onUpdateTuning({ ribbonWidth: Number(e.target.value) })}
            />
          </label>

          <div className="dev-row">
            <button
              type="button"
              className={`dev-chip ${tuning.particleOnlyPhotos ? 'dev-chip--active' : ''}`}
              onClick={() => onUpdateTuning({ particleOnlyPhotos: !tuning.particleOnlyPhotos })}
            >
              {tuning.particleOnlyPhotos ? 'Mode: Particle-Only Photos' : 'Mode: Solid Quad Compare'}
            </button>
          </div>

          <label className="dev-slider-row">
            <span>Recipient name (particle line)</span>
            <input
              type="text"
              className="dev-caption-input"
              placeholder="Optional name under Happy Birthday…"
              value={tuning.recipientName}
              onChange={(e) => onUpdateTuning({ recipientName: e.target.value })}
            />
          </label>

          <label className="dev-slider-row">
            <span>Final birthday message</span>
            <textarea
              className="dev-caption-input"
              rows={3}
              value={tuning.finalBirthdayMessage}
              onChange={(e) => onUpdateTuning({ finalBirthdayMessage: e.target.value })}
            />
          </label>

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
            <span>Atmospheric density</span>
            <span>{tuning.atmosphericDensity.toFixed(2)}×</span>
            <input
              type="range"
              min={0.2}
              max={1.8}
              step={0.05}
              value={tuning.atmosphericDensity}
              onChange={(e) => onUpdateTuning({ atmosphericDensity: Number(e.target.value) })}
            />
          </label>

          <div className="dev-row">
            {PALETTE_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`dev-chip ${tuning.paletteMode === m.id ? 'dev-chip--active' : ''}`}
                onClick={() => onUpdateTuning({ paletteMode: m.id })}
              >
                {m.label}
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
                <span>Halo</span>
                <input
                  type="color"
                  value={tuning.customAccentHex}
                  onChange={(e) => onUpdateTuning({ customAccentHex: e.target.value })}
                />
              </label>
            </div>
          )}
        </section>

        {/* 6. Gate 3A Rose Inspection Controls */}
        {snapshot.inspectionMode === 'flower' && (
          <section className="dev-section">
            <h3 className="dev-section__title">Gate 3A Rose Inspection</h3>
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
          </section>
        )}
      </div>
    </aside>
  );
}
