# Bet Sizing

Train → Bet Sizing provides a Hi-Lo teaching ramp and a practice view. It has its own rules, settings (`blackjack98-bet-sizing-v1`), bankroll, and accuracy. Nothing is shared with Free Play's bankroll or wagers. Switching modes discards the live lesson; saved preferences remain. Game Menu and its resume control preserve the current lesson and feedback.

The defaults are six decks, H17, DAS, no RSA or surrender, 3:2 payout, $10,000 bankroll, half Kelly, a $10 unit, no spread cap, $5 increments, one hand, current-bankroll sizing, and sitting out without a positive edge. An optional spread cap can be enabled with a remembered value of 1–12. Existing preferences that predate the optional cap migrate to having it disabled. Setup and live dialogs use the existing pending OK / Apply / Cancel pattern. Applying changed rules or options clears practice accuracy; changing the configured starting bankroll also restores the live bankroll to that amount.

## Teaching model

The recommendations are **estimates**, not simulator-calibrated optimal bets. The model assumes dealer peek, doubling on any initial two cards, up to four split hands, one card per split Ace, correct basic strategy, and Hi-Lo deviations. It does not add an independent deviation bonus or predict hourly profit or risk of ruin.

`model/betting.ts` starts with an approximate six-deck S17/DAS/no surrender/no RSA house edge of 0.408%. It uses additive approximations for H17 (+0.22 percentage points), no DAS (+0.14), RSA (−0.08), surrender (−0.07 S17 / −0.10 H17), 6:5 (+1.39), and deck count (two decks −0.17 / eight decks +0.02). These adjustments do not model every interaction between rules.

Estimated player edge = −starting house edge + 0.005 × integer true count. The learner supplies no running count; the displayed true count is a given. The ramp covers −2 through +8. Penetration affects count opportunities and is not used to inflate the conditional edge.

The unrounded initial wager **per betting spot** is:

```
Kelly fraction × sizing bankroll × max(player edge, 0)
---------------------------------------------------
         1.3 + (number of spots − 1) × 0.5
```

Variance is fixed at 1.3 and two-hand covariance at 0.5 for this lesson. Rule/count-specific variance and covariance require simulation. Two-hand figures describe simultaneous initial wagers and do not imply a particular change in hourly EV.

Sources:

- [Kelly approximation](https://wizardofodds.com/gambling/kelly-criterion/)
- [Rule effects](https://wizardofodds.com/games/blackjack/rule-variations/)
- [Variance and covariance](https://wizardofodds.com/games/blackjack/variance/)
- [Approximate Hi-Lo edge slope](https://www.blackjackapprenticeship.com/how-true-count-changes-your-edge-in-blackjack/)

## Practical bets and changing bankroll

Wagers round down to $5, $25, or $100 increments. By default, bankroll and edge determine the wager with no spread cap. One unit always means the configured table minimum, so amounts can be fractional units (e.g. $65 is 6.5 units at a $10 table). The unit itself does not limit the bet. If Limit bet spread is explicitly enabled, wagers are capped by table minimum × maximum spread per spot; the lesson explains when this reduces the Kelly wager. The smallest playable amount rounds the minimum _up_ to the chip increment. When Kelly is below minimum defaults to “Sit out”; selecting “Play the table minimum” applies consistently at both unfavorable counts and positive edges with a subminimum Kelly estimate. Positive-edge minimum wagers above Kelly are labeled “Minimum; above Kelly,” with an explanation. Existing saved `negativeCounts` preferences are preserved and govern both cases.

The current bankroll also caps each initial wager at bankroll / (8.5 × number of spots), rounded down. This reserves sufficient funds for four split hands, all doubled, plus a lost half-bet insurance wager at each initial spot. A chip/spread combination with no legal affordable wager produces a zero bet with an explanation. At unfavorable counts, the optional play-through setting uses the smallest playable minimum and explicitly labels its EV cost.

Current-bankroll sizing recalculates the entire ramp as the learner edits the bankroll; there is no Update button. Balances and ±25% changes round to the nearest whole dollar. Clearing the field temporarily retains the last valid balance; leaving an empty or invalid field restores it. Starting-bankroll sizing keeps the original ramp but retains the live affordability cap and explains the increased relative exposure after a loss. The learner can enter a new balance, try ±25%, or restore the starting balance. These are explicit scenarios, not simulated wins/losses or updates from Free Play.

Practice hides the ramp and asks for a rounded initial bet per hand (zero means sit out). One answer is graded per question, followed by the actual calculation and a manual Next count button. The eleven integer counts are traversed in steps of three, so all counts appear before repeating. Bankroll changes invalidate the current answer without inventing a game outcome. New Session restores the starting bankroll and clears accuracy.
