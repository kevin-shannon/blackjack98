import type { BettingOptions, BettingRules } from '../model/betting';
import { Checkbox } from '../../settings/SettingsFields';
import { ClassicSelect } from '../../../shared/ui/ClassicSelect';

export function BetRuleFields({
  rules: r,
  onChange,
}: {
  rules: BettingRules;
  onChange: <K extends keyof BettingRules>(
    key: K,
    value: BettingRules[K],
  ) => void;
}) {
  return (
    <>
      <Choice
        label="Number of decks"
        value={String(r.decks)}
        options={['2', '6', '8']}
        onChange={(v) => onChange('decks', Number(v) as BettingRules['decks'])}
      />
      <Choice
        label="Blackjack payout"
        value={r.payout}
        options={['3:2', '6:5']}
        onChange={(v) => onChange('payout', v)}
      />
      <Checkbox
        label="Dealer hits soft 17 (H17)"
        checked={r.hitSoft17}
        description="Otherwise the dealer stands on soft 17."
        onChange={(v) => onChange('hitSoft17', v)}
      />
      <Checkbox
        label="Double after split (DAS)"
        checked={r.doubleAfterSplit}
        description="Double a two-card split hand."
        onChange={(v) => onChange('doubleAfterSplit', v)}
      />
      <Checkbox
        label="Resplit Aces (RSA)"
        checked={r.resplitAces}
        description="Split Aces again; one card per split Ace."
        onChange={(v) => onChange('resplitAces', v)}
      />
      <Checkbox
        label="Late surrender"
        checked={r.surrender}
        description="Surrender after the dealer checks for blackjack."
        onChange={(v) => onChange('surrender', v)}
      />
      <p className="setting-hint">
        Dealer peek, double any first two cards, and up to four split hands.
        Rules adjust the estimated starting house edge.
      </p>
    </>
  );
}

export function BetOptionFields({
  options: o,
  onChange,
}: {
  options: BettingOptions;
  onChange: <K extends keyof BettingOptions>(
    key: K,
    value: BettingOptions[K],
  ) => void;
}) {
  return (
    <>
      <NumberField
        label="Starting bankroll"
        value={o.startingBankroll}
        min={100}
        max={10000000}
        onChange={(v) => onChange('startingBankroll', v)}
      />
      <Choice
        label="Kelly fraction"
        value={String(o.kelly)}
        options={['0.25', '0.5', '1']}
        getLabel={(v) =>
          v === '1'
            ? 'Full Kelly'
            : v === '0.5'
              ? 'Half Kelly'
              : 'Quarter Kelly'
        }
        onChange={(v) =>
          onChange('kelly', Number(v) as BettingOptions['kelly'])
        }
      />
      <NumberField
        label="Table minimum / unit"
        value={o.minBet}
        min={5}
        max={10000}
        onChange={(v) => onChange('minBet', v)}
      />
      <Checkbox
        label="Limit bet spread"
        checked={o.limitSpread}
        description="Optional cap on the wager as a multiple of the table minimum. Kelly sizing works without it."
        onChange={(v) => onChange('limitSpread', v)}
      />
      {o.limitSpread && (
        <NumberField
          label="Maximum spread (1 to ...)"
          value={o.maxSpread}
          min={1}
          max={100}
          onChange={(v) => onChange('maxSpread', v)}
        />
      )}
      <Choice
        label="Round bets down to"
        value={String(o.increment)}
        options={['5', '25', '100']}
        getLabel={(v) => '$' + v + ' chips'}
        onChange={(v) =>
          onChange('increment', Number(v) as BettingOptions['increment'])
        }
      />
      <Choice
        label="Hands per round"
        value={String(o.hands)}
        options={['1', '2']}
        getLabel={(v) => (v === '1' ? 'One hand' : 'Two equal hands')}
        onChange={(v) =>
          onChange('hands', Number(v) as BettingOptions['hands'])
        }
      />
      <Choice
        label="Size bets using"
        value={o.resize}
        options={['current', 'starting']}
        getLabel={(v) =>
          v === 'current'
            ? 'Current bankroll'
            : 'Starting bankroll (fixed ramp)'
        }
        onChange={(v) => onChange('resize', v)}
      />
      <Choice
        label="When Kelly is below minimum"
        value={o.negativeCounts}
        options={['sit-out', 'minimum']}
        getLabel={(v) =>
          v === 'sit-out' ? 'Sit out' : 'Play the table minimum'
        }
        onChange={(v) => onChange('negativeCounts', v)}
      />
      <p className="setting-hint">
        Playing the table minimum applies at both unfavorable counts and small
        positive edges. It can exceed the selected Kelly amount.
      </p>
      <p className="setting-hint">
        The unit expresses the bet in table-minimum multiples. It does not limit
        the Kelly wager unless you enable a spread cap. Larger chip increments
        may make the smallest playable bet higher than the table minimum.
      </p>
    </>
  );
}

function Choice<T extends string>({
  label,
  value,
  options,
  getLabel,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly T[];
  getLabel?: (value: T) => string;
  onChange: (value: T) => void;
}) {
  const id = 'bet-' + label.toLowerCase().replace(/[^a-z]+/g, '-');
  return (
    <div className="setting-label select-setting bet-setting-row">
      <label htmlFor={id}>{label}</label>
      <ClassicSelect
        id={id}
        label={label}
        value={value}
        options={options}
        getLabel={getLabel}
        onChange={onChange}
      />
    </div>
  );
}

function NumberField({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="setting-label bet-setting-row">
      <span>{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        step={1}
        value={value || ''}
        onChange={(event) => {
          const value = event.currentTarget.valueAsNumber;
          // Preserve an empty draft while typing; normalize on Apply / Start.
          onChange(Number.isFinite(value) ? value : 0);
        }}
      />
    </label>
  );
}
