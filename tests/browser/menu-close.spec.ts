import { expect, test } from '@playwright/test';

for (const width of [320, 1280]) {
  test(`main menu title-bar X resumes the current review at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript(() => {
      Math.random = () => 0.4;
    });
    await page.goto('/');
    const close = page.getByRole('button', {
      name: 'Resume game',
      exact: true,
    });
    await expect(close).toHaveCount(0);
    await page.getByRole('button', { name: /^BASIC STRATEGY / }).click();
    await page.getByRole('button', { name: 'START BASIC STRATEGY' }).click();
    await page.getByRole('button', { name: 'Hit', exact: true }).click();
    const review = page.getByRole('region', {
      name: 'Explanation',
      exact: true,
    });
    await expect(review).toBeVisible();
    const stats = await page.locator('.strategy-session-stats').innerText();
    const round = await page.getByLabel('Current round').innerText();
    await page.getByRole('button', { name: 'Game Menu', exact: true }).click();
    const menu = page.getByRole('dialog', {
      name: 'Blackjack 98 — Main Menu',
      exact: true,
    });
    await expect(menu).toBeFocused();
    await expect(menu).not.toContainText('RESUME GAME');
    await expect(close).toHaveCount(1);
    const menuRect = await menu.boundingBox();
    const closeRect = await close.boundingBox();
    expect(menuRect).not.toBeNull();
    expect(closeRect).not.toBeNull();
    expect(closeRect!.y - menuRect!.y).toBeLessThan(10);
    expect(
      menuRect!.x + menuRect!.width - closeRect!.x - closeRect!.width,
    ).toBeLessThan(10);
    await page.screenshot({
      path: testInfo.outputPath('menu-close.png'),
      fullPage: true,
    });
    await close.click();
    await expect(menu).toHaveCount(0);
    await expect(review).toBeVisible();
    await expect(page.locator('.strategy-session-stats')).toHaveText(stats);
    await expect(page.getByLabel('Current round')).toHaveText(round);
    await page.getByRole('button', { name: 'Game Menu', exact: true }).click();
    await menu.press('Tab');
    await expect(close).toBeFocused();
    await close.press('Shift+Tab');
    await expect(
      menu.getByRole('button', { name: /^FREE PLAY / }),
    ).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(review).toBeVisible();
    await expect(page.locator('.strategy-session-stats')).toHaveText(stats);
  });
}
