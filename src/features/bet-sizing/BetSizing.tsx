import { SessionSummary } from './components/SessionFields';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useModeNavigation } from '../../app/ModeNavigation';
import { GameWindow } from '../../shared/ui/GameWindow';
import { ActionButton } from '../../shared/ui/ActionButton';
import { money } from '../../shared/lib/format';
import { signedCount } from '../running-count/model/questions';
import { BetDialogs } from './components/BetDialogs';
import {
  BET_REASONS,
  COVARIANCE,
  houseEdge,
  kellyFraction,
  recommendBet,
  TRUE_COUNTS,
  VARIANCE,
} from './model/betting';

const percent = (value: number) =>
  `${value > 0 ? '+' : ''}${(value * 100).toFixed(2)}%`;
const units = (value: number) => `${Number(value.toFixed(2))}u`;

export function BetSizing() {
  const { betTrainer: trainer } = useModeNavigation();
  const state = useSyncExternalStore(trainer.subscribe, trainer.getSnapshot);
  const { settings, bankroll, trueCount, practicing, feedback } = state;
  const { options: o, rules: r } = settings;
  const [bankInput, setBankInput] = useState(String(bankroll));
  const [answer, setAnswer] = useState('');
  useEffect(() => setBankInput(String(bankroll)), [bankroll]);
  useEffect(() => setAnswer(''), [state.question]);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !state.panel) {
        event.preventDefault();
        trainer.openPanel('menu');
      }
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [state.panel, trainer]);
  const bet = recommendBet(settings, bankroll, trueCount);
  const showAnswer = !practicing || Boolean(feedback);
  const fraction = kellyFraction(r, o);
  const kellyLabel = (fraction * 100).toFixed(1) + '% Kelly';

  return (
    <>
      <GameWindow
        started={state.started}
        modalOpen={Boolean(state.panel)}
        title="BET SIZING"
        rulesSummary={`${r.decks} DECKS · ${r.hitSoft17 ? 'H17' : 'S17'} · ${r.payout} · HI-LO`}
        onMenu={() => trainer.openPanel('menu')}
        onReset={() => trainer.openPanel('reset')}
        onRules={() => trainer.openPanel('rules')}
        onOptions={() => trainer.openPanel('options')}
        onHelp={() => trainer.openPanel('help')}
        footer={
          <div className="session-stats strategy-session-stats">
            CORRECT <b>{state.correct}</b> / <b>{state.attempts}</b>
            <span className="divider-dot">·</span> {kellyLabel.toUpperCase()}
            <span className="divider-dot">·</span> 1 UNIT = {money(o.minBet)}
          </div>
        }
      >
        <section className="bet-workspace" aria-label="Bet Sizing lesson">
          <div className="bet-bankroll-bar">
            <div>
              <span className="bet-overline">CURRENT BANKROLL</span>
              <strong
                className="bet-bankroll"
                aria-label="Current bankroll amount"
              >
                {money(bankroll)}
              </strong>
            </div>
            <div className="bet-bankroll-meta">
              <span>Started with {money(o.startingBankroll)}</span>
              <span>
                {o.resize === 'current'
                  ? 'Ramp resizes with your bankroll'
                  : 'Fixed ramp uses starting bankroll'}
              </span>
            </div>
          </div>
          <div className="bet-bankroll-controls">
            <div className="bet-bankroll-input">
              <label htmlFor="bet-current-bankroll">
                Try a bankroll change
              </label>
              <div className="bet-input-row">
                <input
                  id="bet-current-bankroll"
                  type="number"
                  min="0"
                  max="10000000"
                  step="1"
                  inputMode="numeric"
                  value={bankInput}
                  onChange={(event) => {
                    setBankInput(event.currentTarget.value);
                    if (event.currentTarget.value.trim() !== '')
                      trainer.setBankroll(event.currentTarget.valueAsNumber);
                  }}
                  onBlur={() => setBankInput(String(bankroll))}
                />
              </div>
            </div>
            <div className="bet-bankroll-shortcuts">
              <ActionButton
                onClick={() => trainer.setBankroll(bankroll * 0.75)}
              >
                −25%
              </ActionButton>
              <ActionButton
                disabled={bankroll * 1.25 > 10000000}
                onClick={() => trainer.setBankroll(bankroll * 1.25)}
              >
                +25%
              </ActionButton>
              <ActionButton
                disabled={bankroll === o.startingBankroll}
                onClick={() => trainer.setBankroll(o.startingBankroll)}
              >
                Restore start
              </ActionButton>
            </div>
          </div>
          {o.resize === 'starting' && bankroll < o.startingBankroll && (
            <p
              className="bet-notice"
              role="status"
              aria-label="Bankroll sizing notice"
            >
              Your fixed ramp now risks a larger share of the remaining
              bankroll. Switch to Current bankroll in Options to resize.
            </p>
          )}
          <div className="bet-mode-controls">
            <div role="group" aria-label="Lesson view">
              <ActionButton
                aria-pressed={!practicing}
                onClick={() => trainer.setPractice(false)}
              >
                Bet ramp
              </ActionButton>
              <ActionButton
                aria-pressed={practicing}
                onClick={() => trainer.setPractice(true)}
              >
                Practice
              </ActionButton>
            </div>
            <span>
              {kellyLabel} · {o.hands === 1 ? '1 hand' : '2 hands'} ·{' '}
              {money(o.increment)} increments
            </span>
          </div>

          <div
            className={`bet-lesson-layout${practicing ? ' bet-practicing' : ''}`}
          >
            {!practicing && (
              <div className="bet-ramp-wrap">
                <table className="bet-ramp">
                  <caption>
                    Suggested initial bets · click a count to see the math
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">True count</th>
                      <th scope="col">Est. edge</th>
                      <th scope="col">{o.hands === 2 ? 'Each hand' : 'Bet'}</th>
                      <th scope="col">Units</th>
                    </tr>
                  </thead>
                  <tbody>
                    {TRUE_COUNTS.map((tc) => {
                      const row = recommendBet(settings, bankroll, tc);
                      return (
                        <tr
                          key={tc}
                          className={trueCount === tc ? 'bet-selected-row' : ''}
                        >
                          <th scope="row">
                            <button
                              type="button"
                              aria-label={`Show true count ${signedCount(tc)}`}
                              aria-pressed={trueCount === tc}
                              onClick={() => trainer.setTrueCount(tc)}
                            >
                              {signedCount(tc)}
                            </button>
                          </th>
                          <td>{percent(row.edge)}</td>
                          <td>
                            {row.perHand ? money(row.perHand) : 'Sit out'}
                          </td>
                          <td>{units(row.units)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <section
              className="bet-calculation"
              aria-label={
                practicing
                  ? 'Bet sizing practice'
                  : 'Selected count calculation'
              }
            >
              <div className="bet-count-label">
                {practicing ? 'WHAT WOULD YOU BET?' : 'BEFORE THE DEAL'}
              </div>
              <div className="bet-true-count">
                TRUE COUNT{' '}
                <strong aria-label="Selected true count">
                  {signedCount(trueCount)}
                </strong>
              </div>
              <p className="bet-edge-label">
                Estimated player edge: <b>{percent(bet.edge)}</b>
              </p>
              {practicing && !feedback && (
                <form
                  className="bet-answer-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (answer.trim() !== '') trainer.submitBet(Number(answer));
                  }}
                >
                  <label htmlFor="bet-answer">
                    Your initial bet{o.hands === 2 ? ' per hand' : ''} ($)
                  </label>
                  <div className="bet-input-row">
                    <input
                      id="bet-answer"
                      type="number"
                      min="0"
                      step="1"
                      value={answer}
                      onChange={(event) => setAnswer(event.target.value)}
                    />
                    <ActionButton
                      type="submit"
                      disabled={
                        answer.trim() === '' ||
                        !Number.isFinite(Number(answer)) ||
                        Number(answer) < 0
                      }
                    >
                      Check bet
                    </ActionButton>
                  </div>
                  <small>
                    Use {money(o.increment)} increments. Enter 0 to sit out.
                  </small>
                </form>
              )}
              {feedback && (
                <p
                  className={`bet-feedback${feedback.correct ? ' correct' : ''}`}
                  role="status"
                  aria-label="Bet sizing feedback"
                >
                  {feedback.correct ? 'Correct!' : 'Review this bet.'}{' '}
                  {feedback.expected
                    ? `${money(feedback.expected)}${o.hands === 2 ? ' per hand' : ''}.`
                    : 'Sit out ($0).'}
                </p>
              )}
              {showAnswer && (
                <>
                  <output
                    className="bet-suggestion"
                    aria-label="Suggested initial bet"
                  >
                    {bet.perHand ? money(bet.perHand) : 'Sit out'}
                  </output>
                  <div className="bet-suggestion-detail">
                    {bet.perHand
                      ? `${units(bet.units)}${o.hands === 2 ? ' per hand · ' + money(bet.total) + ' total' : ' initial wager'}`
                      : '$0 initial wager'}
                  </div>
                  <p className="bet-reason">{BET_REASONS[bet.reason]}</p>
                  <div className="bet-math">
                    <p>
                      {money(bet.sizingBankroll)} ×{' '}
                      {percent(Math.max(0, bet.edge))} × {fraction.toFixed(4)} ÷{' '}
                      {(VARIANCE + (o.hands - 1) * COVARIANCE).toFixed(1)}
                    </p>
                    <p>
                      Calculated: {money(Math.round(bet.rawBet * 100) / 100)}
                      {o.hands === 2 ? ' per hand' : ''} → round down to{' '}
                      {money(o.increment)}
                    </p>
                    <p>Table minimum: {money(o.minBet)}</p>
                    <p>
                      {o.limitSpread
                        ? `Optional spread cap: ${money(o.minBet * o.maxSpread)} per hand (1–${o.maxSpread})`
                        : 'No spread cap · bets follow bankroll and edge'}
                    </p>
                  </div>
                  {bet.reason === 'spread-cap' && (
                    <p className="bet-explanation">
                      Your optional spread cap reduces the Kelly wager. Turn off
                      Limit bet spread in Options to use the bankroll-based
                      amount.
                    </p>
                  )}
                  {bet.reason === 'below-minimum' && (
                    <p className="bet-explanation">
                      The calculated bet is below the smallest playable wager.
                      Sitting out keeps you within the calculated Kelly amount.
                    </p>
                  )}
                  {bet.reason === 'unaffordable' && (
                    <p className="bet-explanation">
                      No playable bet fits the chip increment, spread limit, and
                      reserve of 8.5 wagers per spot.
                    </p>
                  )}
                  {bet.reason === 'minimum' && (
                    <p className="bet-explanation">
                      This minimum wager has no positive modeled edge. It is
                      your play-through setting, not a Kelly bet.
                    </p>
                  )}
                  {bet.reason === 'minimum-over-kelly' && (
                    <p className="bet-explanation">
                      Your play-through setting uses the {money(bet.perHand)}{' '}
                      minimum, above the{' '}
                      {money(Math.round(bet.rawBet * 100) / 100)} Kelly
                      estimate. Select Sit out in Options to stay within the
                      calculated Kelly amount.
                    </p>
                  )}
                  {bet.reason === 'reserve-cap' && (
                    <p className="bet-explanation">
                      The bet is reduced to leave funds for four split hands,
                      each doubled, plus insurance, on every spot.
                    </p>
                  )}
                </>
              )}
              {practicing && feedback && (
                <ActionButton onClick={trainer.nextQuestion}>
                  Next count
                </ActionButton>
              )}
            </section>
          </div>
          {!practicing && (
            <details className="session-details">
              <summary>Risk profile & session estimates</summary>
              <SessionSummary settings={settings} />
            </details>
          )}
          <p className="bet-model-note">
            Kelly estimate · Starting house edge ≈{' '}
            {(houseEdge(r) * 100).toFixed(2)}%; each true count adds about 0.50
            percentage points. Rounded bets are estimates, not a simulated
            optimal ramp.{' '}
            <button type="button" onClick={() => trainer.openPanel('help')}>
              How it works
            </button>
          </p>
        </section>
      </GameWindow>
      <BetDialogs />
    </>
  );
}
