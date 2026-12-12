import type { CSSProperties } from 'react';
import type { ChapterDefinition } from '../engine/types.ts';

export interface NarrativeOverlayProps {
  chapters: readonly ChapterDefinition[];
  activeChapterIndex: number;
  chapterProgress: number;
  reducedMotion: boolean;
  isAutoPlaying: boolean;
  controlsVisible: boolean;
  isInspectionMode: boolean;
  onToggleReducedMotion: () => void;
  onToggleControls: () => void;
  onToggleAutoPlay: () => void;
  onJumpToChapter: (chapterId: string) => void;
  onReplay: () => void;
  onAccessibleTap: () => void;
}

function clamp01(val: number): number {
  return Math.max(0, Math.min(1, val));
}

function splitEditorialTitle(title: string): { lead: string; italicTail: string } {
  const words = title.trim().split(/\s+/);
  if (words.length <= 1) {
    return { lead: '', italicTail: title };
  }
  const splitCount = words.length >= 4 ? 2 : 1;
  const splitIdx = words.length - splitCount;
  return {
    lead: `${words.slice(0, splitIdx).join(' ')} `,
    italicTail: words.slice(splitIdx).join(' '),
  };
}

/**
 * Editorial scroll-driven storytelling overlay keeping portraits and the
 * living rose unobstructed with generous breathing room and quiet controls.
 */
export function NarrativeOverlay({
  chapters,
  activeChapterIndex,
  chapterProgress,
  reducedMotion,
  isAutoPlaying,
  controlsVisible,
  isInspectionMode,
  onToggleReducedMotion,
  onToggleControls,
  onToggleAutoPlay,
  onJumpToChapter,
  onReplay,
  onAccessibleTap,
}: NarrativeOverlayProps) {
  const currentChapter = chapters[activeChapterIndex] ?? chapters[0];
  const isOpening = activeChapterIndex === 0;
  const isEnd = activeChapterIndex === chapters.length - 1;

  // Smooth scroll-synchronized reveal envelope within each chapter beat
  const enterT = clamp01(chapterProgress / 0.16);
  const exitT = clamp01((1 - chapterProgress) / 0.14);
  const revealFactor = reducedMotion
    ? 1
    : isOpening
      ? Math.max(0.92, exitT)
      : isEnd
        ? Math.max(0.88, enterT)
        : Math.min(enterT, exitT);

  const shiftPx = reducedMotion ? 0 : (1 - enterT) * 14 - (1 - exitT) * 10;
  const captionStyle = {
    '--chapter-reveal': revealFactor.toFixed(3),
    '--chapter-shift': `${shiftPx.toFixed(1)}px`,
  } as CSSProperties;

  const titleParts = splitEditorialTitle(currentChapter.title);

  return (
    <div className="experience-shell">
      <a className="skip-link" href="#experience-end">
        Skip to end controls
      </a>

      <header className="shell-header">
        <div className="shell-header__brand">
          <span className="shell-header__title">
            Where You <em className="editorial-em">Bloom</em>
          </span>
          {isInspectionMode && (
            <span className="shell-header__tag">Botanical Study · Isolated View</span>
          )}
        </div>

        <div className="shell-header__controls" data-ui-interactive="true">
          <button
            type="button"
            className="shell-button"
            onClick={onAccessibleTap}
            aria-label="Send gentle atmospheric tap ripple"
          >
            Pulse
          </button>

          <button
            type="button"
            className={`shell-button ${reducedMotion ? 'shell-button--active' : ''}`}
            onClick={onToggleReducedMotion}
            aria-pressed={reducedMotion}
          >
            {reducedMotion ? 'Motion: Reduced' : 'Motion: Full'}
          </button>

          <button
            type="button"
            className={`shell-button ${controlsVisible ? 'shell-button--active' : ''}`}
            onClick={onToggleControls}
            aria-expanded={controlsVisible}
            aria-controls="gate2-controls-drawer"
          >
            {controlsVisible ? 'Hide controls' : 'Controls'}
          </button>
        </div>
      </header>

      {!isInspectionMode && (
        <nav
          className="chapter-rail"
          aria-label="Timeline chapters"
          data-ui-interactive="true"
        >
          {chapters.map((chapter) => {
            const isActive = chapter.index === activeChapterIndex;
            return (
              <button
                key={chapter.id}
                type="button"
                className={`chapter-rail__item ${isActive ? 'chapter-rail__item--active' : ''}`}
                onClick={() => onJumpToChapter(chapter.id)}
                aria-label={`Jump to ${chapter.title}`}
                aria-current={isActive ? 'step' : undefined}
                title={chapter.title}
              />
            );
          })}
        </nav>
      )}

      <main className="narrative-track" id="main-content">
        {chapters.map((chapter, idx) => (
          <section
            key={chapter.id}
            id={idx === chapters.length - 1 ? 'experience-end' : undefined}
            className="narrative-milestone"
            aria-labelledby={`milestone-heading-${chapter.id}`}
            data-chapter-id={chapter.id}
          >
            <h2 className="sr-only" id={`milestone-heading-${chapter.id}`}>
              {chapter.title}
            </h2>
          </section>
        ))}
      </main>

      {!isInspectionMode && currentChapter && (
        <div className="cinematic-caption" aria-live="polite" style={captionStyle}>
          <div className="cinematic-caption__inner">
            <p className="cinematic-caption__label">{currentChapter.label}</p>
            <h1 className="cinematic-caption__heading">
              {titleParts.lead}
              <em className="editorial-em">{titleParts.italicTail}</em>
            </h1>
            <p className="cinematic-caption__copy">{currentChapter.subtitle}</p>

            {(isOpening || isEnd) && (
              <div className="cinematic-caption__actions" data-ui-interactive="true">
                {isOpening && (
                  <>
                    <button
                      type="button"
                      className="shell-button shell-button--primary"
                      onClick={() => onJumpToChapter(chapters[2]?.id ?? 'photo-a-rest')}
                    >
                      Begin journey
                    </button>
                    {!reducedMotion && (
                      <button
                        type="button"
                        className={`shell-button ${isAutoPlaying ? 'shell-button--active' : ''}`}
                        onClick={onToggleAutoPlay}
                      >
                        {isAutoPlaying ? 'Pause journey' : 'Auto-preview'}
                      </button>
                    )}
                  </>
                )}

                {isEnd && (
                  <>
                    <button
                      type="button"
                      className="shell-button shell-button--primary"
                      onClick={onReplay}
                    >
                      Replay from start
                    </button>
                    <button
                      type="button"
                      className="shell-button"
                      onClick={onAccessibleTap}
                    >
                      Pulse portrait
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
