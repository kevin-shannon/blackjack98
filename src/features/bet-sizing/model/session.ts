// Reproducible teaching simulation. Common random draws make comparisons stable.
function generator(seed: number) {
  return () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };
}

let pool: { key: string; counts: Int8Array } | undefined;
function shoeCounts(decks: number, penetration: number) {
  const key = decks + '/' + penetration;
  if (pool?.key === key) return pool.counts;
  const random = generator(90210);
  const cards = 52 * decks;
  // Six occupied spots and dealer, about 2.7 cards per spot.
  const stride = 19;
  const cut = Math.floor((cards * penetration) / 100);
  const counts = new Int8Array(65536);
  let index = 0;
  while (index < counts.length) {
    let running = 0,
      low = 20 * decks,
      high = low;
    for (let i = 0; i < cut && index < counts.length; i++) {
      if (i % stride === 0)
        counts[index++] = Math.max(
          -8,
          Math.min(8, Math.trunc((running * 52) / (cards - i))),
        );
      const card = random() * (cards - i);
      if (card < low) {
        low--;
        running++;
      } else if (card < low + high) {
        high--;
        running--;
      }
    }
  }
  pool = { key, counts };
  return counts;
}

export interface SessionModel {
  bank: number;
  reserve: number;
  rounds: number;
  decks: number;
  penetration: number;
  hands: number;
  variance: number;
  covariance: number;
  edge: (count: number) => number;
  bet: (bank: number, count: number) => number;
}

export function simulateSession(model: SessionModel) {
  const { bank, reserve, rounds, variance, hands, covariance } = model;
  const counts = shoeCounts(model.decks, model.penetration);
  const random = generator(76123);
  const trials = Math.min(32000, Math.max(1000, Math.floor(3200000 / rounds)));
  const bets = new Map<number, Float64Array>();
  // Match mean and variance of the combined round in total-wager units.
  // For second moment m >= 1 mix magnitudes 1 and 2, otherwise 0 and 1.
  const returns = Array.from({ length: 17 }, (_, i) => {
    const edge = model.edge(i - 8);
    const moment = (variance + (hands - 1) * covariance) / hands + edge * edge;
    const big = Math.max(0, (moment - 1) / 3);
    const single = moment - 4 * big;
    return { big, positive: big + (single + edge) / 2, active: big + single };
  });
  let failures = 0;

  for (let trial = 0; trial < trials; trial++) {
    let balance = bank;
    const draw = generator(Math.floor(random() * 4294967296));
    const offset = Math.floor(random() * counts.length);
    for (let j = 0; j < rounds; j++) {
      const count = counts[(offset + j) % counts.length];
      const u = draw();
      let ramp = bets.get(balance);
      if (!ramp) {
        ramp = new Float64Array(17).fill(-1);
        // Bound memory for very large bankrolls with small chips.
        if (bets.size >= 32768) bets.clear();
        bets.set(balance, ramp);
      }
      const i = count + 8;
      if (ramp[i] < 0) ramp[i] = model.bet(balance, count);
      if (!ramp[i]) continue;
      const { big, positive, active } = returns[i];
      const units =
        u < big
          ? u < big / 2
            ? -2
            : 2
          : u < positive
            ? 1
            : u < active
              ? -1
              : 0;
      balance += units * ramp[i];
      if (balance < reserve) {
        failures++;
        break;
      }
    }
  }
  return { trials, probability: failures / trials };
}
