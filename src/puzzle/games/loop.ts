/**
 * Loop (Slitherlink): draw one closed loop along the grid lines. A number says
 * how many of that square's four sides the loop uses.
 */
import { mulberry32, shuffle } from '../../shared/rng';

export const NONE = 0;
export const LINE = 1;
export const BLOCKED = 2;

export interface LoopPuzzle {
  size: number;
  /** -1 where there is no number. */
  clues: number[];
  /** 1 where the loop runs, per edge (see `loopGrid`). */
  solution: number[];
}

interface Grid {
  edges: number;
  /** The two dots at the ends of each edge. */
  ends: [number, number][];
  /** The four edges around each square: top, right, bottom, left. */
  sides: number[][];
  /** The edges meeting at each dot. */
  dots: number[][];
}

const grids = new Map<number, Grid>();

/** Edges are numbered: all horizontal ones row by row, then all vertical ones. */
export function loopGrid(n: number): Grid {
  let g = grids.get(n);
  if (g) return g;
  const horizontal = (r: number, c: number) => r * n + c;
  const vertical = (r: number, c: number) => (n + 1) * n + r * (n + 1) + c;
  const ends: [number, number][] = [];
  for (let r = 0; r <= n; r++) for (let c = 0; c < n; c++) ends[horizontal(r, c)] = [r * (n + 1) + c, r * (n + 1) + c + 1];
  for (let r = 0; r < n; r++) for (let c = 0; c <= n; c++) ends[vertical(r, c)] = [r * (n + 1) + c, (r + 1) * (n + 1) + c];
  const sides = Array.from({ length: n * n }, (_, i) => {
    const r = Math.floor(i / n), c = i % n;
    return [horizontal(r, c), vertical(r, c + 1), horizontal(r + 1, c), vertical(r, c)];
  });
  const dots: number[][] = Array.from({ length: (n + 1) ** 2 }, () => []);
  ends.forEach(([a, b], e) => {
    dots[a].push(e);
    dots[b].push(e);
  });
  g = { edges: ends.length, ends, sides, dots };
  grids.set(n, g);
  return g;
}

/** Are the drawn lines exactly one closed loop? */
export function isSingleLoop(n: number, state: number[]): boolean {
  const g = loopGrid(n);
  const drawn = [...state.keys()].filter((e) => state[e] === LINE);
  if (!drawn.length || g.dots.some((d) => ![0, 2].includes(d.filter((e) => state[e] === LINE).length))) return false;
  const seen = new Set([drawn[0]]);
  const stack = [drawn[0]];
  while (stack.length) {
    for (const dot of g.ends[stack.pop()!]) {
      for (const e of g.dots[dot]) {
        if (state[e] === LINE && !seen.has(e)) {
          seen.add(e);
          stack.push(e);
        }
      }
    }
  }
  return seen.size === drawn.length;
}

export function loopSolved(p: LoopPuzzle, state: number[]): boolean {
  const g = loopGrid(p.size);
  return (
    p.clues.every((c, i) => c < 0 || g.sides[i].filter((e) => state[e] === LINE).length === c) &&
    isSingleLoop(p.size, state)
  );
}

const UNKNOWN = 0;

/** Applies the clue, dot and no-early-loop rules until nothing changes. */
function propagate(g: Grid, clues: number[], s: Uint8Array): boolean {
  let changed = true;
  const settle = (edges: number[], lo: number, hi: number): boolean => {
    let on = 0, open = 0;
    for (const e of edges) {
      if (s[e] === LINE) on++;
      else if (s[e] === UNKNOWN) open++;
    }
    if (on > hi || on + open < lo) return false;
    if (open && (on === hi || on + open === lo)) {
      const v = on === hi ? BLOCKED : LINE;
      for (const e of edges) if (s[e] === UNKNOWN) s[e] = v;
      changed = true;
    }
    return true;
  };
  while (changed) {
    changed = false;
    for (let i = 0; i < clues.length; i++) {
      if (clues[i] >= 0 && !settle(g.sides[i], clues[i], clues[i])) return false;
    }
    for (const dot of g.dots) {
      let on = 0, open = 0, last = -1;
      for (const e of dot) {
        if (s[e] === LINE) on++;
        else if (s[e] === UNKNOWN) {
          open++;
          last = e;
        }
      }
      if (on > 2 || (on === 1 && !open)) return false;
      if (open && on === 2) {
        for (const e of dot) if (s[e] === UNKNOWN) s[e] = BLOCKED;
        changed = true;
      } else if (open === 1) {
        s[last] = on === 1 ? LINE : BLOCKED;
        changed = true;
      }
    }
    // An edge that would close a loop is only allowed if that loop is everything.
    const parent = g.dots.map((_, i) => i);
    const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x])));
    let lines = 0;
    const size = new Array<number>(g.dots.length).fill(0);
    let closed = false;
    for (let e = 0; e < g.edges; e++) {
      if (s[e] !== LINE) continue;
      lines++;
      const a = find(g.ends[e][0]), b = find(g.ends[e][1]);
      if (a === b) {
        closed = true;
        size[a]++;
      } else {
        parent[a] = b;
        size[b] += size[a] + 1;
      }
    }
    if (closed) {
      const whole = lines > 0 && size.some((v, i) => find(i) === i && v === lines);
      const met = clues.every((c, i) => c < 0 || g.sides[i].filter((e) => s[e] === LINE).length === c);
      if (!whole || !met) return false;
      for (let e = 0; e < g.edges; e++) if (s[e] === UNKNOWN) s[e] = BLOCKED;
      return true;
    }
    for (let e = 0; e < g.edges; e++) {
      if (s[e] !== UNKNOWN) continue;
      const a = find(g.ends[e][0]);
      if (a === find(g.ends[e][1]) && size[a] < lines) {
        s[e] = BLOCKED;
        changed = true;
      }
    }
  }
  return true;
}

/**
 * Solves with the rules plus "try a line, and if it breaks, rule it out".
 * A full result means one solution, found without long guessing.
 */
export function solveLoop(n: number, clues: number[]): Uint8Array | null {
  const g = loopGrid(n);
  const s = new Uint8Array(g.edges);
  if (!propagate(g, clues, s)) return null;
  for (let progress = true; progress; ) {
    progress = false;
    for (let e = 0; e < g.edges; e++) {
      if (s[e] !== UNKNOWN) continue;
      for (const v of [LINE, BLOCKED]) {
        const trial = s.slice();
        trial[e] = v;
        if (propagate(g, clues, trial)) continue;
        s[e] = v === LINE ? BLOCKED : LINE;
        if (!propagate(g, clues, s)) return null;
        progress = true;
        break;
      }
    }
  }
  return s.every((v) => v !== UNKNOWN) ? s : null;
}

/**
 * A random blob of squares whose outline is one loop: no holes, and no two
 * squares meeting only at a corner.
 */
function blob(n: number, rand: () => number): boolean[] {
  const inside = new Array<boolean>(n * n).fill(false);
  inside[Math.floor(rand() * n * n)] = true;
  const at = (r: number, c: number) => r >= 0 && r < n && c >= 0 && c < n && inside[r * n + c];
  const pinched = () => {
    for (let r = 0; r <= n; r++) {
      for (let c = 0; c <= n; c++) {
        const a = at(r - 1, c - 1), b = at(r - 1, c), d = at(r, c - 1), e = at(r, c);
        if (a === e && b === d && a !== b) return true;
      }
    }
    return false;
  };
  const hole = () => {
    // Every outside square must reach the border.
    const seen = new Set<number>();
    const stack: number[] = [];
    const visit = (r: number, c: number) => {
      const i = r * n + c;
      if (r < 0 || r >= n || c < 0 || c >= n || inside[i] || seen.has(i)) return;
      seen.add(i);
      stack.push(i);
    };
    for (let k = 0; k < n; k++) {
      visit(0, k);
      visit(n - 1, k);
      visit(k, 0);
      visit(k, n - 1);
    }
    while (stack.length) {
      const i = stack.pop()!, r = Math.floor(i / n), c = i % n;
      visit(r - 1, c);
      visit(r + 1, c);
      visit(r, c - 1);
      visit(r, c + 1);
    }
    return seen.size !== inside.filter((v) => !v).length;
  };
  const target = Math.round(n * n * (0.45 + rand() * 0.12));
  let count = 1;
  for (let tries = 0; count < target && tries < n * n * 20; tries++) {
    const i = Math.floor(rand() * n * n), r = Math.floor(i / n), c = i % n;
    const touching = [at(r - 1, c), at(r + 1, c), at(r, c - 1), at(r, c + 1)].filter(Boolean).length;
    // Favouring squares with one neighbour keeps the loop long and winding.
    if (inside[i] || !touching || (touching > 1 && rand() < 0.6)) continue;
    inside[i] = true;
    if (pinched() || hole()) inside[i] = false;
    else count++;
  }
  return inside;
}

export function generateLoop(size: number, seed: number): LoopPuzzle {
  const rand = mulberry32(seed);
  const g = loopGrid(size);
  for (;;) {
    const inside = blob(size, rand);
    const owners: number[][] = Array.from({ length: g.edges }, () => []);
    g.sides.forEach((edges, i) => edges.forEach((e) => owners[e].push(i)));
    const solution = owners.map((o) => (o.filter((i) => inside[i]).length === 1 ? LINE : BLOCKED));
    const clues = g.sides.map((edges) => edges.filter((e) => solution[e] === LINE).length);
    if (!solveLoop(size, clues)) continue;
    for (const i of shuffle([...clues.keys()], rand)) {
      const keep = clues[i];
      clues[i] = -1;
      if (!solveLoop(size, clues)) clues[i] = keep;
    }
    return { size, clues, solution: solution.map((v) => (v === LINE ? 1 : 0)) };
  }
}
