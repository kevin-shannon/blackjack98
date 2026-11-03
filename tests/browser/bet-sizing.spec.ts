import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function setup(page: Page) {
  await page.goto('/');
  await page
    .getByRole('region', { name: 'Train', exact: true })
    .getByRole('button', { name: /^BET SIZING / })
    .click();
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
  await choose(page, 'Kelly fraction', 'Full Kelly');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(
    page.getByLabel('Suggested initial bet', { exact: true }),
  ).toHaveText('$30');
  await page.getByRole('button', { name: 'Options', exact: true }).click();
  await choose(page, 'Kelly fraction', 'Full Kelly');
  await choose(page, 'Hands per round', 'Two equal hands');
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
  await expect(
    page.getByRole('combobox', { name: 'Kelly fraction', exact: true }),
  ).toHaveText('Full Kelly');
  await expect(
    page.getByRole('combobox', { name: 'Hands per round', exact: true }),
  ).toHaveText('Two equal hands');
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
