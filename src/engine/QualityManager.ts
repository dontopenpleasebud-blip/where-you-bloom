import {
  QUALITY_PRESETS,
  type QualityMode,
  type QualityPresetConfig,
  type QualityPresetId,
  type QualitySnapshot,
} from './types.ts';

const PRESET_ORDER: readonly QualityPresetId[] = [
  'conservative',
  'balanced',
  'refined',
];

export interface QualityManagerOptions {
  initialPreset?: QualityPresetId;
  mode?: QualityMode;
  windowSize?: number;
  minSamplesBeforeSwitch?: number;
  cooldownMs?: number;
  allowAutoUpgrade?: boolean;
  downgradeMedianMs?: number;
  downgradeP95Ms?: number;
  upgradeMedianMs?: number;
  upgradeP95Ms?: number;
}

/**
 * Tracks rolling frame-time measurements and adjusts graphics presets
 * conservatively using hysteresis and cooldowns to avoid oscillation.
 */
export class QualityManager {
  private mode: QualityMode;
  private activePreset: QualityPresetId;
  private readonly samples: Float64Array;
  private readonly scratch: Float64Array;
  private sampleCursor = 0;
  private sampleCount = 0;
  private samplesSinceSwitch = 0;
  private lastSwitchTimestampMs = -Infinity;

  private readonly minSamplesBeforeSwitch: number;
  private readonly cooldownMs: number;
  private readonly allowAutoUpgrade: boolean;
  private readonly downgradeMedianMs: number;
  private readonly downgradeP95Ms: number;
  private readonly upgradeMedianMs: number;
  private readonly upgradeP95Ms: number;

  private rawDpr = 1;
  private viewportWidth = 1440;
  private viewportHeight = 900;

  private cachedMedianMs = 16.67;
  private cachedP95Ms = 16.67;
  private cachedMaxMs = 16.67;

  constructor(options: QualityManagerOptions = {}) {
    this.activePreset = options.initialPreset ?? 'conservative';
    this.mode = options.mode ?? 'auto';
    const windowSize = Math.max(16, options.windowSize ?? 90);
    this.samples = new Float64Array(windowSize);
    this.scratch = new Float64Array(windowSize);
    this.minSamplesBeforeSwitch = options.minSamplesBeforeSwitch ?? 45;
    this.cooldownMs = options.cooldownMs ?? 4000;
    this.allowAutoUpgrade = options.allowAutoUpgrade ?? true;
    this.downgradeMedianMs = options.downgradeMedianMs ?? 21.5;
    this.downgradeP95Ms = options.downgradeP95Ms ?? 28.0;
    this.upgradeMedianMs = options.upgradeMedianMs ?? 17.5;
    this.upgradeP95Ms = options.upgradeP95Ms ?? 20.0;
  }

  public setViewport(width: number, height: number, rawDpr: number): void {
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);
    this.rawDpr = Number.isFinite(rawDpr) && rawDpr > 0 ? rawDpr : 1;
  }

  public setMode(mode: QualityMode, nowMs = 0): boolean {
    const prevPreset = this.activePreset;
    this.mode = mode;
    if (mode !== 'auto') {
      this.activePreset = mode;
      this.resetWindow(nowMs);
    }
    return prevPreset !== this.activePreset;
  }

  public getMode(): QualityMode {
    return this.mode;
  }

  public getActivePreset(): QualityPresetId {
    return this.activePreset;
  }

  public getPresetConfig(): QualityPresetConfig {
    return QUALITY_PRESETS[this.activePreset];
  }

  public isMobileViewport(): boolean {
    return Math.min(this.viewportWidth, this.viewportHeight) <= 768;
  }

  public getEffectiveDpr(): number {
    const config = QUALITY_PRESETS[this.activePreset];
    const cap = this.isMobileViewport() ? config.maxDprMobile : config.maxDprDesktop;
    return Math.min(Math.max(1, this.rawDpr), cap);
  }

  /**
   * Records one frame duration in milliseconds and returns true if the active preset changed.
   */
  public recordFrameTime(frameTimeMs: number, nowMs: number): boolean {
    if (!Number.isFinite(frameTimeMs) || frameTimeMs <= 0) {
      return false;
    }

    // Ignore extreme outliers from background tab pauses so they do not skew presets.
    const clampedMs = Math.min(frameTimeMs, 100);

    this.samples[this.sampleCursor] = clampedMs;
    this.sampleCursor = (this.sampleCursor + 1) % this.samples.length;
    if (this.sampleCount < this.samples.length) {
      this.sampleCount += 1;
    }
    this.samplesSinceSwitch += 1;

    this.recomputeStats();

    if (this.mode !== 'auto') {
      return false;
    }

    if (this.samplesSinceSwitch < this.minSamplesBeforeSwitch) {
      return false;
    }

    if (nowMs - this.lastSwitchTimestampMs < this.cooldownMs) {
      return false;
    }

    const currentIdx = PRESET_ORDER.indexOf(this.activePreset);

    if (
      currentIdx > 0 &&
      (this.cachedMedianMs > this.downgradeMedianMs ||
        this.cachedP95Ms > this.downgradeP95Ms)
    ) {
      this.activePreset = PRESET_ORDER[currentIdx - 1];
      this.resetWindow(nowMs);
      return true;
    }

    if (
      this.allowAutoUpgrade &&
      currentIdx < PRESET_ORDER.length - 1 &&
      this.samplesSinceSwitch >= this.samples.length &&
      this.cachedMedianMs < this.upgradeMedianMs &&
      this.cachedP95Ms < this.upgradeP95Ms
    ) {
      this.activePreset = PRESET_ORDER[currentIdx + 1];
      this.resetWindow(nowMs);
      return true;
    }

    return false;
  }

  public getSnapshot(): QualitySnapshot {
    const config = QUALITY_PRESETS[this.activePreset];
    const approxFps =
      this.sampleCount > 0 && this.cachedMedianMs > 0
        ? Math.round(1000 / this.cachedMedianMs)
        : 0;

    return {
      mode: this.mode,
      activePreset: this.activePreset,
      dpr: this.getEffectiveDpr(),
      rawDpr: this.rawDpr,
      particleCount: config.particleCount,
      ambientParticleCount: config.ambientParticleCount,
      medianFrameTimeMs: this.sampleCount > 0 ? this.cachedMedianMs : 0,
      p95FrameTimeMs: this.sampleCount > 0 ? this.cachedP95Ms : 0,
      maxFrameTimeMs: this.sampleCount > 0 ? this.cachedMaxMs : 0,
      approxFps,
      sampleCount: this.sampleCount,
    };
  }

  private resetWindow(nowMs: number): void {
    this.sampleCursor = 0;
    this.sampleCount = 0;
    this.samplesSinceSwitch = 0;
    this.lastSwitchTimestampMs = nowMs;
  }

  private recomputeStats(): void {
    const n = this.sampleCount;
    if (n === 0) return;

    for (let i = 0; i < n; i++) {
      this.scratch[i] = this.samples[i];
    }

    const slice = this.scratch.subarray(0, n);
    slice.sort();

    const mid = Math.floor(n / 2);
    this.cachedMedianMs =
      n % 2 === 1 ? slice[mid] : (slice[mid - 1] + slice[mid]) * 0.5;

    const p95Index = Math.min(n - 1, Math.floor((n - 1) * 0.95));
    this.cachedP95Ms = slice[p95Index];
    this.cachedMaxMs = slice[n - 1];
  }
}
