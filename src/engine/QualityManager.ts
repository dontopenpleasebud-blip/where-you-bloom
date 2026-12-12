import {
  QUALITY_PRESETS,
  type QualityMode,
  type QualityPresetConfig,
  type QualityPresetId,
  type QualitySnapshot,
  type SubsystemBudgets,
} from './types.ts';

export interface QualityManagerOptions {
  initialPreset?: QualityPresetId;
  mode?: QualityMode;
  windowSize?: number;
  minSamplesBeforeSwitch?: number;
  cooldownMs?: number;
  upgradeMedianMs?: number;
  upgradeP95Ms?: number;
  downgradeMedianMs?: number;
  downgradeP95Ms?: number;
}

const PRESET_ORDER: QualityPresetId[] = ['conservative', 'balanced', 'refined'];

/**
 * Hysteretic, per-subsystem quality & bounded-pixel resolution controller.
 * - Enforces a bounded backing canvas pixel cap alongside native DPR caps so 3x–4x
 *   phones stay crisp (~1.5x–1.75x DPR) without blowing out fill-rate.
 * - Ignores isolated single-frame CPU setup/decode outliers when computing GPU steady-state drops.
 * - Defers automatic preset shifts during visually sensitive transitions.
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
  private readonly upgradeMedianMs: number;
  private readonly upgradeP95Ms: number;
  private readonly downgradeMedianMs: number;
  private readonly downgradeP95Ms: number;

  private viewportWidth = 1280;
  private viewportHeight = 720;
  private rawDpr = 1;
  private resolutionScaleOverride: number | null = null;
  private particleCountOverride: number | null = null;
  private opticalEffectsOverride: boolean | null = null;
  private sensitiveTransitionHold = false;
  private suppressSpikeCounter = 0;
  private consecutiveSlowSpikes = 0;

  private cachedMedianMs = 16.67;
  private cachedP95Ms = 16.67;
  private cachedMaxMs = 16.67;
  private allowAutoUpgrade = true;
  private readonly reasons: string[] = [];

  constructor(options: QualityManagerOptions = {}) {
    this.mode = options.mode ?? 'auto';
    this.activePreset =
      options.mode && options.mode !== 'auto'
        ? options.mode
        : (options.initialPreset ?? 'balanced');
    const windowSize = Math.max(16, options.windowSize ?? 90);
    this.samples = new Float64Array(windowSize);
    this.scratch = new Float64Array(windowSize);

    this.minSamplesBeforeSwitch = Math.max(8, options.minSamplesBeforeSwitch ?? 45);
    this.cooldownMs = options.cooldownMs ?? 4500;
    this.upgradeMedianMs = options.upgradeMedianMs ?? 17.5;
    this.upgradeP95Ms = options.upgradeP95Ms ?? 21.0;
    this.downgradeMedianMs = options.downgradeMedianMs ?? 23.0;
    this.downgradeP95Ms = options.downgradeP95Ms ?? 30.0;

    this.pushReason(`Init ${this.activePreset} (${this.mode})`);
  }

  private pushReason(msg: string): void {
    const entry = msg.trim();
    if (!entry) return;
    if (this.reasons[this.reasons.length - 1] === entry) return;
    if (this.reasons.length >= 6) {
      this.reasons.shift();
    }
    this.reasons.push(entry);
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

  public getSubsystemBudgets(): SubsystemBudgets {
    const cfg = QUALITY_PRESETS[this.activePreset];
    return {
      maxDprMobile: cfg.maxDprMobile,
      maxDprDesktop: cfg.maxDprDesktop,
      maxCanvasPixels: cfg.maxCanvasPixels,
      photoParticleCount: this.particleCountOverride ?? cfg.particleCount,
      petalCount: cfg.petalCount,
      petalSegW: cfg.petalSegW,
      petalSegL: cfg.petalSegL,
      ambientParticleCount: cfg.ambientParticleCount,
      sculptureSegments: cfg.sculptureSegments,
      opticalEffectsEnabled: this.opticalEffectsOverride ?? cfg.opticalEffectsEnabled,
      orbitPerMemoryCap: cfg.orbitPerMemoryCap,
    };
  }

  public setOverrides(patch: {
    resolutionScale?: number | null;
    particleCount?: number | null;
    opticalEffectsEnabled?: boolean | null;
  }): void {
    if (patch.resolutionScale !== undefined) {
      this.resolutionScaleOverride =
        patch.resolutionScale === null ? null : Math.max(0.5, Math.min(3, patch.resolutionScale));
      this.pushReason(
        this.resolutionScaleOverride === null
          ? 'DPR override cleared (Auto)'
          : `Manual DPR scale ${this.resolutionScaleOverride.toFixed(2)}×`,
      );
    }
    if (patch.particleCount !== undefined) {
      this.particleCountOverride =
        patch.particleCount === null ? null : Math.max(4000, Math.min(64000, patch.particleCount));
      this.pushReason(
        this.particleCountOverride === null
          ? 'Particle budget Auto'
          : `Manual particles ${(this.particleCountOverride / 1000).toFixed(0)}k`,
      );
    }
    if (patch.opticalEffectsEnabled !== undefined) {
      this.opticalEffectsOverride = patch.opticalEffectsEnabled;
    }
  }

  /**
   * Call on synchronous CPU work frames (e.g. initial formation generation / photo decode)
   * so isolated main-thread spikes do not falsely lock mobile into low GPU quality.
   */
  public markCpuSetupFrame(reason = 'CPU formation upload spike ignored'): void {
    this.suppressSpikeCounter = Math.max(this.suppressSpikeCounter, 2);
    this.pushReason(reason);
  }

  public setSensitiveTransitionHold(hold: boolean): void {
    this.sensitiveTransitionHold = hold;
  }

  public setMode(mode: QualityMode, nowMs = 0): void {
    this.mode = mode;
    if (mode !== 'auto') {
      this.activePreset = mode;
      this.resetWindow(nowMs);
      this.pushReason(`Manual lock -> ${mode}`);
    } else {
      this.allowAutoUpgrade = true;
      this.resetWindow(nowMs);
      this.pushReason('Mode -> auto');
    }
  }

  public setAutoUpgradeEnabled(enabled: boolean): void {
    this.allowAutoUpgrade = enabled;
  }

  public setViewport(width: number, height: number, rawDpr: number): void {
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);
    this.rawDpr = Math.max(1, Number.isFinite(rawDpr) ? rawDpr : 1);
  }

  public isMobileViewport(): boolean {
    return Math.min(this.viewportWidth, this.viewportHeight) <= 768;
  }

  /**
   * Computes effective canvas DPR subject to BOTH preset DPR cap AND bounded
   * total backing pixel budget (`maxCanvasPixels`) to prevent retina fill overload.
   */
  public getEffectiveDpr(): number {
    if (this.resolutionScaleOverride !== null) {
      return Math.min(this.rawDpr > 2 ? 3 : 2.5, this.resolutionScaleOverride);
    }
    const preset = this.getPresetConfig();
    const dprCap = this.isMobileViewport() ? preset.maxDprMobile : preset.maxDprDesktop;
    const boundedByCap = Math.min(this.rawDpr, dprCap);
    const cssPixels = Math.max(1, this.viewportWidth * this.viewportHeight);
    const pixelBudgetDpr = Math.sqrt(preset.maxCanvasPixels / cssPixels);
    return Math.max(1, Math.min(boundedByCap, Number(pixelBudgetDpr.toFixed(3))));
  }

  /**
   * Records a clamped frame duration (ms) and checks whether auto quality should step.
   * Returns true if the active preset changed.
   */
  public recordFrameTime(frameMs: number, nowMs: number): boolean {
    const safeMs = Math.max(1, Math.min(120, frameMs));

    // Ignore explicitly flagged CPU decode/setup frames or isolated single-frame hitches > 52ms
    if (this.suppressSpikeCounter > 0) {
      this.suppressSpikeCounter -= 1;
      if (safeMs > 40) {
        return false;
      }
    }
    if (safeMs > 52) {
      this.consecutiveSlowSpikes += 1;
      if (this.consecutiveSlowSpikes < 3) {
        // Defer adding isolated single-frame outlier until slow trend repeats
        return false;
      }
    } else {
      this.consecutiveSlowSpikes = 0;
    }

    this.samples[this.sampleCursor] = safeMs;
    this.sampleCursor = (this.sampleCursor + 1) % this.samples.length;
    this.sampleCount = Math.min(this.samples.length, this.sampleCount + 1);
    this.samplesSinceSwitch += 1;

    this.recomputeStats();

    if (this.mode !== 'auto') return false;
    if (this.sensitiveTransitionHold) return false;
    if (this.samplesSinceSwitch < this.minSamplesBeforeSwitch) return false;
    if (nowMs - this.lastSwitchTimestampMs < this.cooldownMs) return false;

    const currentIdx = PRESET_ORDER.indexOf(this.activePreset);

    // Step down if sustained median OR p95 violates frame budget
    if (
      currentIdx > 0 &&
      (this.cachedMedianMs > this.downgradeMedianMs ||
        this.cachedP95Ms > this.downgradeP95Ms)
    ) {
      const next = PRESET_ORDER[currentIdx - 1];
      this.pushReason(
        `Down ${this.activePreset}->${next} (med ${this.cachedMedianMs.toFixed(1)} / p95 ${this.cachedP95Ms.toFixed(1)} ms)`,
      );
      this.activePreset = next;
      this.resetWindow(nowMs);
      return true;
    }

    // Step up only when sustained full window sits comfortably inside budget
    if (
      this.allowAutoUpgrade &&
      currentIdx < PRESET_ORDER.length - 1 &&
      this.samplesSinceSwitch >= this.samples.length &&
      this.cachedMedianMs < this.upgradeMedianMs &&
      this.cachedP95Ms < this.upgradeP95Ms
    ) {
      const next = PRESET_ORDER[currentIdx + 1];
      this.pushReason(
        `Up ${this.activePreset}->${next} (med ${this.cachedMedianMs.toFixed(1)} / p95 ${this.cachedP95Ms.toFixed(1)} ms)`,
      );
      this.activePreset = next;
      this.resetWindow(nowMs);
      return true;
    }

    return false;
  }

  public getSnapshot(): QualitySnapshot {
    const budgets = this.getSubsystemBudgets();
    const approxFps =
      this.sampleCount > 0 && this.cachedMedianMs > 0
        ? Math.round(1000 / this.cachedMedianMs)
        : 0;

    return {
      mode: this.mode,
      activePreset: this.activePreset,
      dpr: this.getEffectiveDpr(),
      rawDpr: this.rawDpr,
      particleCount: budgets.photoParticleCount,
      ambientParticleCount: budgets.ambientParticleCount,
      medianFrameTimeMs: this.sampleCount > 0 ? this.cachedMedianMs : 0,
      p95FrameTimeMs: this.sampleCount > 0 ? this.cachedP95Ms : 0,
      maxFrameTimeMs: this.sampleCount > 0 ? this.cachedMaxMs : 0,
      approxFps,
      sampleCount: this.sampleCount,
      subsystemBudgets: budgets,
      qualityReasons: [...this.reasons],
    };
  }

  private resetWindow(nowMs: number): void {
    this.sampleCursor = 0;
    this.sampleCount = 0;
    this.samplesSinceSwitch = 0;
    this.consecutiveSlowSpikes = 0;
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
