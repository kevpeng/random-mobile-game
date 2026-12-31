/**
 * Minesweeper on boards that never need a guess: each one starts with an opening
 * already cleared and can be finished by logic from there.
 */
import { mulberry32, shuffle } from '../../shared/rng';

export type MinesLevel = 'easy' | 'medium' | 'hard';

export const MINE_LEVELS: Record<MinesLevel, { width: number; height: number; mines: number }> = {
  easy: { width: 8, height: 10, mines: 12 },
  medium: { width: 9, height: 13, mines: 22 },
  hard: { width: 10, height: 15, mines: 34 },
};

export interface MinesPuzzle {
  level: MinesLevel;
  width: number;
  height: number;
  mines: number[];
  /** The safe square the board opens from. */
  start: number;
}

export function around(width: number, height: number, i: number): number[] {
  const r = Math.floor(i / width), c = i % width;
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      const rr = r + dr, cc = c + dc;
      if ((dr || dc) && rr >= 0 && rr < height && cc >= 0 && cc < width) out.push(rr * width + cc);
    }
  }
  return out;
}

type Board = Pick<MinesPuzzle, 'width' | 'height' | 'mines'>;

export const numberAt = (p: Board, i: number, mines = new Set(p.mines)): number =>
  around(p.width, p.height, i).filter((j) => mines.has(j)).length;

/** Opens a safe square, and everything around it while the numbers are zero. */
export function flood(p: Board, open: Set<number>, from: number): void {
  const mines = new Set(p.mines);
  const stack = [from];
  while (stack.length) {
    const i = stack.pop()!;
    if (open.has(i) || mines.has(i)) continue;
    open.add(i);
    if (!numberAt(p, i, mines)) stack.push(...around(p.width, p.height, i));
  }
}

/** True if the board can be cleared from `start` without ever guessing. */
export function solvable(p: Board, start: number): boolean {
  const total = p.width * p.height;
  const mines = new Set(p.mines);
  const open = new Set<number>();
  const flagged = new Set<number>();
  flood(p, open, start);
  while (open.size < total - mines.size) {
    // Each open number says: this many mines among these unknown squares.
    const facts: { cells: number[]; count: number }[] = [];
    for (const i of open) {
      const near = around(p.width, p.height, i);
      const cells = near.filter((j) => !open.has(j) && !flagged.has(j));
      if (cells.length) facts.push({ cells, count: numberAt(p, i, mines) - near.filter((j) => flagged.has(j)).length });
    }
    // And the mine counter covers the whole board.
    const unknown = Array.from({ length: total }, (_, i) => i).filter((i) => !open.has(i) && !flagged.has(i));
    facts.push({ cells: unknown, count: mines.size - flagged.size });

    const safe = new Set<number>(), mine = new Set<number>();
    const conclude = (cells: number[], count: number) => {
      if (count === 0) cells.forEach((c) => safe.add(c));
      else if (count === cells.length) cells.forEach((c) => mine.add(c));
    };
    for (const a of facts) {
      conclude(a.cells, a.count);
      // When one group contains another, the difference is its own fact.
      const inA = new Set(a.cells);
      for (const b of facts) {
        if (b.cells.length >= a.cells.length || !b.cells.every((c) => inA.has(c))) continue;
        const rest = new Set(b.cells);
        conclude(a.cells.filter((c) => !rest.has(c)), a.count - b.count);
      }
    }
    if (!safe.size && !mine.size) return false;
    mine.forEach((c) => flagged.add(c));
    safe.forEach((c) => flood(p, open, c));
  }
  return true;
}

export function generateMines(level: MinesLevel, seed: number): MinesPuzzle {
  const rand = mulberry32(seed);
  const { width, height, mines: count } = MINE_LEVELS[level];
  for (;;) {
    const start = Math.floor(rand() * width * height);
    const clear = new Set([start, ...around(width, height, start)]);
    const spots = Array.from({ length: width * height }, (_, i) => i).filter((i) => !clear.has(i));
    const mines = shuffle(spots, rand).slice(0, count);
    if (solvable({ width, height, mines }, start)) return { level, width, height, mines, start };
  }
}
