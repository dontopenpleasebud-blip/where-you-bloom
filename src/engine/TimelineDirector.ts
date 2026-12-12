import {
  GATE2_CHAPTERS,
  type ChapterDefinition,
  type TimelineState,
} from './types.ts';

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export interface TimelineDirectorOptions {
  chapters?: readonly ChapterDefinition[];
  dampingRate?: number;
  settleEpsilon?: number;
  reducedMotion?: boolean;
}

/**
 * Maps native page scroll progress into a single normalized timeline [0, 1]
 * with delta-time-aware exponential damping for visual progression.
 */
export class TimelineDirector {
  private readonly chapters: readonly ChapterDefinition[];
  private readonly dampingRate: number;
  private readonly settleEpsilon: number;

  private rawProgress = 0;
  private visualProgress = 0;
  private velocity = 0;
  private scrollDirection: -1 | 0 | 1 = 0;
  private reducedMotion: boolean;
  private activeChapterIndex = 0;
  private chapterProgress = 0;

  constructor(options: TimelineDirectorOptions = {}) {
    this.chapters = options.chapters ?? GATE2_CHAPTERS;
    this.dampingRate = options.dampingRate ?? 10.5;
    this.settleEpsilon = options.settleEpsilon ?? 0.00008;
    this.reducedMotion = options.reducedMotion ?? false;
    this.recomputeChapter(0);
  }

  public getChapters(): readonly ChapterDefinition[] {
    return this.chapters;
  }

  public setReducedMotion(enabled: boolean): void {
    this.reducedMotion = enabled;
    if (enabled) {
      this.visualProgress = this.rawProgress;
      this.velocity = 0;
      this.recomputeChapter(this.visualProgress);
    }
  }

  public isReducedMotion(): boolean {
    return this.reducedMotion;
  }

  /**
   * Updates raw target progress from native scroll coordinates.
   */
  public setScrollMetrics(scrollTop: number, maxScroll: number): void {
    const nextRaw = maxScroll > 0 ? clamp01(scrollTop / maxScroll) : 0;
    const delta = nextRaw - this.rawProgress;
    if (Math.abs(delta) > 1e-6) {
      this.scrollDirection = delta > 0 ? 1 : -1;
    }
    this.rawProgress = nextRaw;
    if (this.reducedMotion) {
      this.visualProgress = nextRaw;
      this.velocity = 0;
      this.recomputeChapter(this.visualProgress);
    }
  }

  /**
   * Synchronizes both raw and visual progress immediately (used on initial mount or hard reset).
   */
  public setProgressImmediate(progress: number): void {
    const clamped = clamp01(progress);
    this.rawProgress = clamped;
    this.visualProgress = clamped;
    this.velocity = 0;
    this.scrollDirection = 0;
    this.recomputeChapter(clamped);
  }

  /**
   * Advances damped visual progress using clamped frame delta time in seconds.
   */
  public update(dtSeconds: number): TimelineState {
    const safeDt = Math.max(0, Math.min(dtSeconds, 0.1));

    if (this.reducedMotion) {
      this.visualProgress = this.rawProgress;
      this.velocity = 0;
      this.scrollDirection = 0;
      this.recomputeChapter(this.visualProgress);
      return this.getState();
    }

    const diff = this.rawProgress - this.visualProgress;
    if (Math.abs(diff) <= this.settleEpsilon) {
      this.visualProgress = this.rawProgress;
      this.velocity = 0;
      this.scrollDirection = 0;
    } else if (safeDt > 0) {
      const alpha = 1 - Math.exp(-this.dampingRate * safeDt);
      const prev = this.visualProgress;
      this.visualProgress = clamp01(prev + diff * alpha);
      this.velocity = (this.visualProgress - prev) / safeDt;
      this.scrollDirection = diff > 0 ? 1 : -1;
    }

    this.recomputeChapter(this.visualProgress);
    return this.getState();
  }

  public getRawProgress(): number {
    return this.rawProgress;
  }

  public getVisualProgress(): number {
    return this.visualProgress;
  }

  public getChapterCenterProgress(chapterId: string): number {
    const found = this.chapters.find((chapter) => chapter.id === chapterId);
    if (!found) return 0;
    if (typeof found.restingProgress === 'number') {
      return clamp01(found.restingProgress);
    }
    if (found.index === 0) return 0;
    if (found.index === this.chapters.length - 1) return Math.min(1, found.start + 0.04);
    return (found.start + found.end) * 0.5;
  }

  public getChapterStartProgress(chapterId: string): number {
    const found = this.chapters.find((chapter) => chapter.id === chapterId);
    return found ? found.start : 0;
  }

  public getState(): TimelineState {
    const active = this.chapters[this.activeChapterIndex] ?? this.chapters[0];
    return {
      rawProgress: this.rawProgress,
      visualProgress: this.visualProgress,
      velocity: this.velocity,
      isSettled: Math.abs(this.rawProgress - this.visualProgress) <= this.settleEpsilon,
      scrollDirection: this.scrollDirection,
      activeChapterId: active?.id ?? 'arrival',
      activeChapterIndex: active?.index ?? 0,
      chapterProgress: this.chapterProgress,
      reducedMotion: this.reducedMotion,
    };
  }

  private recomputeChapter(progress: number): void {
    const count = this.chapters.length;
    if (count === 0) {
      this.activeChapterIndex = 0;
      this.chapterProgress = 0;
      return;
    }

    for (let i = 0; i < count; i++) {
      const ch = this.chapters[i];
      const isLast = i === count - 1;
      if (progress < ch.end || isLast) {
        this.activeChapterIndex = i;
        const span = Math.max(1e-6, ch.end - ch.start);
        this.chapterProgress = clamp01((progress - ch.start) / span);
        return;
      }
    }
  }
}
