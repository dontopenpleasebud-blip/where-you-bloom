import type { ChapterDefinition } from '../engine/types.ts';

export interface NarrativeOverlayProps {
  chapters: readonly ChapterDefinition[];
  activeChapterIndex: number;
  visualProgress: number;
  reducedMotion: boolean;
  diagnosticsVisible: boolean;
  onToggleReducedMotion: () => void;
  onToggleDiagnostics: () => void;
  onJumpToChapter: (chapterId: string) => void;
  onReplay: () => void;
  onAccessibleTap: () => void;
}

/**
 * Accessible semantic HTML overlay driving native browser scroll progress
 * across temporary Gate 1 calibration chapters.
 */
export function NarrativeOverlay({
  chapters,
  activeChapterIndex,
  visualProgress,
  reducedMotion,
  diagnosticsVisible,
  onToggleReducedMotion,
  onToggleDiagnostics,
  onJumpToChapter,
  onReplay,
  onAccessibleTap,
}: NarrativeOverlayProps) {
  const progressPercent = Math.round(visualProgress * 100);
  const firstChapter = chapters[0];
  const middleChapters = chapters.slice(1, -1);
  const lastChapter = chapters[chapters.length - 1];

  return (
    <div className="experience-shell">
      <a className="skip-link" href="#gate1-end">
        Skip to end controls
      </a>

      <header className="shell-header">
        <div className="shell-header__brand">
          <span className="shell-header__title">Where You Bloom</span>
          <span className="shell-header__tag">
            Gate 1 development shell ({progressPercent}%)
          </span>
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
            className={`shell-button ${diagnosticsVisible ? 'shell-button--active' : ''}`}
            onClick={onToggleDiagnostics}
            aria-expanded={diagnosticsVisible}
            aria-controls="gate1-diagnostics-panel"
          >
            {diagnosticsVisible ? 'Hide stats' : 'Stats'}
          </button>
        </div>
      </header>

      <nav
        className="chapter-rail"
        aria-label="Gate 1 calibration chapters"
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

      <main className="narrative-main" id="main-content">
        {firstChapter && (
          <section
            className="chapter-section chapter-section--hero"
            aria-labelledby={`chapter-title-${firstChapter.id}`}
            data-chapter-id={firstChapter.id}
          >
            <div className="chapter-card">
              <p className="chapter-label">
                {firstChapter.label} · Temporary placeholder
              </p>
              <h1
                className="chapter-heading"
                id={`chapter-title-${firstChapter.id}`}
              >
                {firstChapter.title}
              </h1>
              <p className="chapter-copy">{firstChapter.subtitle}</p>
              <div className="chapter-actions" data-ui-interactive="true">
                <button
                  type="button"
                  className="shell-button shell-button--primary"
                  onClick={() =>
                    onJumpToChapter(middleChapters[0]?.id ?? lastChapter?.id ?? 'arrival')
                  }
                >
                  Begin calibration scroll
                </button>
                <button
                  type="button"
                  className="shell-button"
                  onClick={onAccessibleTap}
                >
                  Pulse atmosphere
                </button>
              </div>
              <p className="hero-scroll-hint">
                Scroll naturally forward or backward. Scrolling never triggers tap
                disturbances; only stationary taps or Pulse ripple the particles.
              </p>
            </div>
          </section>
        )}

        {middleChapters.map((chapter) => (
          <section
            key={chapter.id}
            className="chapter-section"
            aria-labelledby={`chapter-title-${chapter.id}`}
            data-chapter-id={chapter.id}
          >
            <div className="chapter-card">
              <p className="chapter-label">
                {chapter.label} · Temporary placeholder
              </p>
              <h2
                className="chapter-subheading"
                id={`chapter-title-${chapter.id}`}
              >
                {chapter.title}
              </h2>
              <p className="chapter-copy">{chapter.subtitle}</p>
            </div>
          </section>
        ))}

        {lastChapter && (
          <section
            id="gate1-end"
            className="chapter-section"
            aria-labelledby={`chapter-title-${lastChapter.id}`}
            data-chapter-id={lastChapter.id}
          >
            <div className="chapter-card chapter-card--end">
              <p className="chapter-label">
                {lastChapter.label} · Temporary placeholder
              </p>
              <h2
                className="chapter-subheading"
                id={`chapter-title-${lastChapter.id}`}
              >
                {lastChapter.title}
              </h2>
              <p className="chapter-copy">{lastChapter.subtitle}</p>
              <div className="chapter-actions" data-ui-interactive="true">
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
                  Pulse atmosphere
                </button>
              </div>
            </div>

            <footer className="shell-footer">
              <span>
                Gate 1 Production Foundation — temporary geometry &amp; copy for
                engine validation only.
              </span>
              <span>Native scroll · Single WebGL 2 loop · Zero external assets</span>
            </footer>
          </section>
        )}
      </main>
    </div>
  );
}
