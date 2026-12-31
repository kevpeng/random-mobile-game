/** Nonogram: the numbers beside each row and column say which runs of squares to fill. */
import { mulberry32 } from '../../shared/rng';

export const BLANK = 0;
export const FILL = 1;
export const CROSS = 2;

export interface NonogramPuzzle {
  size: number;
  rows: number[][];
  cols: number[][];
  solution: number[];
}

export function clue(line: number[]): number[] {
  const out: number[] = [];
  let run = 0;
  for (const v of line) {
    if (v === FILL) run++;
    else if (run) {
      out.push(run);
      run = 0;
    }
  }
  if (run) out.push(run);
  return out;
}

/**
 * What one clue says about one line. `line` holds 0 (unknown), FILL or CROSS;
 * the result adds every square that is the same in all arrangements that fit.
 */
export function solveLine(line: number[], runs: number[]): number[] {
  const n = line.length;
  const memo = new Map<number, boolean>();
  const canFill = new Uint8Array(n), canCross = new Uint8Array(n);
  // Can runs k… be placed in squares i…? Records what each square may be.
  const place = (i: number, k: number): boolean => {
    const key = i * (runs.length + 1) + k;
    const known = memo.get(key);
    if (known !== undefined) return known;
    let ok = false;
    if (i >= n) ok = k === runs.length;
    else {
      if (line[i] !== FILL && place(i + 1, k)) {
        canCross[i] = 1;
        ok = true;
      }
      if (k < runs.length) {
        const end = i + runs[k];
        const fits = end <= n && !line.slice(i, end).includes(CROSS) && line[end] !== FILL;
        if (fits && place(Math.min(end + 1, n), k + 1)) {
          canFill.fill(1, i, end);
          if (end < n) canCross[end] = 1;
          ok = true;
        }
      }
    }
    memo.set(key, ok);
    return ok;
  };
  if (!place(0, 0)) return line;
  return line.map((v, i) => v || (canFill[i] && canCross[i] ? BLANK : canFill[i] ? FILL : CROSS));
}

/** Solves line by line, as a person would. A full result means the picture is unique. */
export function solveNonogram(rows: number[][], cols: number[][]): number[] {
  const n = rows.length;
  const grid = new Array<number>(n * n).fill(BLANK);
  for (let changed = true; changed; ) {
    changed = false;
    for (let k = 0; k < 2 * n; k++) {
      const cells = Array.from({ length: n }, (_, i) => (k < n ? k * n + i : i * n + (k - n)));
      const next = solveLine(cells.map((c) => grid[c]), k < n ? rows[k] : cols[k - n]);
      next.forEach((v, i) => {
        if (grid[cells[i]] !== v) {
          grid[cells[i]] = v;
          changed = true;
        }
      });
    }
  }
  return grid;
}

/** A mirrored blob, which reads more like a picture than plain noise. */
function picture(n: number, rand: () => number): number[] {
  const half = Math.ceil(n / 2);
  let grid = Array.from({ length: n * half }, () => (rand() < 0.52 ? 1 : 0));
  if (n > 5) {
    // One smoothing pass clumps the squares into shapes.
    grid = grid.map((v, i) => {
      const r = Math.floor(i / half), c = i % half;
      let sum = v;
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const rr = r + dr, cc = c + dc;
        if (rr >= 0 && rr < n && cc >= 0 && cc < half) sum += grid[rr * half + cc];
      }
      return sum + rand() * 1.6 > 3.3 ? 1 : 0;
    });
  }
  return Array.from({ length: n * n }, (_, i) => {
    const c = i % n;
    return grid[Math.floor(i / n) * half + Math.min(c, n - 1 - c)] ? FILL : BLANK;
  });
}

export function generateNonogram(size: number, seed: number): NonogramPuzzle {
  const rand = mulberry32(seed);
  for (;;) {
    const solution = picture(size, rand);
    const filled = solution.filter(Boolean).length / solution.length;
    if (filled < 0.35 || filled > 0.75) continue;
    const at = (r: number, c: number) => solution[r * size + c];
    const rows = Array.from({ length: size }, (_, r) => clue(Array.from({ length: size }, (_, c) => at(r, c))));
    const cols = Array.from({ length: size }, (_, c) => clue(Array.from({ length: size }, (_, r) => at(r, c))));
    if (solveNonogram(rows, cols).every((v) => v !== BLANK)) return { size, rows, cols, solution };
  }
}

/** Solved when every clue is met, however the empty squares are marked. */
export function nonogramSolved(p: NonogramPuzzle, cells: number[]): boolean {
  return cells.every((v, i) => (v === FILL) === (p.solution[i] === FILL));
}
