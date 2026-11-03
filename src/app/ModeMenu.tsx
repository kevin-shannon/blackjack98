import { Dialog } from '../shared/ui/Dialog';
import { trainingModes } from './trainingModes';
import { useModeNavigation } from './ModeNavigation';
import playIcon from '../assets/play.png';
import smileyIcon from '../assets/smiley.png';

export function ModeMenu() {
  const { selectMode, resumeGame, canResume } = useModeNavigation();
  const resumable = canResume();
  return (
    <Dialog
      title="Blackjack 98 — Main Menu"
      className={`menu-modal${resumable ? ' menu-resumable' : ''}`}
      initialFocus="dialog"
      onCancel={resumable ? resumeGame : undefined}
    >
      {resumable && (
        <button
          type="button"
          className="menu-close"
          aria-label="Resume game"
          title="Close menu and resume game"
          onClick={resumeGame}
        >
          <svg
            width="10"
            height="10"
            viewBox="0 0 10 10"
            shapeRendering="crispEdges"
            aria-hidden="true"
          >
            <path
              d="M1 1l8 8M9 1L1 9"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            />
          </svg>
        </button>
      )}
      <div className="menu-welcome">
        <h2>Welcome to Blackjack 98!</h2>
        <p>
          I built this trainer to help you learn the skills needed to become a
          pro card counter. I hope you enjoy it.{' '}
          <img
            src={smileyIcon}
            width={16}
            height={16}
            alt=""
            aria-hidden="true"
          />
        </p>
      </div>
      {(['train', 'play'] as const).map((category) => (
        <section
          className="mode-group"
          key={category}
          aria-labelledby={`mode-group-${category}`}
        >
          <h3 className="mode-group-title" id={`mode-group-${category}`}>
            {category === 'train' ? 'Train' : 'Play'}
          </h3>
          {trainingModes
            .filter((mode) => mode.category === category)
            .map((mode) => (
              <button
                type="button"
                key={mode.id}
                className="mode-tile"
                onClick={() => selectMode(mode.id)}
              >
                <span>
                  <strong>{mode.title}</strong>
                  <small>{mode.description}</small>
                </span>
                <img
                  className="mode-arrow"
                  src={playIcon}
                  width={16}
                  height={16}
                  alt=""
                  aria-hidden="true"
                />
              </button>
            ))}
        </section>
      ))}
    </Dialog>
  );
}
