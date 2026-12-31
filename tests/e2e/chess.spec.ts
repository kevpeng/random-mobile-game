import { expect, test } from '@playwright/test';

/** A short hand-made puzzle, saved as the game in progress. */
const PUZZLE = ['test', '6k1/5ppp/8/8/8/8/r4PPP/1R4K1 b - - 0 1', 'a2c2 b1b8 c2c8 b8c8', 600, 1];

test('chess: wrong move, hint, solve, then a bundled puzzle offline', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate((puzzle) => {
    localStorage.setItem(
      'chess:game:v1',
      JSON.stringify({ level: 'easy', puzzle, ply: 0, mate: null, clean: true, streak: 0, solvedCount: 0, seen: [] }),
    );
  }, PUZZLE);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await page.locator('.game-card', { hasText: 'Chess' }).click();

  const sq = (s: string) => page.locator(`[data-square="${s}"]`);
  const status = page.getByRole('status');
  await expect(status).toHaveText('White to move and mate');
  await sq('g1').click();
  await sq('f1').click();
  await expect(status).toContainText('Not that one');
  await expect(status).toHaveText('White to move and mate');
  await page.getByRole('button', { name: 'Hint' }).click();
  await sq('b1').click();
  await sq('b8').click();
  await expect(page.locator('.chess__piece[data-at="c8"]')).toBeVisible();
  await expect(status).toHaveText('White to move and mate');
  // The last move is dragged.
  const middle = async (s: string) => {
    const b = (await sq(s).boundingBox())!;
    return [b.x + b.width / 2, b.y + b.height / 2] as const;
  };
  await page.mouse.move(...(await middle('b8')));
  await page.mouse.down();
  await page.mouse.move(...(await middle('c8')), { steps: 8 });
  await expect(page.locator('.chess__piece--held')).toHaveCount(1);
  await page.mouse.up();
  await expect(status).toContainText('Solved');

  await page.getByRole('button', { name: 'Next' }).click();
  await expect(status).toContainText('to move');
  await expect(page.locator('.chess__meta')).toContainText('Rating');
  await page.screenshot({ path: 'test-results/chess.png' });
});
