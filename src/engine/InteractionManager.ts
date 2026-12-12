import { TapClassifier } from './TapClassifier.ts';
import type {
  GestureConfig,
  GestureDecision,
  InteractionStateSnapshot,
} from './types.ts';

export { TapClassifier } from './TapClassifier.ts';
export type {
  PointerDownInput,
  PointerMoveInput,
  PointerUpInput,
} from './TapClassifier.ts';

const UI_CONTROL_SELECTOR =
  'button, a, input, select, textarea, label, summary, [role="button"], [role="link"], [role="slider"], [data-ui-interactive="true"]';

export function isUiControlTarget(target: EventTarget | null): boolean {
  if (!target || typeof Element === 'undefined') return false;
  if (!(target instanceof Element)) return false;
  return target.closest(UI_CONTROL_SELECTOR) !== null;
}

export interface InteractionManagerOptions {
  targetElement: HTMLElement;
  config?: Partial<GestureConfig>;
  onDecision?: (decision: GestureDecision) => void;
}

/**
 * Attaches passive native DOM listeners to feed TapClassifier and subtle desktop hover parallax
 * without ever calling preventDefault on native scroll or pinch-zoom gestures.
 */
export class InteractionManager {
  private readonly classifier: TapClassifier;
  private readonly targetElement: HTMLElement;
  private readonly onDecision?: (decision: GestureDecision) => void;

  private hoverTargetX = 0;
  private hoverTargetY = 0;
  private hoverX = 0;
  private hoverY = 0;
  private disposed = false;

  private readonly handlePointerDown = (event: PointerEvent): void => {
    const rect = this.targetElement.getBoundingClientRect();
    const decision = this.classifier.onPointerDown({
      pointerId: event.pointerId,
      isPrimary: event.isPrimary,
      clientX: event.clientX - rect.left,
      clientY: event.clientY - rect.top,
      timestampMs: event.timeStamp,
      isUiControl: isUiControlTarget(event.target),
      withinEligibleRegion: this.isWithinRect(event.clientX, event.clientY, rect),
    });
    if (decision) this.onDecision?.(decision);
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    const rect = this.targetElement.getBoundingClientRect();
    const localX = event.clientX - rect.left;
    const localY = event.clientY - rect.top;

    if (event.pointerType === 'mouse' && rect.width > 0 && rect.height > 0) {
      const nx = (localX / rect.width) * 2 - 1;
      const ny = -((localY / rect.height) * 2 - 1);
      this.hoverTargetX = Math.max(-1, Math.min(1, nx));
      this.hoverTargetY = Math.max(-1, Math.min(1, ny));
    }

    const decision = this.classifier.onPointerMove({
      pointerId: event.pointerId,
      clientX: localX,
      clientY: localY,
      timestampMs: event.timeStamp,
    });
    if (decision) this.onDecision?.(decision);
  };

  private readonly handlePointerUp = (event: PointerEvent): void => {
    const rect = this.targetElement.getBoundingClientRect();
    const decision = this.classifier.onPointerUp({
      pointerId: event.pointerId,
      clientX: event.clientX - rect.left,
      clientY: event.clientY - rect.top,
      timestampMs: event.timeStamp,
      viewportWidth: rect.width || window.innerWidth,
      viewportHeight: rect.height || window.innerHeight,
      isUiControl: isUiControlTarget(event.target),
      withinEligibleRegion: this.isWithinRect(event.clientX, event.clientY, rect),
    });
    if (decision) this.onDecision?.(decision);
  };

  private readonly handlePointerCancel = (event: PointerEvent): void => {
    const decision = this.classifier.onPointerCancel(event.pointerId, event.timeStamp);
    if (decision) this.onDecision?.(decision);
  };

  private readonly handlePointerLeave = (event: PointerEvent): void => {
    if (event.pointerType === 'mouse') {
      this.hoverTargetX = 0;
      this.hoverTargetY = 0;
    }
    const decision = this.classifier.onPointerLeave(event.pointerId, event.timeStamp);
    if (decision) this.onDecision?.(decision);
  };

  private readonly handleScroll = (event: Event): void => {
    const timestamp = event.timeStamp > 0 ? event.timeStamp : performance.now();
    const decision = this.classifier.onScroll(timestamp);
    if (decision) this.onDecision?.(decision);
  };

  constructor(options: InteractionManagerOptions) {
    this.targetElement = options.targetElement;
    this.classifier = new TapClassifier(options.config);
    this.onDecision = options.onDecision;

    window.addEventListener('pointerdown', this.handlePointerDown, { passive: true });
    window.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    window.addEventListener('pointerup', this.handlePointerUp, { passive: true });
    window.addEventListener('pointercancel', this.handlePointerCancel, { passive: true });
    window.addEventListener('scroll', this.handleScroll, { passive: true });
    this.targetElement.addEventListener('pointerleave', this.handlePointerLeave, {
      passive: true,
    });
  }

  public setRecoveryDuration(seconds: number): void {
    this.classifier.setRecoveryDuration(seconds);
  }

  public triggerKeyboardTap(ndcX = 0, ndcY = 0): GestureDecision {
    const rect = this.targetElement.getBoundingClientRect();
    const decision = this.classifier.triggerKeyboardTap(
      performance.now(),
      ndcX,
      ndcY,
      rect.width || window.innerWidth,
      rect.height || window.innerHeight,
    );
    this.onDecision?.(decision);
    return decision;
  }

  public update(dtSeconds: number, nowMs: number, reducedMotion: boolean): void {
    this.classifier.updateDisturbance(dtSeconds, nowMs);

    if (reducedMotion) {
      this.hoverX = 0;
      this.hoverY = 0;
      return;
    }

    const safeDt = Math.max(0, Math.min(dtSeconds, 0.1));
    const alpha = 1 - Math.exp(-5.0 * safeDt);
    this.hoverX += (this.hoverTargetX - this.hoverX) * alpha;
    this.hoverY += (this.hoverTargetY - this.hoverY) * alpha;
  }

  public getHoverOffset(): { x: number; y: number } {
    return { x: this.hoverX, y: this.hoverY };
  }

  public getSnapshot(nowMs = performance.now()): InteractionStateSnapshot {
    return this.classifier.getSnapshot(nowMs);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerCancel);
    window.removeEventListener('scroll', this.handleScroll);
    this.targetElement.removeEventListener('pointerleave', this.handlePointerLeave);
    this.classifier.reset();
  }

  private isWithinRect(clientX: number, clientY: number, rect: DOMRect): boolean {
    return (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    );
  }
}
