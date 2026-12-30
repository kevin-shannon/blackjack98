import { simulateSession } from './session';
export interface BettingRules {
  decks: 2 | 6 | 8;
  hitSoft17: boolean;
  doubleAfterSplit: boolean;
  resplitAces: boolean;
  surrender: boolean;
  payout: '3:2' | '6:5';
}

export type RiskProfile =
  | { mode: 'manual'; gamma: number }
  | { mode: 'manual'; multiplier: number }
  | {
      mode: 'survey';
      guaranteed: number;
      multiplier?: number;
    };

export interface BettingOptions {
  startingBankroll: number;
  risk: RiskProfile | null;
  rounds: number;
  penetration: number;
  lossProbability: number;
  minBet: number;
  limitSpread: boolean;
  maxSpread: number;
  increment: 5 | 25 | 100;
  hands: 1 | 2;
  resize: 'current' | 'starting';
  /** Policy for any Kelly wager below the playable minimum, including no-edge counts. */
  negativeCounts: 'sit-out' | 'minimum';
}

export interface BettingSettings {
  rules: BettingRules;
  options: BettingOptions;
}

export const VARIANCE = 1.3;
export const COVARIANCE = 0.5;
export const COUNT_EDGE = 0.005;
export const ROUND_RESERVE = 8.5;
export const TRUE_COUNTS = [-2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8] as const;

/** Teaching approximation, not a simulated count-by-count return curve.
 * Six-deck S17/DAS/no LS/no RSA baseline ~0.408%; additive rule effects:
 * https://wizardofodds.com/games/blackjack/rule-variations/
 * Variance/covariance: https://wizardofodds.com/games/blackjack/variance/
 * Hi-Lo slope: https://www.blackjackapprenticeship.com/how-true-count-changes-your-edge-in-blackjack/
 * Assumes dealer peek, double any two, up to four split hands, one card per split Ace.
 */
export function houseEdge(rules: BettingRules) {
  return (
    0.00408 +
    (rules.decks === 2 ? -0.0017 : rules.decks === 8 ? 0.0002 : 0) +
    (rules.hitSoft17 ? 0.0022 : 0) +
    (rules.doubleAfterSplit ? 0 : 0.0014) -
    (rules.surrender ? (rules.hitSoft17 ? 0.001 : 0.0007) : 0) -
    (rules.resplitAces ? 0.0008 : 0) +
    (rules.payout === '6:5' ? 0.0139 : 0)
  );
}

// At the top of the ramp, n equal bets of size b have round variance
// b² × n × (variance + (n - 1) × covariance).
export function fullKellyRoundSD(
  rules: BettingRules,
  bankroll: number,
  hands: 1 | 2,
) {
  const peakEdge = Math.max(
    0,
    COUNT_EDGE * TRUE_COUNTS[TRUE_COUNTS.length - 1] - houseEdge(rules),
  );
  const denominator = VARIANCE + (hands - 1) * COVARIANCE;
  return bankroll * peakEdge * Math.sqrt(hands / denominator);
}

// Power mean of the two possible ending bankrolls, in starting-bankroll units.
// Factor out the lower payout to avoid overflow for very high aversion.
export function certaintyEquivalent(gamma: number, swing = 0.5) {
  const p = 1 - gamma;
  if (Math.abs(p) < 1e-8) return Math.sqrt(1 - swing * swing);
  return (
    (1 - swing) *
    Math.exp(
      Math.log1p(Math.expm1(p * Math.log((1 + swing) / (1 - swing))) / 2) / p,
    )
  );
}

export function inferGamma(guaranteed: number) {
  const error = (g: number) => certaintyEquivalent(g) - guaranteed;
  if (guaranteed <= 0.5) return Infinity;
  if (error(0) <= 0) return 0;
  let low = 0,
    high = 1;
  while (error(high) > 0) high *= 2;
  for (let i = 0; i < 60; i++) {
    const mid = (low + high) / 2;
    if (error(mid) > 0) low = mid;
    else high = mid;
  }
  return high;
}

export function personalRisk(profile: RiskProfile) {
  const gamma =
    profile.mode === 'survey'
      ? inferGamma(profile.guaranteed)
      : 'gamma' in profile
        ? profile.gamma
        : 1 / profile.multiplier;
  const preferred =
    'multiplier' in profile && profile.multiplier !== undefined
      ? profile.multiplier
      : 1 / Math.max(1, gamma);
  return { gamma, preferred };
}

// Quadratic Kelly approximation, relative to growth at full Kelly.
export function relativeGrowth(f: number) {
  return f * (2 - f);
}

export function kellyFraction(rules: BettingRules, options: BettingOptions) {
  return riskEstimate(rules, options).fraction;
}

export type BetReason =
  | 'no-risk'
  | 'kelly'
  | 'spread-cap'
  | 'reserve-cap'
  | 'minimum'
  | 'minimum-over-kelly'
  | 'no-edge'
  | 'below-minimum'
  | 'unaffordable';

export interface BetRecommendation {
  trueCount: number;
  edge: number;
  sizingBankroll: number;
  rawBet: number;
  perHand: number;
  total: number;
  units: number;
  reason: BetReason;
}

export function recommendBet(
  settings: BettingSettings,
  bankroll: number,
  trueCount: number,
): BetRecommendation {
  return wager(
    settings,
    bankroll,
    trueCount,
    kellyFraction(settings.rules, settings.options),
  );
}

function wager(
  settings: BettingSettings,
  bankroll: number,
  trueCount: number,
  fraction: number,
): BetRecommendation {
  const { rules, options: o } = settings;
  const available = Number.isFinite(bankroll) ? Math.max(0, bankroll) : 0;
  const sizingBankroll =
    o.resize === 'current' ? available : o.startingBankroll;
  const edge = -houseEdge(rules) + COUNT_EDGE * trueCount;

  const rawBet =
    (fraction * sizingBankroll * Math.max(0, edge)) /
    (VARIANCE + (o.hands - 1) * COVARIANCE);
  const floor = (n: number) =>
    Math.floor((n + 1e-9) / o.increment) * o.increment;
  const minimum = playableMinimum(o);
  const spreadCap = o.limitSpread ? floor(o.minBet * o.maxSpread) : Infinity;
  // Four split hands, all doubled, plus a lost half-bet insurance wager.
  const reserveCap = floor(available / (ROUND_RESERVE * o.hands));
  let perHand = 0;
  let reason: BetReason;
  if (!fraction) reason = 'no-risk';
  else if (reserveCap < minimum || spreadCap < minimum) reason = 'unaffordable';
  else if (edge <= 0) {
    reason = o.negativeCounts === 'minimum' ? 'minimum' : 'no-edge';
    if (reason === 'minimum') perHand = minimum;
  } else if (rawBet + 1e-9 < minimum) {
    reason =
      o.negativeCounts === 'minimum' ? 'minimum-over-kelly' : 'below-minimum';
    if (reason === 'minimum-over-kelly') perHand = minimum;
  } else {
    perHand = floor(Math.min(rawBet, spreadCap, reserveCap));
    reason =
      reserveCap < rawBet && reserveCap < spreadCap
        ? 'reserve-cap'
        : spreadCap < rawBet
          ? 'spread-cap'
          : 'kelly';
  }
  return {
    trueCount,
    edge,
    sizingBankroll,
    rawBet,
    perHand,
    total: perHand * o.hands,
    units: perHand / o.minBet,
    reason,
  };
}

export const BET_REASONS: Record<BetReason, string> = {
  'no-risk': 'Risk profile calls for sitting out',
  kelly: 'Rounded down',
  'spread-cap': 'Spread limit',
  'reserve-cap': 'Split / double reserve',
  minimum: 'Minimum; negative EV',
  'minimum-over-kelly': 'Minimum; above Kelly',
  'no-edge': 'No positive edge',
  'below-minimum': 'Kelly bet below minimum',
  unaffordable: 'Limits / reserve too small',
};

function playableMinimum(o: BettingOptions) {
  return Math.ceil(o.minBet / o.increment) * o.increment;
}

function minimumReserve(o: BettingOptions) {
  return playableMinimum(o) * ROUND_RESERVE * o.hands;
}

function calculateSession(rules: BettingRules, o: BettingOptions) {
  const { gamma, preferred } = o.risk
    ? personalRisk(o.risk)
    : { gamma: Infinity, preferred: 0 };
  const minimum = playableMinimum(o);
  const reserve = minimumReserve(o);
  const base = { gamma, preferred, reserve };
  const empty = { ...base, fraction: 0, probability: null, trials: 0 };
  if (!preferred || !o.lossProbability) return { ...empty, status: 'sit-out' };
  if (
    o.startingBankroll < reserve ||
    (o.limitSpread && o.minBet * o.maxSpread < minimum)
  )
    return { ...empty, status: 'unaffordable' };
  const settings = { rules, options: o };
  const edge0 = -houseEdge(rules);
  let fraction = preferred;
  // Search downwards. A forced minimum can make the target infeasible.
  for (let attempt = 0; attempt < 8; attempt++) {
    const atMinimum = attempt === 7;
    if (atMinimum) fraction = Number.EPSILON;
    const bet = (bank: number, count: number) =>
      wager(settings, bank, count, fraction).total;
    if (!bet(o.startingBankroll, 8))
      return { ...empty, status: 'below-minimum' };
    const result = simulateSession({
      bank: o.startingBankroll,
      reserve,
      rounds: o.rounds,
      decks: rules.decks,
      penetration: o.penetration,
      hands: o.hands,
      variance: VARIANCE,
      covariance: COVARIANCE,
      edge: (count) => edge0 + count * COUNT_EDGE,
      bet,
    });
    if (result.probability <= o.lossProbability)
      return {
        ...base,
        ...result,
        fraction,
        status: atMinimum ? 'minimum-only' : 'ok',
      };
    if (
      atMinimum ||
      (o.negativeCounts === 'minimum' &&
        o.resize === 'starting' &&
        bet(o.startingBankroll, 8) === minimum * o.hands)
    )
      return { ...empty, ...result, status: 'over-limit' };
    fraction /= 2;
  }
  return { ...empty, status: 'over-limit' };
}

// The ramp and every practice answer share one session estimate.
const estimates = new Map<string, ReturnType<typeof calculateSession>>();
export function riskEstimate(rules: BettingRules, options: BettingOptions) {
  const key = JSON.stringify([rules, options]);
  const cached = estimates.get(key);
  if (cached) return cached;
  const estimate = calculateSession(rules, options);
  if (estimates.size >= 12) estimates.clear();
  estimates.set(key, estimate);
  return estimate;
}
