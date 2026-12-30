import { Slider } from '../../settings/SettingsFields';
import { useState } from 'react';
import { Dialog } from '../../../shared/ui/Dialog';
import { ActionButton } from '../../../shared/ui/ActionButton';
import {
  relativeGrowth,
  inferGamma,
  personalRisk,
  type BettingSettings,
  type RiskProfile,
} from '../model/betting';

export const pct = (n: number) => (100 * n).toFixed(1) + '%';
export const displayGamma = (n: number) =>
  Number.isFinite(n) ? Number(n.toFixed(3)) : '∞';

const sliderPercent = (fraction: number) => Math.round(fraction * 20) * 5;

function GrowthChart({ fraction }: { fraction: number }) {
  const growth = relativeGrowth(fraction);
  const x = 44 + 300 * fraction,
    y = 145 - 130 * growth;
  return (
    <div className="kelly-growth">
      <div aria-live="polite">
        <strong>{pct(growth)} of full Kelly’s expected log growth</strong>
        <span>
          {fraction === 0
            ? 'Sit out at every count'
            : 'Implied risk aversion γ ≈ ' + displayGamma(1 / fraction)}
        </span>
      </div>
      <svg
        viewBox="0 0 368 183"
        role="img"
        aria-label={
          'At ' +
          pct(fraction) +
          ' Kelly, relative expected log growth is ' +
          pct(growth)
        }
      >
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <path
              d={
                'M44 ' + (145 - t * 130) + 'h300 M' + (44 + t * 300) + ' 15v130'
              }
              stroke="#ccc"
              strokeDasharray="3 3"
            />
            <text x="38" y={149 - t * 130} textAnchor="end">
              {t * 100}%
            </text>
            <text x={44 + t * 300} y="161" textAnchor="middle">
              {t * 100}%
            </text>
          </g>
        ))}
        <path d="M44 15 V145 H344" stroke="#333" fill="none" />
        <path
          d="M44 145 Q194 15 344 15"
          stroke="navy"
          strokeWidth="3"
          fill="none"
        />
        <path
          d={'M44 ' + y + ' H' + x + ' V145'}
          stroke="teal"
          strokeWidth="2"
          strokeDasharray="4 3"
          fill="none"
        />
        <circle
          cx={x}
          cy={y}
          r="5"
          fill="teal"
          stroke="white"
          strokeWidth="1.5"
        />
        <text x="194" y="179" textAnchor="middle">
          Kelly multiplier
        </text>
      </svg>
      <small>
        Approximation before chip rounding and session limits, assuming the
        modeled edge is accurate.
      </small>
    </div>
  );
}

// Plain-language bands describe this survey choice, not a clinical assessment.
function riskDescription(percent: number) {
  if (percent === 0) return 'You prefer a guaranteed payout';
  if (percent <= 25) return 'Very risk averse';
  if (percent <= 50) return 'Risk averse';
  if (percent <= 75) return 'Moderately risk averse';
  return 'Risk tolerant';
}

export function RiskDialog({
  settings,
  onSave,
  onCancel,
}: {
  settings: BettingSettings;
  onSave: (risk: RiskProfile) => void;
  onCancel: () => void;
}) {
  const { risk } = settings.options;
  const saved = risk?.mode === 'survey' ? risk : null;
  const [view, setView] = useState<'question' | 'result' | 'manual'>(
    risk ? 'manual' : 'question',
  );
  const question = view === 'question';
  const [guaranteed, setGuaranteed] = useState(
    () => Math.round((saved?.guaranteed ?? 0.85) * 100) / 100,
  );
  const payout = Math.round(guaranteed * 100);
  const outcome = 'Guaranteed ' + payout + '% of your prize';
  const [selection, setSelection] = useState<number | undefined>(
    risk ? sliderPercent(personalRisk(risk).preferred) : undefined,
  );
  const answer = view === 'result' ? guaranteed : saved?.guaranteed;
  const original = answer === undefined ? undefined : inferGamma(answer);
  const preset =
    original === undefined ? 50 : sliderPercent(1 / Math.max(1, original));
  const value = selection ?? preset;
  const multiplier = value / 100;
  const profile: RiskProfile =
    answer === undefined
      ? { mode: 'manual', multiplier }
      : { mode: 'survey', guaranteed: answer, multiplier };
  const back = () => {
    if (view === 'result' || (view === 'manual' && !risk)) setView('question');
    else if (question && risk) setView('manual');
    else onCancel();
  };
  return (
    <Dialog
      key={question ? 'question' : 'kelly'}
      title={
        question ? 'Blackjack 98 — Risk survey' : 'Blackjack 98 — Risk profile'
      }
      className="setup-modal"
      initialFocus="dialog"
      onCancel={back}
    >
      <div className="setup-topline">
        <h2>
          {question
            ? 'HOW MUCH RISK SUITS YOU?'
            : 'CHOOSE YOUR KELLY MULTIPLIER'}
        </h2>
      </div>
      <div className="setup-scroll">
        <div className="settings-form risk-form">
          {!question && (
            <>
              {original !== undefined && (
                <div className="survey-score">
                  <div>
                    <strong>{riskDescription(preset)}</strong>
                    <small>
                      Your answer suggests γ ≈ {displayGamma(original)} ·{' '}
                      {preset}% Kelly
                    </small>
                  </div>
                  <ActionButton
                    disabled={value === preset}
                    onClick={() => setSelection(undefined)}
                  >
                    Restore result
                  </ActionButton>
                </div>
              )}
              <p>
                When the odds are known, the{' '}
                <a
                  href="https://en.wikipedia.org/wiki/Kelly_criterion"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Kelly criterion
                </a>{' '}
                maximizes expected long-term log growth. It accounts for how a
                loss shrinks the bankroll you have left to bet.
              </p>
              <p>
                <b>Fractional Kelly</b> means smaller bets and smaller swings.
                Half Kelly bets half as much while retaining about 75% of the
                expected log growth in this model.
              </p>
              <div>
                <Slider
                  id="kelly-multiplier"
                  label="Kelly multiplier"
                  min={0}
                  max={100}
                  step={5}
                  value={value}
                  display={value + '%'}
                  ariaValueText={value + '% of full Kelly'}
                  onChange={setSelection}
                />
                <div className="setting-label">
                  <span>Less risk</span>
                  <span>More risk</span>
                </div>
              </div>
              <GrowthChart fraction={multiplier} />
              {risk && view === 'manual' && (
                <button
                  type="button"
                  className="risk-link"
                  onClick={() => setView('question')}
                >
                  {saved ? 'Retake survey' : 'Take risk survey'}
                </button>
              )}
            </>
          )}
          {question && (
            <>
              <p>
                To tailor your bets, we’ll use one question to estimate how much
                risk you’re comfortable taking. You can adjust the result.
              </p>
              <p>
                <strong>You’ve won a cash prize!</strong> Before you collect it,
                choose one of two games to determine your payout.
              </p>
              <table className="risk-table risk-games">
                <thead>
                  <tr>
                    <th scope="col">Game A</th>
                    <th scope="col">Game B</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>50% chance of receiving 150% of your prize</td>
                    <td rowSpan={2}>
                      <strong>{outcome}</strong>
                    </td>
                  </tr>
                  <tr>
                    <td>50% chance of receiving 50% of your prize</td>
                  </tr>
                </tbody>
              </table>
              <p>
                What’s the smallest guaranteed payout that would make you choose
                Game B over Game A?
              </p>
              <Slider
                id="game-b"
                label="Game B payout"
                min={50}
                max={100}
                step={1}
                value={payout}
                display={payout + '%'}
                ariaValueText={outcome}
                onChange={(value) => setGuaranteed(value / 100)}
              />
              <div className="setting-label" aria-hidden="true">
                <span>50%</span>
                <span>100%</span>
              </div>
              {!risk && (
                <button
                  type="button"
                  className="risk-link"
                  onClick={() => setView('manual')}
                >
                  Set Kelly manually
                </button>
              )}
            </>
          )}
        </div>
      </div>
      <div className="modal-actions setup-actions">
        <ActionButton onClick={back}>
          {risk && view === 'manual' ? 'CANCEL' : 'BACK'}
        </ActionButton>
        <ActionButton
          className="primary"
          onClick={() => {
            if (question) {
              setSelection(undefined);
              setView('result');
            } else onSave(profile);
          }}
        >
          {question ? 'SEE RESULTS' : 'USE PROFILE'}
        </ActionButton>
      </div>
    </Dialog>
  );
}
