/**
 * Duo: fill the grid with suns and moons. Every row and column holds as many of
 * each, never three alike in a row, and = / × links tie neighbouring cells.
 */
import { mulberry32, shuffle } from '../../shared/rng';

export const EMPTY = 0;
export const SUN = 1;
export const MOON = 2;

export interface Link {
  a: number;
  b: number;
  same: boolean;
}

export interface DuoPuzzle {
  size: number;
  givens: number[];
  links: Link[];
  solution: number[];
}

const patternCache = new Map<number, number[][]>();

/** Every legal line: half suns, half moons, no three alike. */
function patterns(n: number): number[][] {
  let out = patternCache.get(n);
  if (out) return out;
  out = [];
  for (let bits = 0; bits < 1 << n; bits++) {
    const line = Array.from({ length: n }, (_, i) => ((bits >> i) & 1 ? SUN : MOON));
    if (line.filter((v) => v === SUN).length !== n / 2) continue;
    if (line.some((v, i) => i > 1 && v === line[i - 1] && v === line[i - 2])) continue;
    out.push(line);
  }
  patternCache.set(n, out);
  return out;
}

const lineCells = (n: number): number[][] => [
  ...Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => r * n + c)),
  ...Array.from({ length: n }, (_, c) => Array.from({ length: n }, (_, r) => r * n + c)),
];

/**
 * Fills in everything that follows line by line, without guessing. A complete
 * result therefore means the puzzle is unique and needs no trial and error.
 */
export function deduce(n: number, givens: number[], links: Link[]): number[] {
  const cells = givens.slice();
  const lines = lineCells(n).map((line) => {
    const inLine = links.flatMap((l) => {
      const i = line.indexOf(l.a), j = line.indexOf(l.b);
      return i < 0 || j < 0 ? [] : [{ i, j, same: l.same }];
    });
    return { line, fits: patterns(n).filter((p) => inLine.every((l) => (p[l.i] === p[l.j]) === l.same)) };
  });
  for (let changed = true; changed; ) {
    changed = false;
    for (const { line, fits } of lines) {
      const open = fits.filter((p) => line.every((c, i) => !cells[c] || cells[c] === p[i]));
      if (!open.length) continue;
      line.forEach((c, i) => {
        if (!cells[c] && open.every((p) => p[i] === open[0][i])) {
          cells[c] = open[0][i];
          changed = true;
        }
      });
    }
  }
  return cells;
}

function randomGrid(n: number, rand: () => number): number[] {
  const rows: number[][] = [];
  const fill = (): boolean => {
    if (rows.length === n) return true;
    for (const p of shuffle(patterns(n).slice(), rand)) {
      const ok = p.every((v, c) => {
        const col = rows.map((row) => row[c]);
        if (col.filter((x) => x === v).length >= n / 2) return false;
        return !(col.length > 1 && col[col.length - 1] === v && col[col.length - 2] === v);
      });
      if (!ok) continue;
      rows.push(p);
      if (fill()) return true;
      rows.pop();
    }
    return false;
  };
  fill();
  return rows.flat();
}

export function generateDuo(size: number, seed: number): DuoPuzzle {
  const rand = mulberry32(seed);
  const solution = randomGrid(size, rand);
  const pairs: Link[] = [];
  for (let i = 0; i < size * size; i++) {
    if (i % size < size - 1) pairs.push({ a: i, b: i + 1, same: solution[i] === solution[i + 1] });
    if (i + size < size * size) pairs.push({ a: i, b: i + size, same: solution[i] === solution[i + size] });
  }
  let links = shuffle(pairs, rand).slice(0, Math.round(size * 1.6));
  const givens = solution.slice();
  const solves = (g: number[], l: Link[]) => deduce(size, g, l).every((v) => v !== EMPTY);
  for (const i of shuffle([...solution.keys()], rand)) {
    givens[i] = EMPTY;
    if (!solves(givens, links)) givens[i] = solution[i];
  }
  // Drop links that turned out not to matter.
  for (const link of links.slice()) {
    const rest = links.filter((l) => l !== link);
    if (solves(givens, rest)) links = rest;
  }
  return { size, givens, links, solution };
}

/** Cells currently breaking a rule. */
export function duoConflicts(p: DuoPuzzle, cells: number[]): Set<number> {
  const n = p.size;
  const bad = new Set<number>();
  for (const line of lineCells(n)) {
    for (const v of [SUN, MOON]) {
      const of = line.filter((c) => cells[c] === v);
      if (of.length > n / 2) of.forEach((c) => bad.add(c));
    }
    for (let i = 2; i < n; i++) {
      const [a, b, c] = [line[i - 2], line[i - 1], line[i]];
      if (cells[a] && cells[a] === cells[b] && cells[b] === cells[c]) bad.add(a).add(b).add(c);
    }
  }
  for (const l of p.links) {
    if (cells[l.a] && cells[l.b] && (cells[l.a] === cells[l.b]) !== l.same) bad.add(l.a).add(l.b);
  }
  return bad;
}

export function duoSolved(p: DuoPuzzle, cells: number[]): boolean {
  return cells.every((v) => v !== EMPTY) && duoConflicts(p, cells).size === 0;
}
