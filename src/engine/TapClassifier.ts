import {
  DEFAULT_GESTURE_CONFIG,
  type GestureConfig,
  type GestureDecision,
  type GestureRejectionReason,
  type InteractionStateSnapshot,
  type TapEvent,
} from './types.ts';

export interface PointerDownInput {
  pointerId: number;
  isPrimary: boolean;
  clientX: number;
  clientY: number;
  timestampMs: number;
  isUiControl: boolean;
  withinEligibleRegion: boolean;
}

export interface PointerMoveInput {
  pointerId: number;
  clientX: number;
  clientY: number;
  timestampMs: number;
}

export interface PointerUpInput {
  pointerId: number;
  clientX: number;
  clientY: number;
  timestampMs: number;
  viewportWidth: number;
  viewportHeight: number;
  isUiControl: boolean;
  withinEligibleRegion: boolean;
}

interface ActivePointer {
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
}

interface TapCandidate {
  pointerId: number;
  startX: number;
  startY: number;
  startTimeMs: number;
}

/**
 * Pure, DOM-free tap-vs-scroll gesture classifier.
 * Never triggers disturbance on pointerdown; confirms only on eligible pointerup.
 */
export class TapClassifier {
  private readonly config: GestureConfig;
  private readonly activePointers = new Map<number, ActivePointer>();
  private candidate: TapCandidate | null = null;
  private lastScrollTimestampMs = -Infinity;
  private tapSequence = 0;
  private confirmedTapCount = 0;
  private rejectedGestureCount = 0;
  private lastDecision: GestureDecision | null = null;

  private disturbanceStrength = 0;
  private disturbanceOriginX = 0;
  private disturbanceOriginY = 0;

  constructor(config: Partial<GestureConfig> = {}) {
    this.config = { ...DEFAULT_GESTURE_CONFIG, ...config };
  }

  public setRecoveryDuration(seconds: number): void {
    const safeSec = Math.max(0.35, Math.min(5.0, seconds));
    // Calibrated so disturbance reaches ~0.04 at the chosen recovery duration.
    this.config.disturbanceDecayRate = 3.2 / safeSec;
  }

  public getConfig(): GestureConfig {
    return this.config;
  }

  public onPointerDown(input: PointerDownInput): GestureDecision | null {
    if (!input.isPrimary) {
      return this.recordRejection('non_primary_pointer', input.timestampMs);
    }

    if (input.isUiControl) {
      this.candidate = null;
      return this.recordRejection('ui_control', input.timestampMs);
    }

    if (!input.withinEligibleRegion) {
      this.candidate = null;
      return this.recordRejection('outside_region', input.timestampMs);
    }

    if (!this.isScrollQuiet(input.timestampMs)) {
      this.candidate = null;
      return this.recordRejection('momentum_scroll', input.timestampMs);
    }

    this.activePointers.set(input.pointerId, {
      startX: input.clientX,
      startY: input.clientY,
      currentX: input.clientX,
      currentY: input.clientY,
    });

    if (this.activePointers.size > 1) {
      this.candidate = null;
      return this.recordRejection('multi_touch', input.timestampMs);
    }

    this.candidate = {
      pointerId: input.pointerId,
      startX: input.clientX,
      startY: input.clientY,
      startTimeMs: input.timestampMs,
    };

    return null;
  }

  public onPointerMove(input: PointerMoveInput): GestureDecision | null {
    const pointer = this.activePointers.get(input.pointerId);
    if (pointer) {
      pointer.currentX = input.clientX;
      pointer.currentY = input.clientY;
    }

    if (!this.candidate || this.candidate.pointerId !== input.pointerId) {
      return null;
    }

    const movement = Math.hypot(
      input.clientX - this.candidate.startX,
      input.clientY - this.candidate.startY,
    );

    if (movement > this.config.maxMovementPx) {
      this.candidate = null;
      return this.recordRejection('moved_too_far', input.timestampMs);
    }

    return null;
  }

  public onScroll(timestampMs: number): GestureDecision | null {
    this.lastScrollTimestampMs = timestampMs;
    if (this.candidate) {
      this.candidate = null;
      return this.recordRejection('scroll_active', timestampMs);
    }
    return null;
  }

  public onPointerCancel(pointerId: number, timestampMs: number): GestureDecision | null {
    this.activePointers.delete(pointerId);
    if (this.candidate && this.candidate.pointerId === pointerId) {
      this.candidate = null;
      return this.recordRejection('pointer_cancel', timestampMs);
    }
    return null;
  }

  public onPointerLeave(pointerId: number, timestampMs: number): GestureDecision | null {
    this.activePointers.delete(pointerId);
    if (this.candidate && this.candidate.pointerId === pointerId) {
      this.candidate = null;
      return this.recordRejection('pointer_left', timestampMs);
    }
    return null;
  }

  public onPointerUp(input: PointerUpInput): GestureDecision | null {
    this.activePointers.delete(input.pointerId);

    const activeCandidate = this.candidate;
    if (!activeCandidate || activeCandidate.pointerId !== input.pointerId) {
      return null;
    }
    this.candidate = null;

    if (this.activePointers.size > 0) {
      return this.recordRejection('multi_touch', input.timestampMs);
    }

    if (input.isUiControl) {
      return this.recordRejection('ui_control', input.timestampMs);
    }

    if (!input.withinEligibleRegion) {
      return this.recordRejection('outside_region', input.timestampMs);
    }

    if (!this.isScrollQuiet(input.timestampMs)) {
      return this.recordRejection('momentum_scroll', input.timestampMs);
    }

    const durationMs = Math.max(0, input.timestampMs - activeCandidate.startTimeMs);
    if (durationMs > this.config.maxDurationMs) {
      return this.recordRejection('long_press', input.timestampMs);
    }

    const movementPx = Math.hypot(
      input.clientX - activeCandidate.startX,
      input.clientY - activeCandidate.startY,
    );
    if (movementPx > this.config.maxMovementPx) {
      return this.recordRejection('moved_too_far', input.timestampMs);
    }

    const safeWidth = Math.max(1, input.viewportWidth);
    const safeHeight = Math.max(1, input.viewportHeight);
    const ndcX = (input.clientX / safeWidth) * 2 - 1;
    const ndcY = -((input.clientY / safeHeight) * 2 - 1);

    return this.confirmTap({
      source: 'pointer',
      timestampMs: input.timestampMs,
      ndcX,
      ndcY,
      clientX: input.clientX,
      clientY: input.clientY,
      durationMs,
      movementPx,
    });
  }

  public triggerKeyboardTap(
    timestampMs: number,
    ndcX = 0,
    ndcY = 0,
    viewportWidth = 1,
    viewportHeight = 1,
  ): GestureDecision {
    const clientX = (ndcX + 1) * 0.5 * viewportWidth;
    const clientY = (1 - ndcY) * 0.5 * viewportHeight;

    return this.confirmTap({
      source: 'keyboard',
      timestampMs,
      ndcX,
      ndcY,
      clientX,
      clientY,
      durationMs: 0,
      movementPx: 0,
    });
  }

  public updateDisturbance(dtSeconds: number, nowMs: number): void {
    if (this.disturbanceStrength <= 0) return;

    const safeDt = Math.max(0, Math.min(dtSeconds, 0.1));
    const rate = this.isScrollQuiet(nowMs)
      ? this.config.disturbanceDecayRate
      : this.config.scrollDisturbanceSuppressRate;

    this.disturbanceStrength *= Math.exp(-rate * safeDt);
    if (this.disturbanceStrength < 0.002) {
      this.disturbanceStrength = 0;
    }
  }

  public isScrollQuiet(nowMs: number): boolean {
    return nowMs - this.lastScrollTimestampMs >= this.config.scrollQuietPeriodMs;
  }

  public reset(): void {
    this.activePointers.clear();
    this.candidate = null;
    this.disturbanceStrength = 0;
  }

  public getSnapshot(nowMs: number): InteractionStateSnapshot {
    return {
      confirmedTapCount: this.confirmedTapCount,
      rejectedGestureCount: this.rejectedGestureCount,
      lastDecision: this.lastDecision,
      disturbanceStrength: this.disturbanceStrength,
      disturbanceOriginX: this.disturbanceOriginX,
      disturbanceOriginY: this.disturbanceOriginY,
      isScrollQuiet: this.isScrollQuiet(nowMs),
      activePointerCount: this.activePointers.size,
    };
  }

  private confirmTap(payload: Omit<TapEvent, 'sequence'>): GestureDecision {
    this.tapSequence += 1;
    this.confirmedTapCount += 1;
    this.disturbanceStrength = 1;
    this.disturbanceOriginX = payload.ndcX;
    this.disturbanceOriginY = payload.ndcY;

    const decision: GestureDecision = {
      kind: 'confirmed',
      timestampMs: payload.timestampMs,
      tap: {
        sequence: this.tapSequence,
        ...payload,
      },
    };
    this.lastDecision = decision;
    return decision;
  }

  private recordRejection(
    reason: GestureRejectionReason,
    timestampMs: number,
  ): GestureDecision {
    this.rejectedGestureCount += 1;
    const decision: GestureDecision = {
      kind: 'rejected',
      timestampMs,
      reason,
    };
    this.lastDecision = decision;
    return decision;
  }
}
