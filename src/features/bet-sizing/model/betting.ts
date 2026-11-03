export interface BettingRules {
  decks: 2 | 6 | 8;
  hitSoft17: boolean;
  doubleAfterSplit: boolean;
  resplitAces: boolean;
  surrender: boolean;
  payout: '3:2' | '6:5';
}

export interface BettingOptions {
  startingBankroll: number;
  kelly: 0.25 | 0.5 | 1;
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

export type BetReason =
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
  const { rules, options: o } = settings;
  const available = Number.isFinite(bankroll) ? Math.max(0, bankroll) : 0;
  const sizingBankroll =
    o.resize === 'current' ? available : o.startingBankroll;
  const edge = -houseEdge(rules) + COUNT_EDGE * trueCount;
  const rawBet =
    (o.kelly * sizingBankroll * Math.max(0, edge)) /
    (VARIANCE + (o.hands - 1) * COVARIANCE);
  const floor = (n: number) =>
    Math.floor((n + 1e-9) / o.increment) * o.increment;
  const minimum = Math.ceil(o.minBet / o.increment) * o.increment;
  const spreadCap = o.limitSpread ? floor(o.minBet * o.maxSpread) : Infinity;
  // Four split hands, all doubled, plus a lost half-bet insurance wager.
  const reserveCap = floor(available / (ROUND_RESERVE * o.hands));
  let perHand = 0;
  let reason: BetReason;
  if (reserveCap < minimum || spreadCap < minimum) reason = 'unaffordable';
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
  kelly: 'Rounded down',
  'spread-cap': 'Spread limit',
  'reserve-cap': 'Split / double reserve',
  minimum: 'Minimum; negative EV',
  'minimum-over-kelly': 'Minimum; above Kelly',
  'no-edge': 'No positive edge',
  'below-minimum': 'Kelly bet below minimum',
  unaffordable: 'Limits / reserve too small',
};
