import type { BettingSettings } from './betting';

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
    kelly: 0.5,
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

export function parseBetSettings(value: unknown): BettingSettings {
  const saved = record(value),
    r = record(saved.rules),
    o = record(saved.options);
  const defaults = DEFAULT_BET_SETTINGS.rules;
  const flag = (key: keyof typeof defaults) =>
    typeof r[key] === 'boolean' ? (r[key] as boolean) : Boolean(defaults[key]);
  return {
    rules: {
      decks: r.decks === 2 || r.decks === 8 ? r.decks : 6,
      hitSoft17: flag('hitSoft17'),
      doubleAfterSplit: flag('doubleAfterSplit'),
      resplitAces: flag('resplitAces'),
      surrender: flag('surrender'),
      payout: r.payout === '6:5' ? '6:5' : '3:2',
    },
    options: {
      startingBankroll: numeric(o.startingBankroll, 10000, 100, 10000000),
      kelly: o.kelly === 0.25 || o.kelly === 1 ? o.kelly : 0.5,
      minBet: numeric(o.minBet, 10, 5, 10000),
      // Older settings had a compulsory spread. Enable a cap only by explicit choice.
      limitSpread: o.limitSpread === true,
      maxSpread: numeric(o.maxSpread, 12, 1, 100),
      increment: o.increment === 25 || o.increment === 100 ? o.increment : 5,
      hands: o.hands === 2 ? 2 : 1,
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
