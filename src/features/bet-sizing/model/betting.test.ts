import { describe, expect, it } from 'vitest';
import {
  kellyFraction,
  inferGamma,
  relativeGrowth,
  personalRisk,
  certaintyEquivalent,
  riskEstimate,
  houseEdge,
  recommendBet,
  ROUND_RESERVE,
  TRUE_COUNTS,
} from './betting';
import { DEFAULT_BET_SETTINGS, parseBetSettings } from './settings';

const settings = () => {
  const s = structuredClone(DEFAULT_BET_SETTINGS);
  s.options.risk = { mode: 'manual', gamma: 2 };
  return s;
};

describe('practical Kelly wagers', () => {
  it('shows diminishing gains as fractional Kelly approaches full Kelly', () => {
    expect([0, 0.5, 0.75, 1].map(relativeGrowth)).toEqual([0, 0.75, 0.9375, 1]);
  });
  it('persists a zero multiplier and keeps survey gamma independent of overrides', () => {
    const s = parseBetSettings({
      options: { risk: { mode: 'survey', guaranteed: 0.75, overrideGamma: 4 } },
    });
    expect(personalRisk(s.options.risk!).gamma).toBeCloseTo(2);
    expect(personalRisk(s.options.risk!).preferred).toBe(0.25);
    const zero = parseBetSettings({
      options: {
        risk: { mode: 'manual', multiplier: 0 },
        negativeCounts: 'minimum',
      },
    });
    expect(recommendBet(zero, 10000, 8).perHand).toBe(0);
    expect(parseBetSettings(JSON.parse(JSON.stringify(zero)))).toEqual(zero);
  });
  it('inverts CRRA certainty equivalents including log utility', () => {
    expect(inferGamma(0.75)).toBeCloseTo(2);
    expect(inferGamma(Math.sqrt(0.75))).toBeCloseTo(1);
    for (const gamma of [0, 0.5, 1.25, 3, 5, 10, 100])
      expect(inferGamma(certaintyEquivalent(gamma))).toBeCloseTo(gamma);
  });
  it('keeps personal risk independent of session assumptions', () => {
    const s = settings();
    s.options.risk = { mode: 'survey', guaranteed: 0.75 };
    const initial = riskEstimate(s.rules, s.options);
    expect(initial.gamma).toBeCloseTo(2);
    expect(initial.fraction).toBeCloseTo(0.5);
    s.options.startingBankroll = 1000;
    s.options.negativeCounts = 'minimum';
    s.options.minBet = 100;
    s.options.penetration = 90;
    const changed = riskEstimate(s.rules, s.options);
    expect(changed.gamma).toBe(initial.gamma);
    expect(changed.status).toBe('over-limit');
    expect(changed.fraction).toBe(0);
    expect(kellyFraction(s.rules, s.options)).toBe(0);
  });
  it('moves prior survey answers into session fields without changing personal gamma', () => {
    const s = parseBetSettings({
      options: {
        risk: {
          mode: 'survey',
          guaranteed: 0.75,
          confidence: 0.6,
          rounds: 200,
          lossProbability: 0.02,
        },
      },
    });
    expect(s.options).toMatchObject({
      risk: { mode: 'survey', guaranteed: 0.75 },
      rounds: 200,
      lossProbability: 0.02,
    });
    expect(riskEstimate(s.rules, s.options).gamma).toBeCloseTo(2);
    expect(s.options).not.toHaveProperty('confidence');
    expect(kellyFraction(s.rules, s.options)).toBeCloseTo(0.5);
    expect(parseBetSettings(s)).toEqual(s);
  });
  it('uses only the first answer from a former two-question survey', () => {
    const s = parseBetSettings({
      options: { risk: { mode: 'survey', guaranteed: 0.75, second: 0.6 } },
    });
    expect(s.options.risk).toEqual({ mode: 'survey', guaranteed: 0.75 });
    expect(riskEstimate(s.rules, s.options).gamma).toBeCloseTo(2);
    expect(inferGamma(0.5)).toBe(Infinity);
  });
  it('ignores legacy confidence for manual sizing and respects the reserve', () => {
    const s = parseBetSettings({
      options: { ...settings().options, confidence: 0 },
    });
    expect(riskEstimate(s.rules, s.options)).toMatchObject({
      gamma: 2,
      preferred: 0.5,
      fraction: 0.5,
    });
    s.options.startingBankroll = 300;
    s.options.increment = 25;
    s.options.hands = 2;
    expect(riskEstimate(s.rules, s.options)).toMatchObject({
      reserve: 425,
      status: 'unaffordable',
      fraction: 0,
    });
  });
  it('rounds down a fractional calculation into actual chips', () => {
    const s = settings();
    s.options.risk = { mode: 'manual', gamma: 1 };
    const bet = recommendBet(s, 10000, 3);
    expect(bet.rawBet).toBeCloseTo(67.076923);
    expect(bet.perHand).toBe(65);
    expect(bet.units).toBe(6.5);
  });

  it('applies current or starting bankroll sizing and the same Kelly fraction', () => {
    const s = settings();
    expect(recommendBet(s, 10000, 3).perHand).toBe(30);
    expect(recommendBet(s, 5000, 3).perHand).toBe(15);
    s.options.resize = 'starting';
    expect(recommendBet(s, 5000, 3).perHand).toBe(30);
    s.options.risk = { mode: 'manual', gamma: 4 };
    expect(recommendBet(s, 5000, 3).perHand).toBe(15);
  });

  it('accounts for covariance on each of two hands, rather than doubling a single-hand wager', () => {
    const s = settings();
    s.options.risk = { mode: 'manual', gamma: 1 };
    const one = recommendBet(s, 10000, 3);
    s.options.hands = 2;
    const two = recommendBet(s, 10000, 3);
    expect(two.rawBet / one.rawBet).toBeCloseTo(1.3 / 1.8);
    expect(two.perHand).toBe(45);
    expect(two.total).toBe(90);
    expect(two.total).toBeGreaterThan(one.total);
    expect(two.perHand).toBeLessThan(one.perHand);
  });

  it('does not round a positive-edge wager up past Kelly to force the table minimum', () => {
    const s = settings();
    expect(recommendBet(s, 1000, 3)).toMatchObject({
      perHand: 0,
      reason: 'below-minimum',
    });
    s.options.increment = 25;
    expect(recommendBet(s, 10000, 2)).toMatchObject({
      perHand: 0,
      reason: 'below-minimum',
    });
    expect(recommendBet(s, 10000, 3).perHand).toBe(25);
  });

  it('distinguishes sitting out from the negative-EV play-through minimum', () => {
    const s = settings();
    expect(recommendBet(s, 10000, 0)).toMatchObject({
      perHand: 0,
      reason: 'no-edge',
    });
    s.options.negativeCounts = 'minimum';
    expect(recommendBet(s, 10000, 0)).toMatchObject({
      perHand: 10,
      reason: 'minimum',
    });
    expect(recommendBet(s, 0, 0)).toMatchObject({
      perHand: 0,
      reason: 'unaffordable',
    });
  });

  it('caps the spread and reserves funds even when using a fixed ramp after losses', () => {
    const s = settings();
    s.options.limitSpread = true;
    expect(recommendBet(s, 10000, 8)).toMatchObject({
      perHand: 120,
      reason: 'spread-cap',
    });
    s.options.resize = 'starting';
    expect(recommendBet(s, 500, 8)).toMatchObject({
      perHand: 55,
      reason: 'reserve-cap',
    });
    s.options.hands = 2;
    expect(recommendBet(s, 500, 8)).toMatchObject({
      perHand: 25,
      total: 50,
      reason: 'reserve-cap',
    });
    expect(recommendBet(s, 100, 8).perHand).toBe(0);
  });

  it('plays a consistent minimum through small positive edges when play-through is selected', () => {
    const s = settings();
    s.options.risk = { mode: 'manual', gamma: 1 };
    s.options.negativeCounts = 'minimum';
    const rows = TRUE_COUNTS.map((tc) => recommendBet(s, 1780, tc));
    expect(rows.find((row) => row.trueCount === 0)).toMatchObject({
      perHand: 10,
      reason: 'minimum',
    });
    expect(rows.find((row) => row.trueCount === 2)).toMatchObject({
      perHand: 10,
      reason: 'minimum-over-kelly',
    });
    expect(rows.find((row) => row.trueCount === 2)!.rawBet).toBeCloseTo(
      5.093538,
    );
    rows.forEach((row, i) => {
      expect(row.perHand).toBeGreaterThanOrEqual(10);
      if (i) expect(row.perHand).toBeGreaterThanOrEqual(rows[i - 1].perHand);
    });
    s.options.negativeCounts = 'sit-out';
    expect(recommendBet(s, 1780, 0)).toMatchObject({
      perHand: 0,
      reason: 'no-edge',
    });
    expect(recommendBet(s, 1780, 2)).toMatchObject({
      perHand: 0,
      reason: 'below-minimum',
    });
    s.options.negativeCounts = 'minimum';
    expect(recommendBet(s, 50, 2)).toMatchObject({
      perHand: 0,
      reason: 'unaffordable',
    });
    s.options.increment = 25;
    expect(recommendBet(s, 1780, 2)).toMatchObject({
      perHand: 25,
      reason: 'minimum-over-kelly',
    });
  });

  it('keeps all recommendations legal, affordable, and monotone across counts', () => {
    for (const bankroll of [0, 75, 500, 10000, 100000]) {
      for (const increment of [5, 25, 100] as const) {
        const s = settings();
        s.options.increment = increment;
        const rows = TRUE_COUNTS.map((count) =>
          recommendBet(s, bankroll, count),
        );
        rows.forEach((row, index) => {
          expect(row.perHand % increment).toBe(0);
          expect(row.total * ROUND_RESERVE).toBeLessThanOrEqual(bankroll);
          if (s.options.limitSpread)
            expect(row.perHand).toBeLessThanOrEqual(
              s.options.minBet * s.options.maxSpread,
            );
          if (row.perHand > 0) {
            expect(row.perHand).toBeGreaterThanOrEqual(s.options.minBet);
            expect(row.perHand).toBeLessThanOrEqual(row.rawBet + 1e-8);
          }
          if (index)
            expect(row.perHand).toBeGreaterThanOrEqual(rows[index - 1].perHand);
        });
      }
    }
  });
});

it('lets bankroll and edge determine bets independently of the unit when the cap is off', () => {
  const s = settings();
  s.options.risk = { mode: 'manual', gamma: 1 };
  s.options.minBet = 5;
  expect(recommendBet(s, 10000, 3)).toMatchObject({
    perHand: 65,
    units: 13,
    reason: 'kelly',
  });
  expect(recommendBet(s, 10000, 8)).toMatchObject({
    perHand: 255,
    units: 51,
    reason: 'kelly',
  });
  s.options.minBet = 10;
  expect(recommendBet(s, 10000, 8)).toMatchObject({
    perHand: 255,
    units: 25.5,
  });
  s.options.minBet = 5;
  s.options.limitSpread = true;
  expect(recommendBet(s, 10000, 8)).toMatchObject({
    perHand: 60,
    units: 12,
    reason: 'spread-cap',
  });
});

it('migrates the old mandatory spread to an optional cap without losing other settings', () => {
  const old = {
    rules: { ...DEFAULT_BET_SETTINGS.rules },
    options: { ...DEFAULT_BET_SETTINGS.options } as Record<string, unknown>,
  };
  delete old.options.limitSpread;
  old.options.minBet = 5;
  delete old.options.risk;
  old.options.kelly = 1;
  const migrated = parseBetSettings(old);
  expect(migrated.options).toMatchObject({
    limitSpread: false,
    minBet: 5,
    risk: { mode: 'manual', gamma: 1 },
    maxSpread: 12,
  });
  expect(recommendBet(migrated, 10000, 8).perHand).toBe(255);
  old.options.limitSpread = true;
  expect(parseBetSettings(old).options.limitSpread).toBe(true);
});

it('adjusts the starting edge for the configured rules without inventing a deviation bonus', () => {
  const r = settings().rules;
  const baseline = houseEdge(r);
  expect(baseline).toBeCloseTo(0.00628);
  expect(houseEdge({ ...r, hitSoft17: false })).toBeLessThan(baseline);
  expect(houseEdge({ ...r, doubleAfterSplit: false })).toBeGreaterThan(
    baseline,
  );
  expect(houseEdge({ ...r, surrender: true })).toBeLessThan(baseline);
  expect(houseEdge({ ...r, resplitAces: true })).toBeLessThan(baseline);
  expect(houseEdge({ ...r, payout: '6:5' }) - baseline).toBeCloseTo(0.0139);
  expect(houseEdge({ ...r, decks: 2 })).toBeLessThan(baseline);
  expect(houseEdge({ ...r, decks: 8 })).toBeGreaterThan(baseline);
});

it('validates saved settings including malformed numbers and enum values', () => {
  expect(parseBetSettings(null)).toEqual(DEFAULT_BET_SETTINGS);
  const parsed = parseBetSettings({
    rules: { decks: 99, hitSoft17: 'false' },
    options: {
      startingBankroll: Infinity,
      minBet: -10,
      maxSpread: 1000,
      hands: 3,
      increment: 2,
      kelly: 2,
    },
  });
  expect(parsed.rules).toEqual(DEFAULT_BET_SETTINGS.rules);
  expect(parsed.options).toMatchObject({
    startingBankroll: 10000,
    minBet: 5,
    maxSpread: 100,
    hands: 1,
    increment: 5,
    risk: null,
  });
});

it('migrates old dollar volatility settings and rejects invalid profiles', () => {
  const migrated = parseBetSettings({ options: { riskTolerance: 148 } });
  expect(recommendBet(migrated, 10000, 8).rawBet).toBeCloseTo(
    148 / Math.sqrt(1.3),
  );
  expect(parseBetSettings(migrated)).toEqual(migrated);
  expect(
    parseBetSettings({ options: { risk: { mode: 'manual', gamma: 0 } } })
      .options.risk,
  ).toBeNull();
  expect(
    parseBetSettings({
      options: {
        risk: {
          mode: 'survey',
          guaranteed: 0.75,
          confidence: 1,
          lossProbability: 0.1,
          rounds: 0,
        },
      },
    }).options.risk,
  ).toBeNull();
});
