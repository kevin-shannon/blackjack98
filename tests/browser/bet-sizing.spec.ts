import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function openSetup(page: Page) {
  await page.goto('/');
  await page
    .getByRole('region', { name: 'Train', exact: true })
    .getByRole('button', { name: /^BET SIZING / })
    .click();
}

test('setup shows one section at a time and retains edits between steps', async ({
  page,
}) => {
  await openSetup(page);
  const next = page.getByRole('button', { name: 'NEXT', exact: true });
  const bankroll = page.getByLabel('Starting bankroll', { exact: true });
  const surrender = page.getByRole('checkbox', { name: /Late surrender/ });
  await expect(bankroll).toHaveCount(0);
  await surrender.check();
  await next.click();
  await expect(bankroll).toHaveCount(0);
  await page.getByRole('button', { name: 'BACK' }).click();
  await expect(surrender).toBeChecked();
  await next.click();
  await manual(page, '50');
  await expect(surrender).toHaveCount(0);
  await bankroll.fill('5000');
  await page.getByRole('button', { name: 'BACK', exact: true }).click();
  await expect(surrender).toBeChecked();
  await next.click();
  await expect(bankroll).toHaveValue('5000');
});

async function manual(page: Page, percent: string) {
  await page
    .getByRole('button', { name: /Set Kelly manually|Edit risk profile/ })
    .click();
  await page.getByRole('slider', { name: 'Kelly multiplier' }).fill(percent);
  await page.getByRole('button', { name: 'USE PROFILE' }).click();
}
test('survey estimates CRRA and saves the profile using the full modeled edge', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await openSetup(page);
  const click = (name: string | RegExp) =>
    page.getByRole('button', { name, exact: true }).click();
  await click('NEXT');
  const slider = page.getByRole('slider', { name: 'Game B' });
  const games = page.locator('.risk-games');
  await expect(games).toContainText(
    '50% chance of receiving 150% of your prize',
  );
  await expect(games).toContainText(
    '50% chance of receiving 50% of your prize',
  );
  await expect(games).toContainText('Guaranteed 85% of your prize');
  await slider.press('ArrowRight');
  await expect(slider).toHaveValue('86');
  await slider.press('ArrowLeft');
  await expect(slider).toHaveValue('85');
  await slider.press('Home');
  await expect(games).toContainText('Guaranteed 50% of your prize');
  await slider.press('End');
  await expect(games).toContainText('Guaranteed 100% of your prize');
  await slider.fill('75');
  await expect(games).toContainText('Guaranteed 75% of your prize');
  await click('SEE RESULTS');
  const kelly = page.getByRole('slider', { name: 'Kelly multiplier' });
  await expect(kelly).toHaveValue('50');
  await expect(page.locator('.kelly-growth')).toContainText(
    '75.0% of full Kelly',
  );
  await kelly.press('ArrowRight');
  await expect(kelly).toHaveValue('55');
  await expect(page.locator('.kelly-growth')).toContainText(
    '79.8% of full Kelly',
  );
  await kelly.press('Home');
  await expect(page.locator('.kelly-growth')).toContainText(
    'Sit out at every count',
  );
  await expect(page.locator('.survey-score')).toContainText('Risk averse');
  await expect(
    page.getByRole('link', { name: 'Kelly criterion' }),
  ).toHaveAttribute('href', 'https://en.wikipedia.org/wiki/Kelly_criterion');
  await click('Restore result');
  await expect(kelly).toHaveValue('50');
  await click('USE PROFILE');
  await click('NEXT');
  const rounds = page.getByRole('spinbutton', { name: 'Rounds per session' });
  const time = page.getByLabel('Estimated play time');
  await expect(time).toHaveText('≈ 1 hr 40 min');
  await rounds.fill('120');
  await expect(time).toHaveText('≈ 2 hr');
  await rounds.clear();
  await expect(time).toHaveText('—');
  await rounds.fill('30');
  await expect(time).toHaveText('≈ 30 min');
  await rounds.fill('100');
  const limit = page.getByRole('slider', {
    name: /Target max risk of going bust/,
  });
  await expect(limit).toHaveAttribute('aria-valuetext', '1%');
  await limit.press('Home');
  await expect(limit).toHaveAttribute('aria-valuetext', '0.01%');
  await limit.press('ArrowRight');
  await expect(page.locator('output[for="s-session-loss-limit"]')).toHaveText(
    '0.02%',
  );
  await limit.press('ArrowRight');
  await expect(page.locator('output[for="s-session-loss-limit"]')).toHaveText(
    '0.05%',
  );
  await limit.press('End');
  await expect(limit).toHaveAttribute('aria-valuetext', '10%');
  await expect(page.getByLabel(/self-reported confidence/i)).toHaveCount(0);
  await expect(page.locator('.setup-modal .session-summary')).toHaveCount(0);
  await expect(page.getByRole('dialog')).not.toContainText('rounds per hour');
  await click('START BET SIZING');
  await page.getByText('Risk profile & session estimates').click();
  await expect(page.locator('.session-summary')).toContainText(
    'Session recommendation: 50.0% of full Kelly',
  );
  await expect(
    page.getByLabel('Suggested initial bet', { exact: true }),
  ).toHaveText('$30');
  await click('Options');
  await click(/Edit risk profile/);
  await click('Retake survey');
  await expect(slider).toHaveValue('75');
  await click('BACK');
  await click('CANCEL');
  await expect(limit).toHaveAttribute('aria-valuetext', '10%');
});

test('reopening an adjusted profile preserves the survey result and slider choice', async ({
  page,
}) => {
  await openSetup(page);
  const click = (name: string | RegExp) =>
    page.getByRole('button', { name, exact: true }).click();
  await click('NEXT');
  const payout = page.getByRole('slider', { name: 'Game B payout' });
  await payout.fill('84');
  await click('SEE RESULTS');
  const slider = page.getByRole('slider', { name: 'Kelly multiplier' });
  const original = await slider.getAttribute('aria-valuetext');
  await slider.press('End');
  await expect(slider).toHaveAttribute('aria-valuetext', '100% of full Kelly');
  await click('USE PROFILE');
  // Leave before starting the session. The profile should already be saved.
  await openSetup(page);
  await click('NEXT');
  await expect(
    page.getByLabel('Starting bankroll', { exact: true }),
  ).toBeVisible();
  await click(/Edit risk profile/);
  await click('Retake survey');
  await expect(payout).toHaveValue('84');
  await click('BACK');
  await expect(slider).toHaveAttribute('aria-valuetext', '100% of full Kelly');
  await click('Restore result');
  await expect(slider).toHaveAttribute('aria-valuetext', original!);
});
async function setup(page: Page) {
  await openSetup(page);
  await page.getByRole('button', { name: 'NEXT', exact: true }).click();
  const next = page.getByRole('button', { name: 'NEXT', exact: true });
  if (await page.getByRole('slider', { name: 'Game B payout' }).isVisible())
    await manual(page, '50');
  await next.click();
  await page
    .getByRole('button', { name: 'START BET SIZING', exact: true })
    .click();
}

async function choose(page: Page, label: string, value: string) {
  await page.getByRole('combobox', { name: label, exact: true }).click();
  await page.getByRole('option', { name: value, exact: true }).click();
}

for (const width of [320, 1280]) {
  test(`rounded ramp and bankroll resizing work at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await setup(page);
    await expect(
      page.getByLabel('Suggested initial bet', { exact: true }),
    ).toHaveText('$30');
    await expect(page.locator('.bet-ramp tbody tr')).toHaveCount(11);
    await expect(
      page.getByRole('button', { name: 'Update', exact: true }),
    ).toHaveCount(0);
    await page.getByLabel('Try a bankroll change').fill('5000');
    await expect(page.getByLabel('Current bankroll amount')).toHaveText(
      '$5,000',
    );
    await expect(
      page.getByLabel('Suggested initial bet', { exact: true }),
    ).toHaveText('$15');
    await page.getByRole('button', { name: 'Options', exact: true }).click();
    await choose(page, 'Size bets using', 'Starting bankroll (fixed ramp)');
    await page.getByRole('button', { name: 'OK', exact: true }).click();
    await expect(
      page.getByLabel('Suggested initial bet', { exact: true }),
    ).toHaveText('$30');
    await expect(
      page.getByRole('status', { name: 'Bankroll sizing notice' }),
    ).toContainText('larger share');
    await page
      .getByRole('button', { name: 'Restore start', exact: true })
      .click();
    await expect(page.getByLabel('Current bankroll amount')).toHaveText(
      '$10,000',
    );
    await page.screenshot({
      path: testInfo.outputPath('bet-sizing-ramp.png'),
      fullPage: true,
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page
      .getByRole('button', { name: 'Show true count +8', exact: true })
      .click();
    await expect(
      page.getByLabel('Suggested initial bet', { exact: true }),
    ).toHaveText('$125');
    await expect(page.locator('.bet-reason')).toHaveText('Rounded down');
    await expect(page.locator('.bet-math')).toContainText('No spread cap');
  });

  test(`practice grades playable bets and resumes from the menu at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await setup(page);
    await page.getByRole('button', { name: 'Practice', exact: true }).click();
    await expect(page.locator('.bet-ramp')).toHaveCount(0);
    await expect(
      page.getByLabel('Suggested initial bet', { exact: true }),
    ).toHaveCount(0);
    await page
      .getByLabel('Your initial bet ($)', { exact: true })
      .fill('66.50');
    // Whole-dollar answer field rejects fractional wagers through native validation.
    await page.getByLabel('Your initial bet ($)', { exact: true }).fill('35');
    await page.getByRole('button', { name: 'Check bet', exact: true }).click();
    await expect(
      page.getByRole('status', { name: 'Bet sizing feedback' }),
    ).toContainText('Review this bet. $30.');
    await page.getByRole('button', { name: 'Game Menu', exact: true }).click();
    await page
      .getByRole('button', { name: 'Resume game', exact: true })
      .click();
    await expect(
      page.getByRole('status', { name: 'Bet sizing feedback' }),
    ).toContainText('Review this bet. $30.');
    await page.getByRole('button', { name: 'Next count', exact: true }).click();
    await expect(page.getByLabel('Selected true count')).toHaveText('+6');
    await page.getByLabel('Your initial bet ($)', { exact: true }).fill('90');
    await page.getByRole('button', { name: 'Check bet', exact: true }).click();
    await expect(
      page.getByRole('status', { name: 'Bet sizing feedback' }),
    ).toContainText('Correct! $90.');
    await expect(page.locator('.strategy-session-stats')).toContainText(
      'CORRECT 1 / 2',
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  });
}

test('rules, two hands, chip increments, drafts, and saved preferences stay separate from Free Play', async ({
  page,
}) => {
  await setup(page);
  await page.getByRole('button', { name: 'Options', exact: true }).click();
  await manual(page, '100');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(
    page.getByLabel('Suggested initial bet', { exact: true }),
  ).toHaveText('$30');
  await page.getByRole('button', { name: 'Options', exact: true }).click();
  await manual(page, '100');
  await choose(page, 'Hands per round', '2 hands');
  await choose(page, 'Round bets down to', '$25 chips');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Apply', exact: true }),
  ).toBeDisabled();
  await page.getByRole('button', { name: 'OK', exact: true }).click();
  await expect(
    page.getByLabel('Suggested initial bet', { exact: true }),
  ).toHaveText('$25');
  await expect(page.locator('.bet-suggestion-detail')).toContainText(
    '$50 total',
  );
  await page.getByRole('button', { name: 'Table Rules', exact: true }).click();
  await choose(page, 'Blackjack payout', '6:5');
  await page.getByRole('button', { name: 'OK', exact: true }).click();
  await expect(
    page.getByLabel('Suggested initial bet', { exact: true }),
  ).toHaveText('Sit out');
  await page.getByRole('button', { name: 'Game Menu', exact: true }).click();
  await page.getByRole('button', { name: /^FREE PLAY / }).click();
  await expect(
    page.getByRole('combobox', { name: 'Blackjack payout', exact: true }),
  ).toHaveText('3:2');
  await page.reload();
  await page.getByRole('button', { name: /^BET SIZING / }).click();
  await expect(
    page.getByRole('combobox', { name: 'Blackjack payout', exact: true }),
  ).toHaveText('6:5');
  await page.getByRole('button', { name: 'NEXT', exact: true }).click();
  await expect(
    page.getByRole('button', { name: /Edit risk profile/ }),
  ).toContainText('100% Kelly');
  await expect(
    page.getByRole('combobox', { name: 'Hands per round', exact: true }),
  ).toHaveText('2 hands');
});

test('zero bankroll sits out and a new session restores funds', async ({
  page,
}) => {
  await setup(page);
  const bankrollInput = page.getByLabel('Try a bankroll change');
  await bankrollInput.fill('10001');
  await page.getByRole('button', { name: '−25%', exact: true }).click();
  await expect(page.getByLabel('Current bankroll amount')).toHaveText('$7,501');
  await expect(bankrollInput).toHaveValue('7501');
  await page.getByRole('button', { name: '+25%', exact: true }).click();
  await expect(page.getByLabel('Current bankroll amount')).toHaveText('$9,376');
  await bankrollInput.fill('5000.6');
  await expect(page.getByLabel('Current bankroll amount')).toHaveText('$5,001');
  await bankrollInput.fill('');
  await expect(page.getByLabel('Current bankroll amount')).toHaveText('$5,001');
  await bankrollInput.blur();
  await expect(bankrollInput).toHaveValue('5001');
  await page.getByLabel('Try a bankroll change').fill('0');
  await expect(
    page.getByLabel('Suggested initial bet', { exact: true }),
  ).toHaveText('Sit out');
  await expect(page.locator('.bet-reason')).toHaveText(
    'Limits / reserve too small',
  );
  await page.getByRole('button', { name: 'New Session', exact: true }).click();
  await page.getByRole('button', { name: 'OK', exact: true }).click();
  await expect(page.getByLabel('Current bankroll amount')).toHaveText(
    '$10,000',
  );
});

test('a $5 unit does not cap Kelly bets and the spread limit is explicitly optional', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'blackjack98-bet-sizing-v1',
      JSON.stringify({
        options: {
          startingBankroll: 10000,
          minBet: 5,
          maxSpread: 12,
          kelly: 1,
        },
      }),
    );
  });
  await setup(page);
  await expect(
    page.getByLabel('Suggested initial bet', { exact: true }),
  ).toHaveText('$65');
  await expect(page.locator('.bet-suggestion-detail')).toContainText('13u');
  await page
    .getByRole('button', { name: 'Show true count +8', exact: true })
    .click();
  await expect(
    page.getByLabel('Suggested initial bet', { exact: true }),
  ).toHaveText('$255');
  await page.getByRole('button', { name: 'Options', exact: true }).click();
  await expect(
    page.getByRole('checkbox', { name: /^Limit bet spread/ }),
  ).not.toBeChecked();
  await expect(
    page.getByLabel('Maximum spread (1 to ...)', { exact: true }),
  ).toHaveCount(0);
  await page.getByRole('checkbox', { name: /^Limit bet spread/ }).check();
  await expect(
    page.getByLabel('Maximum spread (1 to ...)', { exact: true }),
  ).toHaveValue('12');
  await page.getByRole('button', { name: 'OK', exact: true }).click();
  await expect(
    page.getByLabel('Suggested initial bet', { exact: true }),
  ).toHaveText('$60');
  await expect(page.locator('.bet-reason')).toHaveText('Spread limit');
  await expect(page.locator('.bet-explanation')).toContainText(
    'optional spread cap reduces the Kelly wager',
  );
  await page.getByRole('button', { name: 'Options', exact: true }).click();
  await page.getByRole('checkbox', { name: /^Limit bet spread/ }).uncheck();
  await page.getByRole('button', { name: 'OK', exact: true }).click();
  await expect(
    page.getByLabel('Suggested initial bet', { exact: true }),
  ).toHaveText('$255');
});

test('play-through uses the minimum at small positive edges and distinguishes bets above Kelly', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'blackjack98-bet-sizing-v1',
      JSON.stringify({
        options: {
          kelly: 1,
          minBet: 10,
          increment: 5,
          negativeCounts: 'minimum',
        },
      }),
    );
  });
  await setup(page);
  await page.getByLabel('Try a bankroll change').fill('1780');
  await page
    .getByRole('button', { name: 'Show true count 0', exact: true })
    .click();
  await expect(
    page.getByLabel('Suggested initial bet', { exact: true }),
  ).toHaveText('$10');
  await expect(page.locator('.bet-reason')).toHaveText('Minimum; negative EV');
  await page
    .getByRole('button', { name: 'Show true count +2', exact: true })
    .click();
  await expect(
    page.getByLabel('Suggested initial bet', { exact: true }),
  ).toHaveText('$10');
  await expect(page.locator('.bet-reason')).toHaveText('Minimum; above Kelly');
  await expect(page.locator('.bet-math')).toContainText('Table minimum: $10');
  await expect(page.locator('.bet-explanation')).toContainText(
    'above the $5.09 Kelly estimate',
  );
  await page.getByRole('button', { name: 'Practice', exact: true }).click();
  await page.getByLabel('Your initial bet ($)', { exact: true }).fill('10');
  await page.getByRole('button', { name: 'Check bet', exact: true }).click();
  await expect(
    page.getByRole('status', { name: 'Bet sizing feedback' }),
  ).toContainText('Correct! $10.');
  await page.getByRole('button', { name: 'Bet ramp', exact: true }).click();
  await page.getByRole('button', { name: 'Options', exact: true }).click();
  await choose(page, 'When Kelly is below minimum', 'Sit out');
  await page.getByRole('button', { name: 'OK', exact: true }).click();
  await expect(
    page.getByLabel('Suggested initial bet', { exact: true }),
  ).toHaveText('Sit out');
  await expect(page.locator('.bet-reason')).toHaveText(
    'Kelly bet below minimum',
  );
});
