import {
  fullKellyRoundSD,
  type RiskProfile,
  type BettingSettings,
} from './betting';

export const BET_SETTINGS_KEY = 'blackjack98-bet-sizing-v1';
export const DEFAULT_BET_SETTINGS: BettingSettings = {
  rules: {
    decks: 6,
    hitSoft17: true,
    doubleAfterSplit: true,
    resplitAces: false,
    surrender: false,
    payout: '3:2',
  },
  options: {
    startingBankroll: 10000,
    risk: null,
    rounds: 100,
    penetration: 75,
    lossProbability: 0.01,
    minBet: 10,
    limitSpread: false,
    maxSpread: 12,
    increment: 5,
    hands: 1,
    resize: 'current',
    negativeCounts: 'sit-out',
  },
};

const record = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
const numeric = (v: unknown, fallback: number, min: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v)
    ? Math.max(min, Math.min(max, Math.round(v)))
    : fallback;

function parseRisk(value: unknown): RiskProfile | null {
  const r = record(value);
  const probability = (n: unknown): n is number =>
    typeof n === 'number' && n >= 0 && n <= 1;
  if (r.mode === 'manual' && probability(r.multiplier))
    return { mode: 'manual', multiplier: r.multiplier };
  if (
    r.mode === 'manual' &&
    typeof r.gamma === 'number' &&
    Number.isFinite(r.gamma) &&
    r.gamma >= 1
  )
    return { mode: 'manual', gamma: r.gamma };
  if (
    r.mode === 'survey' &&
    probability(r.guaranteed) &&
    r.guaranteed >= 0.5 &&
    (r.rounds === undefined ||
      (typeof r.rounds === 'number' &&
        Number.isSafeInteger(r.rounds) &&
        r.rounds > 0))
  )
    return {
      mode: 'survey',
      guaranteed: r.guaranteed,
      ...(probability(r.multiplier)
        ? { multiplier: r.multiplier }
        : typeof r.overrideGamma === 'number' &&
            Number.isFinite(r.overrideGamma) &&
            r.overrideGamma >= 1
          ? { multiplier: 1 / r.overrideGamma }
          : {}),
    };
  return null;
}

export function parseBetSettings(value: unknown): BettingSettings {
  const saved = record(value),
    r = record(saved.rules),
    o = record(saved.options);
  const defaults = DEFAULT_BET_SETTINGS.rules;
  const flag = (key: keyof typeof defaults) =>
    typeof r[key] === 'boolean' ? (r[key] as boolean) : Boolean(defaults[key]);
  const rules: BettingSettings['rules'] = {
    decks: r.decks === 2 || r.decks === 8 ? r.decks : 6,
    hitSoft17: flag('hitSoft17'),
    doubleAfterSplit: flag('doubleAfterSplit'),
    resplitAces: flag('resplitAces'),
    surrender: flag('surrender'),
    payout: r.payout === '6:5' ? '6:5' : '3:2',
  };
  const startingBankroll = numeric(o.startingBankroll, 10000, 100, 10000000);
  const hands = o.hands === 2 ? 2 : 1;
  let risk = parseRisk(o.risk);
  if (
    !risk &&
    typeof o.riskTolerance === 'number' &&
    Number.isFinite(o.riskTolerance) &&
    o.riskTolerance >= 1
  ) {
    risk = {
      mode: 'manual',
      gamma: Math.max(
        1,
        fullKellyRoundSD(rules, startingBankroll, hands) / o.riskTolerance,
      ),
    };
  } else if (!risk && (o.kelly === 0.25 || o.kelly === 0.5 || o.kelly === 1)) {
    risk = { mode: 'manual', gamma: 1 / o.kelly };
  }
  const legacy = record(o.risk);
  const limit = o.lossProbability ?? legacy.lossProbability;
  return {
    rules,
    options: {
      startingBankroll,
      risk,
      rounds: numeric(o.rounds ?? legacy.rounds, 100, 1, 10000),
      penetration: numeric(o.penetration, 75, 50, 95),
      lossProbability:
        typeof limit === 'number' && limit >= 0 && limit <= 1 ? limit : 0.01,
      minBet: numeric(o.minBet, 10, 5, 10000),
      // Older settings had a compulsory spread. Enable a cap only by explicit choice.
      limitSpread: o.limitSpread === true,
      maxSpread: numeric(o.maxSpread, 12, 1, 100),
      increment: o.increment === 25 || o.increment === 100 ? o.increment : 5,
      hands,
      resize: o.resize === 'starting' ? 'starting' : 'current',
      negativeCounts: o.negativeCounts === 'minimum' ? 'minimum' : 'sit-out',
    },
  };
}

export const betSettingsRepository = {
  load(): BettingSettings {
    try {
      return parseBetSettings(
        JSON.parse(localStorage.getItem(BET_SETTINGS_KEY) || '{}'),
      );
    } catch {
      return structuredClone(DEFAULT_BET_SETTINGS);
    }
  },
  save(settings: BettingSettings) {
    try {
      localStorage.setItem(BET_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      /* Learning remains available without browser storage. */
    }
  },
};
