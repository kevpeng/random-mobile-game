/**
 * Calc (arithmetic Sudoku): each row and column holds 1…n once, and each
 * outlined cage must make its target with its operation.
 */
import { mulberry32, shuffle } from '../../shared/rng';
import { neighbours } from './trail';

export type Op = '+' | '−' | '×' | '÷' | '';

export interface Cage {
  cells: number[];
  op: Op;
  target: number;
}

export interface CalcPuzzle {
  size: number;
  cages: Cage[];
  solution: number[];
}

export function cageHolds(cage: Cage, values: number[]): boolean {
  const v = cage.cells.map((c) => values[c]);
  const hi = Math.max(...v), lo = Math.min(...v);
  switch (cage.op) {
    case '+':
      return v.reduce((a, b) => a + b, 0) === cage.target;
    case '×':
      return v.reduce((a, b) => a * b, 1) === cage.target;
    case '−':
      return hi - lo === cage.target;
    case '÷':
      return hi === lo * cage.target;
    default:
      return v[0] === cage.target;
  }
}

/** Could the cage still be completed? `left` cells are still empty. */
function possible(cage: Cage, grid: number[], n: number): boolean {
  let filled = 0, sum = 0, product = 1, one = 0;
  for (const c of cage.cells) {
    const v = grid[c];
    if (!v) continue;
    filled++;
    sum += v;
    product *= v;
    one = v;
  }
  const left = cage.cells.length - filled;
  if (!left) return cageHolds(cage, grid);
  if (cage.op === '+') return sum + left <= cage.target && sum + left * n >= cage.target;
  if (cage.op === '×') return cage.target % product === 0;
  if (!filled) return true;
  if (cage.op === '−') return one + cage.target <= n || one - cage.target >= 1;
  if (cage.op === '÷') return one * cage.target <= n || one % cage.target === 0;
  return true;
}

/** Solutions up to two; -1 if the search ran past `budget`. */
export function countCalc(n: number, cages: Cage[], budget = 200_000): number {
  const cageOf = new Array<Cage>(n * n);
  for (const cage of cages) for (const c of cage.cells) cageOf[c] = cage;
  const grid = new Array<number>(n * n).fill(0);
  const rows = new Array<number>(n).fill(0), cols = new Array<number>(n).fill(0);
  let nodes = 0, found = 0;
  const options = (i: number): number[] => {
    const used = rows[Math.floor(i / n)] | cols[i % n];
    const out: number[] = [];
    for (let d = 1; d <= n; d++) {
      if (used & (1 << d)) continue;
      grid[i] = d;
      if (possible(cageOf[i], grid, n)) out.push(d);
      grid[i] = 0;
    }
    return out;
  };
  const walk = (left: number): void => {
    if (!left) {
      found++;
      return;
    }
    if (++nodes > budget) return;
    let best = -1, choices: number[] = [];
    for (let i = 0; i < n * n && !(best >= 0 && choices.length < 2); i++) {
      if (grid[i]) continue;
      const o = options(i);
      if (best < 0 || o.length < choices.length) [best, choices] = [i, o];
    }
    const r = Math.floor(best / n), c = best % n;
    for (const d of choices) {
      grid[best] = d;
      rows[r] |= 1 << d;
      cols[c] |= 1 << d;
      walk(left - 1);
      grid[best] = 0;
      rows[r] &= ~(1 << d);
      cols[c] &= ~(1 << d);
      if (found > 1 || nodes > budget) return;
    }
  };
  walk(n * n);
  return found > 1 ? 2 : nodes > budget ? -1 : found;
}

function latin(n: number, rand: () => number): number[] {
  const grid = new Array<number>(n * n).fill(0);
  const fill = (i: number): boolean => {
    if (i === n * n) return true;
    const r = Math.floor(i / n), c = i % n;
    for (const d of shuffle(Array.from({ length: n }, (_, k) => k + 1), rand)) {
      let clash = false;
      for (let k = 0; k < n; k++) if (grid[r * n + k] === d || grid[k * n + c] === d) clash = true;
      if (clash) continue;
      grid[i] = d;
      if (fill(i + 1)) return true;
      grid[i] = 0;
    }
    return false;
  };
  fill(0);
  return grid;
}

function label(cells: number[], solution: number[], rand: () => number): Cage {
  const v = cells.map((c) => solution[c]);
  if (v.length === 1) return { cells, op: '', target: v[0] };
  const sum = v.reduce((a, b) => a + b, 0), product = v.reduce((a, b) => a * b, 1);
  if (v.length === 2) {
    const hi = Math.max(...v), lo = Math.min(...v);
    if (hi % lo === 0 && rand() < 0.7) return { cells, op: '÷', target: hi / lo };
    if (rand() < 0.6) return { cells, op: '−', target: hi - lo };
  }
  return rand() < 0.5 ? { cells, op: '+', target: sum } : { cells, op: '×', target: product };
}

export function generateCalc(size: number, seed: number): CalcPuzzle {
  const rand = mulberry32(seed);
  for (;;) {
    const solution = latin(size, rand);
    const owner = new Array<number>(size * size).fill(-1);
    const groups: number[][] = [];
    for (const i of shuffle([...solution.keys()], rand)) {
      if (owner[i] >= 0) continue;
      const cells = [i];
      owner[i] = groups.length;
      const want = rand() < 0.55 ? 2 : rand() < 0.75 ? 3 : 4;
      while (cells.length < want) {
        const next = cells.flatMap((c) => neighbours(size, c)).filter((c) => owner[c] < 0);
        if (!next.length) break;
        const c = next[Math.floor(rand() * next.length)];
        owner[c] = groups.length;
        cells.push(c);
      }
      groups.push(cells.sort((a, b) => a - b));
    }
    if (groups.filter((g) => g.length === 1).length > size / 2) continue;
    const cages = groups.map((cells) => label(cells, solution, rand));
    if (countCalc(size, cages, size > 6 ? 30_000 : 100_000) === 1) return { size, cages, solution };
  }
}

/** Repeats in a row or column, and full cages that miss their target. */
export function calcConflicts(p: CalcPuzzle, values: number[]): Set<number> {
  const n = p.size;
  const bad = new Set<number>();
  for (let i = 0; i < n * n; i++) {
    for (let k = 0; k < n; k++) {
      for (const j of [Math.floor(i / n) * n + k, k * n + (i % n)]) {
        if (j !== i && values[i] && values[j] === values[i]) bad.add(i);
      }
    }
  }
  for (const cage of p.cages) {
    if (cage.cells.every((c) => values[c]) && !cageHolds(cage, values)) cage.cells.forEach((c) => bad.add(c));
  }
  return bad;
}
