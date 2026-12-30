import { useState, useEffect } from 'react';
import { Slider } from '../../settings/SettingsFields';
import { money } from '../../../shared/lib/format';
import {
  riskEstimate,
  type BettingOptions,
  type BettingSettings,
} from '../model/betting';
import { pct, displayGamma } from './RiskDialog';

// Six-player table pace: https://wizardofodds.com/ask-the-wizard/136/
const roundsPerHour = 60;

function sessionDuration(rounds: number) {
  const minutes = Math.round(rounds * (60 / roundsPerHour));
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return [hours && hours + ' hr', remaining && remaining + ' min']
    .filter(Boolean)
    .join(' ');
}

// Equal slider distances follow a 1-2-5 progression within each decade.
const lossPercentages = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10];

export function SessionFields({
  settings,
  onChange,
}: {
  settings: BettingSettings;
  onChange: <K extends keyof BettingOptions>(
    key: K,
    value: BettingOptions[K],
  ) => void;
}) {
  const { options: o } = settings;
  const { rounds } = o;
  const [preview, setPreview] = useState(settings);
  useEffect(() => {
    const id = window.setTimeout(() => setPreview(settings), 220);
    return () => window.clearTimeout(id);
  }, [settings]);
  const validRounds =
    Number.isSafeInteger(rounds) && rounds > 0 && rounds <= 10000;
  const lossIndex = lossPercentages.reduce(
    (index, p, i) => (p / 100 <= o.lossProbability ? i : index),
    0,
  );
  const loss = lossPercentages[lossIndex];
  const estimate =
    validRounds && o.risk && preview === settings
      ? riskEstimate(settings.rules, o)
      : null;
  return (
    <>
      <Slider
        id="penetration"
        label="Shoe penetration"
        min={50}
        max={95}
        step={5}
        value={o.penetration}
        display={o.penetration + '%'}
        onChange={(value) => onChange('penetration', value)}
      />
      <small>Percentage of the shoe dealt before reshuffling.</small>
      <div className="session-duration">
        <div className="setting-label bet-setting-row">
          <label htmlFor="session-rounds">Rounds per session</label>
          <input
            id="session-rounds"
            type="number"
            min={1}
            step={1}
            value={rounds || ''}
            max={10000}
            onChange={(e) => onChange('rounds', Number(e.target.value))}
          />
        </div>
        <output htmlFor="session-rounds" aria-label="Estimated play time">
          {validRounds ? '≈ ' + sessionDuration(Number(rounds)) : '—'}
        </output>
      </div>
      {!validRounds && <small>Use 1 to 10,000 rounds.</small>}
      <div className="session-limit">
        <Slider
          id="session-loss-limit"
          label="Target max risk of going bust in one session"
          min={0}
          max={lossPercentages.length - 1}
          value={lossIndex}
          display={loss + '%'}
          ariaValueText={loss + '%'}
          onChange={(i) =>
            onChange('lossProbability', lossPercentages[i] / 100)
          }
        />
        <div className="setting-label" aria-hidden="true">
          <span>{lossPercentages[0]}%</span>
          <span>{lossPercentages[lossPercentages.length - 1]}%</span>
        </div>
      </div>
      {loss / 100 !== o.lossProbability && (
        <small>
          Previous limit {Number((o.lossProbability * 100).toPrecision(5))}%
          remains active until you move the slider.
        </small>
      )}
      {estimate && <SessionWarning status={estimate.status} />}
    </>
  );
}

function SessionWarning({ status }: { status: string }) {
  return (
    <>
      {status === 'over-limit' && (
        <strong>
          Even minimum bets exceeded your limit in this model. Sit out or change
          your table or bankroll.
        </strong>
      )}
      {status === 'unaffordable' && (
        <strong>
          Your bankroll or spread cap cannot cover a playable minimum.
        </strong>
      )}
      {status === 'below-minimum' && (
        <strong>No playable bet meets your settings. Sit out.</strong>
      )}
      {status === 'sit-out' && <strong>Sit out at every count.</strong>}
    </>
  );
}

export function SessionSummary({ settings }: { settings: BettingSettings }) {
  const { options: o, rules } = settings;
  const result = riskEstimate(rules, o);
  const { preferred, fraction, gamma, status, probability, trials, reserve } =
    result;
  const limit = Number((100 * o.lossProbability).toPrecision(6));
  return (
    <div
      className="setting-hint session-summary"
      aria-label="Session estimates"
      role="group"
    >
      <strong>
        Personal γ ≈ {displayGamma(gamma)} · Preferred Kelly {pct(preferred)}
      </strong>
      <strong>
        Session recommendation:{' '}
        {status === 'minimum-only'
          ? 'Minimum bets only'
          : pct(fraction) + ' of full Kelly'}
      </strong>
      {probability !== null && (
        <span>
          {status === 'over-limit'
            ? 'Minimum-only risk'
            : 'Estimated session risk'}
          :{' '}
          {probability === 0
            ? 'no stops observed'
            : (probability * 100).toFixed(3) + '%'}{' '}
          · Limit {limit}%
        </span>
      )}
      <SessionWarning status={status} />
      {trials > 0 && (
        <small>
          {trials.toLocaleString('en-US')} simulated sessions of {o.rounds}{' '}
          rounds from {money(o.startingBankroll)}. A stop means dropping below{' '}
          {money(reserve)} for minimum bets, splits and doubles. Actual risk can
          differ.{' '}
          {probability === 0 && 'Zero observed stops does not mean zero risk.'}{' '}
          {trials * o.lossProbability < 5 &&
            'Too few trials to resolve this limit reliably.'}
        </small>
      )}
    </div>
  );
}
