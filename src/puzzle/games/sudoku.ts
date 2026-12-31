import { mulberry32, shuffle } from '../../shared/rng';

export type SudokuLevel = 'mini' | 'easy' | 'medium' | 'hard';

export interface SudokuPuzzle {
  level: SudokuLevel;
  size: number;
  boxW: number;
  boxH: number;
  givens: number[];
  solution: number[];
}

/** `singles`: solvable by filling cells with only one possible digit or place. */
export const LEVELS: Record<SudokuLevel, { size: number; boxW: number; boxH: number; keep: number; singles: boolean }> = {
  mini: { size: 6, boxW: 3, boxH: 2, keep: 14, singles: true },
  easy: { size: 9, boxW: 3, boxH: 3, keep: 40, singles: true },
  medium: { size: 9, boxW: 3, boxH: 3, keep: 30, singles: true },
  hard: { size: 9, boxW: 3, boxH: 3, keep: 22, singles: false },
};

export interface Shape {
  size: number;
  boxW: number;
  boxH: number;
}

/** The rows, columns and boxes. */
export function units({ size, boxW, boxH }: Shape): number[][] {
  const out: number[][] = [];
  for (let u = 0; u < size; u++) {
    out.push(Array.from({ length: size }, (_, i) => u * size + i));
    out.push(Array.from({ length: size }, (_, i) => i * size + u));
    const top = Math.floor(u / (size / boxW)) * boxH, left = (u % (size / boxW)) * boxW;
    out.push(Array.from({ length: size }, (_, i) => (top + Math.floor(i / boxW)) * size + left + (i % boxW)));
  }
  return out;
}

export function peersOf(shape: Shape): number[][] {
  const all = units(shape);
  return Array.from({ length: shape.size ** 2 }, (_, i) => [
    ...new Set(all.filter((u) => u.includes(i)).flat().filter((j) => j !== i)),
  ]);
}

const bitCount = (m: number) => {
  let n = 0;
  for (; m; m &= m - 1) n++;
  return n;
};

const candidates = (grid: number[], peers: number[], size: number) => {
  let mask = (1 << size) - 1;
  for (const j of peers) if (grid[j]) mask &= ~(1 << (grid[j] - 1));
  return mask;
};

/** Counts solutions up to `limit`, leaving the first one found in `out`. */
function search(grid: number[], peers: number[][], size: number, limit: number, rand?: () => number, out?: number[]): number {
  let best = -1, bestMask = 0, bestCount = 99;
  for (let i = 0; i < grid.length && bestCount > 1; i++) {
    if (grid[i]) continue;
    const mask = candidates(grid, peers[i], size);
    const count = bitCount(mask);
    if (!count) return 0;
    if (count < bestCount) [best, bestMask, bestCount] = [i, mask, count];
  }
  if (best < 0) {
    if (out && !out.length) out.push(...grid);
    return 1;
  }
  const digits = Array.from({ length: size }, (_, d) => d + 1).filter((d) => bestMask & (1 << (d - 1)));
  if (rand) shuffle(digits, rand);
  let found = 0;
  for (const d of digits) {
    grid[best] = d;
    found += search(grid, peers, size, limit - found, rand, out);
    if (found >= limit) break;
  }
  grid[best] = 0;
  return found;
}

export function countSolutions(shape: Shape, givens: number[], limit = 2): number {
  return search(givens.slice(), peersOf(shape), shape.size, limit);
}

export function solvableBySingles(shape: Shape, givens: number[]): boolean {
  const peers = peersOf(shape);
  const all = units(shape);
  const grid = givens.slice();
  for (let changed = true; changed; ) {
    changed = false;
    grid.forEach((v, i) => {
      if (v) return;
      const mask = candidates(grid, peers[i], shape.size);
      if (bitCount(mask) === 1) {
        grid[i] = 32 - Math.clz32(mask);
        changed = true;
      }
    });
    for (const unit of all) {
      for (let d = 1; d <= shape.size; d++) {
        if (unit.some((i) => grid[i] === d)) continue;
        const spots = unit.filter((i) => !grid[i] && candidates(grid, peers[i], shape.size) & (1 << (d - 1)));
        if (spots.length === 1) {
          grid[spots[0]] = d;
          changed = true;
        }
      }
    }
  }
  return grid.every(Boolean);
}

export function generateSudoku(level: SudokuLevel, seed: number): SudokuPuzzle {
  const rand = mulberry32(seed);
  const { size, boxW, boxH, keep, singles } = LEVELS[level];
  const shape = { size, boxW, boxH };
  const peers = peersOf(shape);
  const solution: number[] = [];
  search(new Array(size * size).fill(0), peers, size, 1, rand, solution);
  const givens = solution.slice();
  let left = size * size;
  for (const i of shuffle([...solution.keys()], rand)) {
    if (left <= keep) break;
    givens[i] = 0;
    const ok = singles ? solvableBySingles(shape, givens) : countSolutions(shape, givens) === 1;
    if (ok) left--;
    else givens[i] = solution[i];
  }
  return { level, size, boxW, boxH, givens, solution };
}

/** Cells sharing a digit with another cell in their row, column or box. */
export function sudokuConflicts(shape: Shape, values: number[]): Set<number> {
  const bad = new Set<number>();
  for (const unit of units(shape)) {
    for (const i of unit) {
      if (values[i] && unit.some((j) => j !== i && values[j] === values[i])) bad.add(i);
    }
  }
  return bad;
}
