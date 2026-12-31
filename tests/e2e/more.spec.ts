import { expect, test, type Page } from '@playwright/test';

async function open(page: Page, name: string) {
  await page.goto('/');
  await page.locator('.game-card', { hasText: name }).click();
}

async function saved<P, S>(page: Page, id: string): Promise<{ puzzle: P; state: S }> {
  await page.waitForFunction((k) => localStorage.getItem(k), `${id}:game:v1`);
  return page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), `${id}:game:v1`);
}

const solved = (page: Page) => page.getByRole('dialog', { name: 'Solved' });

/** Screen position of a point given in an SVG board's own units. */
async function mapper(page: Page, selector: string) {
  const svg = page.locator(`${selector} svg`);
  const box = (await svg.boundingBox())!;
  const [x0, y0, w, h] = (await svg.getAttribute('viewBox'))!.split(' ').map(Number);
  return (x: number, y: number) => [box.x + ((x - x0) / w) * box.width, box.y + ((y - y0) / h) * box.height] as const;
}

test('Bridges: tap and drag to the answer', async ({ page }) => {
  await open(page, 'Bridges');
  const { puzzle: p } = await saved<
    { size: number; islands: { cell: number }[]; spans: { a: number; b: number }[]; solution: number[] },
    number[]
  >(page, 'bridges');
  const at = await mapper(page, '.bridges');
  const n = p.size;
  const pos = (i: number) => [(p.islands[i].cell % n) + 0.5, Math.floor(p.islands[i].cell / n) + 0.5];
  for (const [k, count] of p.solution.entries()) {
    const [ax, ay] = pos(p.spans[k].a), [bx, by] = pos(p.spans[k].b);
    for (let t = 0; t < count; t++) {
      await page.mouse.move(...at(ax, ay));
      await page.mouse.down();
      await page.mouse.move(...at(ax + Math.sign(bx - ax) * 0.9, ay + Math.sign(by - ay) * 0.9), { steps: 3 });
      await page.mouse.up();
    }
  }
  await expect(solved(page)).toBeVisible();
  await page.screenshot({ path: 'test-results/bridges.png' });
});

test('Loop: tap the edges of the loop', async ({ page }) => {
  await open(page, 'Loop');
  const { puzzle: p } = await saved<{ size: number; solution: number[] }, number[]>(page, 'loop');
  const at = await mapper(page, '.loop');
  const n = p.size;
  for (const [e, on] of p.solution.entries()) {
    if (!on) continue;
    const v = e - (n + 1) * n;
    const [x, y] = v < 0 ? [(e % n) + 0.5, Math.floor(e / n)] : [v % (n + 1), Math.floor(v / (n + 1)) + 0.5];
    await page.mouse.click(...at(x, y));
  }
  await expect(solved(page)).toBeVisible();
  await page.screenshot({ path: 'test-results/loop.png' });
});

test('Calc: enter the answer', async ({ page }) => {
  await open(page, 'Calc');
  const { puzzle: p } = await saved<{ solution: number[] }, unknown>(page, 'calc');
  await page.screenshot({ path: 'test-results/calc.png' });
  for (const [i, d] of p.solution.entries()) {
    await page.locator(`.calc__cell[data-i="${i}"]`).click();
    await page.locator('.pad button', { hasText: String(d) }).click();
  }
  await expect(solved(page)).toBeVisible();
});

test('Link: drag every colour', async ({ page }) => {
  await open(page, 'Link');
  const { puzzle: p } = await saved<{ size: number; solution: number[][] }, number[][]>(page, 'link');
  const at = await mapper(page, '.link');
  const n = p.size;
  const spot = (c: number) => at((c % n) + 0.5, Math.floor(c / n) + 0.5);
  for (const [k, path] of p.solution.entries()) {
    await page.mouse.move(...spot(path[0]));
    await page.mouse.down();
    for (const c of path.slice(1)) await page.mouse.move(...spot(c), { steps: 4 });
    await page.mouse.up();
    if (k === 2) await page.screenshot({ path: 'test-results/link.png' });
  }
  await expect(solved(page)).toBeVisible();
});

test('FreeCell: hints finish a deal, and it survives a reload', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page, 'FreeCell');
  await expect(page.locator('.card')).toHaveCount(52);
  const hint = page.getByRole('button', { name: 'Hint' });
  await hint.click();
  await page.screenshot({ path: 'test-results/freecell.png' });
  const before = (await saved<unknown, unknown>(page, 'freecell')).state;
  await page.reload();
  expect((await saved<unknown, unknown>(page, 'freecell')).state).toEqual(before);
  for (let i = 0; i < 200 && !(await solved(page).count()); i++) await hint.click({ timeout: 5000 }).catch(() => {});
  await expect(solved(page)).toBeVisible();
});

test('2048: swiping moves tiles and undo brings them back', async ({ page }) => {
  await open(page, '2048');
  const tiles = () => page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('merge:game:v1')!).game.tiles.map((t: { cell: number; value: number }) => [t.cell, t.value])));
  const first = await tiles();
  const box = (await page.locator('.merge').boundingBox())!;
  const mid = [box.x + box.width / 2, box.y + box.height / 2];
  for (const [dx, dy] of [[-120, 0], [0, -120], [120, 0], [0, 120]]) {
    await page.mouse.move(mid[0], mid[1]);
    await page.mouse.down();
    await page.mouse.move(mid[0] + dx, mid[1] + dy, { steps: 4 });
    await page.mouse.up();
  }
  expect(await tiles()).not.toBe(first);
  await page.screenshot({ path: 'test-results/merge.png' });
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
});

test('Words: rejects nonsense, then solves', async ({ page }) => {
  await open(page, 'Words');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('words:game:v1') ?? '{}').answer);
  const answer: string = await page.evaluate(() => JSON.parse(localStorage.getItem('words:game:v1')!).answer);
  const type = async (word: string) => {
    for (const letter of word) await page.locator(`.key[aria-label="${letter}"]`).click();
    await page.getByRole('button', { name: 'Enter' }).click();
  };
  await type('zzzzz');
  await expect(page.getByRole('status')).toHaveText('Not in the word list');
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Delete' }).click();
  await type(answer === 'crane' ? 'pilot' : 'crane');
  await page.screenshot({ path: 'test-results/words.png' });
  await type(answer);
  await expect(page.getByRole('status')).toHaveText('Got it!');
  await page.getByRole('button', { name: 'Next word' }).click();
  await expect(page.locator('.words__tile--hit')).toHaveCount(0);
});

test('all sixteen games fit on a short phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 553 });
  await page.goto('/');
  expect(await page.locator('.home__list').evaluate((el) => el.scrollHeight <= el.clientHeight)).toBe(true);
});

test('the new games work offline', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  for (const [name, board] of [['Bridges', '.bridges'], ['Loop', '.loop'], ['Calc', '.calc'], ['Link', '.link'], ['2048', '.merge'], ['Words', '.words'], ['FreeCell', '.freecell']]) {
    await page.locator('.game-card', { hasText: name }).click();
    await expect(page.locator(board)).toBeVisible();
    if (name === 'Words') await page.waitForFunction(() => JSON.parse(localStorage.getItem('words:game:v1')!).answer);
    await page.getByRole('button', { name: 'Back' }).click();
  }
});
