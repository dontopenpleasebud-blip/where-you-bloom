import type { CSSProperties } from 'react';
import type {
  ChapterDefinition,
  FocusedPhotoState,
  InspectionMode,
} from '../engine/types.ts';

export interface NarrativeOverlayProps {
  chapters: readonly ChapterDefinition[];
  activeChapterIndex: number;
  chapterProgress: number;
  activeNoteText?: string | null;
  activeNoteScrollT?: number;
  finalMessageOpacity?: number;
  finalBirthdayMessage?: string;
  focusedPhoto: FocusedPhotoState | null;
  reducedMotion: boolean;
  isAutoPlaying: boolean;
  controlsVisible: boolean;
  inspectionMode: InspectionMode;
  labEnabled?: boolean;
  onToggleReducedMotion: () => void;
  onToggleControls: () => void;
  onToggleAutoPlay: () => void;
  onJumpToChapter: (chapterId: string) => void;
  onReplay: () => void;
  onAccessibleTap: () => void;
  onReturnFromFocus: () => void;
  onAccessibleInspectFeatured: () => void;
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

const INSPECT_LABELS: Record<InspectionMode, string> = {
  none: '',
  flower: 'Botanical Study · Living Rose',
  gallery: 'Spatial Study · 3D Memory Gallery',
  mosaic: 'Mosaic Study · Computational Composition',
  crystal: 'Optical Study · Crystal Enclosure',
  ribbon: 'Kinetic Study · Silk Ribbon Reveal',
};

/**
 * Editorial scroll-driven storytelling shell preserving unobstructed portraits,
 * smooth focus exploration controls, and clean recipient framing.
 */
export function NarrativeOverlay({
  chapters,
  activeChapterIndex,
  chapterProgress,
  activeNoteText,
  activeNoteScrollT = 0,
  finalMessageOpacity = 0,
  finalBirthdayMessage = '',
  focusedPhoto,
  reducedMotion,
  isAutoPlaying,
  controlsVisible,
  inspectionMode,
  labEnabled = false,
  onToggleReducedMotion,
  onToggleControls,
  onToggleAutoPlay,
  onJumpToChapter,
  onReplay,
  onAccessibleTap,
  onReturnFromFocus,
  onAccessibleInspectFeatured,
}: NarrativeOverlayProps) {
  const currentChapter = chapters[activeChapterIndex] ?? chapters[0];
  const isOpening = activeChapterIndex === 0;
  const isEnd = activeChapterIndex === chapters.length - 1;
  const isInteractiveChapter =
    currentChapter?.id === 'photographic-orbit' ||
    currentChapter?.id === 'spatial-memory-gallery' ||
    currentChapter?.id === 'mosaic-assembly';
  const isInspecting = inspectionMode !== 'none' || labEnabled;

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
  const noteTextTrimmed = activeNoteText?.trim() ?? '';
  const hasActiveNote = noteTextTrimmed.length > 0 && currentChapter?.formationKind === 'photo';
  const noteEnter = clamp01(activeNoteScrollT / 0.22);
  const noteExit = clamp01((1 - activeNoteScrollT) / 0.20);
  const noteAlpha = reducedMotion ? 1 : Math.min(noteEnter, noteExit);
  const noteShiftPx = reducedMotion ? 0 : (1 - activeNoteScrollT * 2) * 38;
  const noteStyle = {
    '--note-alpha': noteAlpha.toFixed(3),
    '--note-shift': `${noteShiftPx.toFixed(1)}px`,
  } as CSSProperties;
  const finalLines = finalBirthdayMessage
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  const showFinalOverlay = (isEnd || finalMessageOpacity > 0.08) && !isInspecting && !focusedPhoto;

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
          {isInspecting && (
            <span className="shell-header__tag">{INSPECT_LABELS[inspectionMode]}</span>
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

      {!isInspecting && (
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

      {/* Focused single-memory / mosaic-tile bar (non-blocking, Escape or button returns safely) */}
      {focusedPhoto && (
        <div
          className="cinematic-caption focus-bar"
          role="dialog"
          aria-label="Focused memory view"
          aria-live="polite"
        >
          <div className="cinematic-caption__inner">
            <p className="cinematic-caption__label">
              {focusedPhoto.source === 'mosaic' && focusedPhoto.tileRow && focusedPhoto.tileCol
                ? `Mosaic Tile (${focusedPhoto.tileRow}, ${focusedPhoto.tileCol})`
                : 'Focused Memory'}
            </p>
            <h2 className="cinematic-caption__heading focus-bar__title">
              {focusedPhoto.label}
            </h2>
            {focusedPhoto.caption && (
              <p className="cinematic-caption__copy">{focusedPhoto.caption}</p>
            )}
            <div className="cinematic-caption__actions" data-ui-interactive="true">
              <button
                type="button"
                className="shell-button shell-button--primary"
                onClick={onReturnFromFocus}
              >
                Return to story
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upward-scrolling personal appreciation note strictly scoped to photo intervals */}
      {!isInspecting && !focusedPhoto && hasActiveNote && (
        <aside className="upward-note" aria-live="polite" style={noteStyle}>
          <p className="upward-note__text">{noteTextTrimmed}</p>
        </aside>
      )}

      {/* Peaceful Final Birthday Message (Gate 4R Finale) */}
      {showFinalOverlay && finalLines.length > 0 && (
        <section
          className="final-birthday-overlay"
          aria-label="Birthday wishes"
          style={{ '--final-alpha': reducedMotion ? 1 : Math.max(0.25, finalMessageOpacity) } as CSSProperties}
        >
          <h1 className="final-birthday-overlay__lead">{finalLines[0]}</h1>
          {finalLines.slice(1).map((line, idx) => (
            <p
              key={idx}
              className={
                idx === finalLines.length - 2
                  ? 'final-birthday-overlay__closing'
                  : 'final-birthday-overlay__body'
              }
            >
              {line}
            </p>
          ))}
        </section>
      )}

      {!isInspecting && !focusedPhoto && currentChapter && (
        <div className="cinematic-caption" aria-live="polite" style={captionStyle}>
          <div className="cinematic-caption__inner">
            {isOpening ? (
              <h1 className="sr-only">{currentChapter.title}</h1>
            ) : !showFinalOverlay ? (
              <>
                <p className="cinematic-caption__label">{currentChapter.label}</p>
                <h1 className="cinematic-caption__heading">
                  {titleParts.lead}
                  <em className="editorial-em">{titleParts.italicTail}</em>
                </h1>
                {!hasActiveNote && (
                  <p className="cinematic-caption__copy">{currentChapter.subtitle}</p>
                )}
              </>
            ) : null}

            {(isOpening || isEnd || isInteractiveChapter) && (
              <div className="cinematic-caption__actions" data-ui-interactive="true">
                {isOpening && (
                  <>
                    <button
                      type="button"
                      className="shell-button shell-button--primary"
                      onClick={() => onJumpToChapter('photo-01-rest')}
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

                {isInteractiveChapter && (
                  <button
                    type="button"
                    className="shell-button"
                    onClick={onAccessibleInspectFeatured}
                  >
                    {currentChapter?.id === 'photographic-orbit'
                      ? 'Highlight foreground memory'
                      : 'Inspect featured memory'}
                  </button>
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
                      Pulse blossom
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
