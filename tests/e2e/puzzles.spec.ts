import { expect, test, type Page } from '@playwright/test';

async function saved<P, S>(page: Page, id: string): Promise<{ puzzle: P; state: S }> {
  await page.waitForFunction((k) => localStorage.getItem(k), `${id}:game:v1`);
  return page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), `${id}:game:v1`);
}

async function open(page: Page, name: string) {
  await page.goto('/');
  await page.locator('.game-card', { hasText: name }).click();
}

const solved = (page: Page) => page.getByRole('dialog', { name: 'Solved' });

test('home lists every game', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.game-card')).toHaveCount(16);
  await page.screenshot({ path: 'test-results/home.png' });
  // All sixteen fit on a phone without scrolling.
  expect(await page.locator('.home__list').evaluate((el) => el.scrollHeight <= el.clientHeight)).toBe(true);
});

test('Duo: tap to solve, undo, hint', async ({ page }) => {
  await open(page, 'Duo');
  const { puzzle } = await saved<{ givens: number[]; solution: number[] }, number[]>(page, 'duo');
  const empty = puzzle.givens.flatMap((v, i) => (v ? [] : [i]));
  const cell = (i: number) => page.locator(`.duo__cell[data-i="${i}"]`);
  await page.getByRole('button', { name: 'Hint' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.screenshot({ path: 'test-results/duo.png' });
  for (const i of empty) {
    for (let t = 0; t < puzzle.solution[i]; t++) await cell(i).click();
  }
  await expect(solved(page)).toBeVisible();
});

test('Trail: drag the whole path, and it survives a reload', async ({ page }) => {
  await open(page, 'Trail');
  const { puzzle } = await saved<{ size: number; solution: number[] }, number[]>(page, 'trail');
  const box = (await page.locator('.trail').boundingBox())!;
  const n = puzzle.size;
  const at = (i: number) => [
    box.x + (((i % n) + 0.5) * box.width) / n,
    box.y + ((Math.floor(i / n) + 0.5) * box.height) / n,
  ] as const;
  const drag = async (cells: number[]) => {
    await page.mouse.move(...at(cells[0]));
    await page.mouse.down();
    for (const i of cells.slice(1)) await page.mouse.move(...at(i), { steps: 3 });
    await page.mouse.up();
  };
  const half = Math.floor(puzzle.solution.length / 2);
  await drag(puzzle.solution.slice(0, half));
  await page.screenshot({ path: 'test-results/trail.png' });
  await page.reload();
  expect((await saved<unknown, number[]>(page, 'trail')).state).toEqual(puzzle.solution.slice(0, half));
  await drag(puzzle.solution.slice(half - 1));
  await expect(solved(page)).toBeVisible();
});

test('Sudoku: notes, hint and solving a mini', async ({ page }) => {
  await open(page, 'Sudoku');
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.locator('.size', { hasText: 'Mini' }).click();
  await expect(page.locator('.sudoku__cell')).toHaveCount(36);
  await expect.poll(async () => (await saved<{ level: string }, unknown>(page, 'sudoku')).puzzle.level).toBe('mini');
  const { puzzle } = await saved<{ givens: number[]; solution: number[] }, unknown>(page, 'sudoku');
  const empty = puzzle.givens.flatMap((v, i) => (v ? [] : [i]));
  const cell = (i: number) => page.locator(`.sudoku__cell[data-i="${i}"]`);
  const key = (d: number) => page.locator('.pad button', { hasText: String(d) });
  await cell(empty[0]).click();
  await page.getByRole('button', { name: 'Notes' }).click();
  await key(1).click();
  await key(2).click();
  await expect(cell(empty[0]).locator('.sudoku__notes')).toHaveText('12');
  await page.screenshot({ path: 'test-results/sudoku.png' });
  await page.getByRole('button', { name: 'Notes on' }).click();
  await page.getByRole('button', { name: 'Hint' }).click();
  for (const i of empty.slice(1)) {
    await cell(i).click();
    await key(puzzle.solution[i]).click();
  }
  await expect(solved(page)).toBeVisible();
});

test('the new games work offline, puzzle generation included', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  for (const [name, board] of [['Duo', '.duo'], ['Trail', '.trail'], ['Sudoku', '.sudoku'], ['Nonogram', '.nono'], ['Mines', '.mines']]) {
    await page.locator('.game-card', { hasText: name }).click();
    await expect(page.locator(board)).toBeVisible();
    await page.getByRole('button', { name: 'Back' }).click();
  }
});

test('Nonogram: drag and tap to the picture', async ({ page }) => {
  await open(page, 'Nonogram');
  const { puzzle } = await saved<{ size: number; solution: number[] }, number[]>(page, 'nonogram');
  await page.screenshot({ path: 'test-results/nonogram.png' });
  const cell = (i: number) => page.locator(`.nono__cell[data-i="${i}"]`);
  // Taps cycle empty → ✕ → shaded → empty.
  await cell(0).click();
  await expect(cell(0).locator('.cross')).toHaveCount(1);
  await cell(0).click();
  await expect(cell(0)).toHaveClass(/--fill/);
  await cell(0).click();
  await expect(cell(0)).not.toHaveClass(/--fill/);
  for (const [i, v] of puzzle.solution.entries()) {
    if (!v) continue;
    await cell(i).click();
    await cell(i).click();
  }
  await expect(solved(page)).toBeVisible();
});

test('Mines: flag, boom, undo and clear the board', async ({ page }) => {
  await open(page, 'Mines');
  const { puzzle } = await saved<{ width: number; height: number; mines: number[] }, unknown>(page, 'mines');
  const cell = (i: number) => page.locator(`.mines__cell[data-i="${i}"]`);
  await page.getByRole('button', { name: 'Dig' }).click();
  await cell(puzzle.mines[0]).click();
  await expect(cell(puzzle.mines[0]).locator('.flag')).toHaveCount(1);
  await page.getByRole('button', { name: 'Flag' }).click();
  await cell(puzzle.mines[1]).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/mines.png' });
  for (let i = 0; i < puzzle.width * puzzle.height; i++) {
    if (puzzle.mines.includes(i) || (await solved(page).count())) continue;
    const cls = await cell(i).getAttribute('class');
    if (!cls!.includes('--open')) await cell(i).click();
  }
  await expect(solved(page)).toBeVisible();
});

test('every game has a how-to behind "?"', async ({ page }) => {
  await page.goto('/');
  for (const name of ['Queens', 'Sort', 'Duo', 'Trail', 'Sudoku', 'Nonogram', 'Mines', 'Chess', 'Bridges', 'Loop', 'Calc', 'Link', '2048', 'Words', 'FreeCell', 'Mob']) {
    await page.locator('.game-card', { hasText: name }).click();
    await page.getByRole('button', { name: 'How to play' }).click();
    const card = page.getByRole('dialog', { name: 'How to play' });
    await expect(card.locator('li').first()).toBeVisible();
    await card.getByRole('button', { name: 'Got it' }).click();
    await expect(card).toHaveCount(0);
    await page.getByRole('button', { name: 'Back' }).click();
  }
});
