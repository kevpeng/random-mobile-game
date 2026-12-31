/**
 * Bridges (Hashiwokakero): join the islands with straight bridges, at most two
 * per pair and never crossing, so each island has as many as its number and all
 * of them are connected.
 */
import { mulberry32, shuffle } from '../../shared/rng';

export interface Island {
  cell: number;
  need: number;
}

/** A pair of islands that can see each other; `cells` lie between them. */
export interface Span {
  a: number;
  b: number;
  horizontal: boolean;
  cells: number[];
}

export interface BridgesPuzzle {
  size: number;
  islands: Island[];
  spans: Span[];
  /** Bridges on each span: 0, 1 or 2. */
  solution: number[];
}

export function spansOf(n: number, islands: { cell: number }[]): Span[] {
  const at = new Map(islands.map((s, i) => [s.cell, i]));
  const out: Span[] = [];
  islands.forEach(({ cell }, a) => {
    for (const [step, horizontal] of [[1, true], [n, false]] as const) {
      const cells: number[] = [];
      for (let c = cell + step; horizontal ? Math.floor(c / n) === Math.floor(cell / n) : c < n * n; c += step) {
        const b = at.get(c);
        if (b !== undefined) {
          if (cells.length) out.push({ a, b, horizontal, cells });
          break;
        }
        cells.push(c);
      }
    }
  });
  return out;
}

export const crossings = (spans: Span[]): number[][] =>
  spans.map((s) =>
    spans.flatMap((t, j) => (s.horizontal !== t.horizontal && s.cells.some((c) => t.cells.includes(c)) ? [j] : [])),
  );

export function connected(count: number, spans: Span[], usable: (i: number) => boolean): boolean {
  const seen = new Set([0]);
  const stack = [0];
  const links: number[][] = Array.from({ length: count }, () => []);
  spans.forEach((s, i) => {
    if (usable(i)) {
      links[s.a].push(s.b);
      links[s.b].push(s.a);
    }
  });
  while (stack.length) {
    for (const j of links[stack.pop()!]) {
      if (!seen.has(j)) {
        seen.add(j);
        stack.push(j);
      }
    }
  }
  return seen.size === count;
}

/** Number of solutions, up to two; `budget` bounds the search (-1: gave up). */
export function countBridges(islands: Island[], spans: Span[], budget = 4000): number {
  const cross = crossings(spans);
  const of: number[][] = islands.map(() => []);
  spans.forEach((s, i) => {
    of[s.a].push(i);
    of[s.b].push(i);
  });
  let nodes = 0;

  // Each span keeps a bitmask of the bridge counts still possible.
  const propagate = (dom: number[]): boolean => {
    const min = (m: number) => (m & 1 ? 0 : m & 2 ? 1 : 2);
    const max = (m: number) => (m & 4 ? 2 : m & 2 ? 1 : 0);
    for (let changed = true; changed; ) {
      changed = false;
      for (let i = 0; i < islands.length; i++) {
        let lo = 0, hi = 0;
        for (const s of of[i]) {
          lo += min(dom[s]);
          hi += max(dom[s]);
        }
        const need = islands[i].need;
        if (lo > need || hi < need) return false;
        for (const s of of[i]) {
          let next = dom[s];
          for (let v = 0; v <= 2; v++) {
            const others = need - v;
            if (others < lo - min(dom[s]) || others > hi - max(dom[s])) next &= ~(1 << v);
          }
          if (next !== dom[s]) {
            if (!next) return false;
            dom[s] = next;
            changed = true;
          }
        }
      }
      for (let s = 0; s < spans.length; s++) {
        if (dom[s] & 1) continue;
        for (const t of cross[s]) {
          if (dom[t] === 1) continue;
          if (!(dom[t] & 1)) return false;
          dom[t] = 1;
          changed = true;
        }
      }
    }
    return connected(islands.length, spans, (s) => dom[s] !== 1);
  };

  const search = (dom: number[]): number => {
    if (++nodes > budget) return 99;
    if (!propagate(dom)) return 0;
    const open = dom.findIndex((m) => m & (m - 1));
    if (open < 0) return 1;
    let found = 0;
    for (let v = 0; v <= 2 && found < 2; v++) {
      if (!(dom[open] & (1 << v))) continue;
      const next = dom.slice();
      next[open] = 1 << v;
      found += search(next);
    }
    return found;
  };
  const found = search(spans.map(() => 7));
  return nodes > budget ? -1 : Math.min(found, 2);
}

/** Grows a connected web of islands, then reads the numbers off it. */
function grow(n: number, target: number, rand: () => number) {
  const used = new Uint8Array(n * n); // 1: island, 2: bridge
  const cells = [Math.floor(rand() * n * n)];
  used[cells[0]] = 1;
  const bridges: { a: number; b: number; count: number }[] = [];
  const free = (c: number) =>
    !used[c] &&
    !(c % n > 0 && used[c - 1] === 1) && !(c % n < n - 1 && used[c + 1] === 1) &&
    !(used[c - n] === 1) && !(used[c + n] === 1);
  for (let tries = 0; cells.length < target && tries < 2000; tries++) {
    const a = Math.floor(rand() * cells.length);
    const [dr, dc] = [[0, 1], [1, 0], [0, -1], [-1, 0]][Math.floor(rand() * 4)];
    let r = Math.floor(cells[a] / n), c = cells[a] % n;
    const path: number[] = [];
    const ends: number[] = [];
    for (;;) {
      r += dr;
      c += dc;
      if (r < 0 || r >= n || c < 0 || c >= n || used[r * n + c]) break;
      if (path.length && free(r * n + c)) ends.push(path.length);
      path.push(r * n + c);
    }
    if (!ends.length) continue;
    const k = ends[Math.floor(rand() * ends.length)];
    path.slice(0, k).forEach((p) => (used[p] = 2));
    used[path[k]] = 1;
    cells.push(path[k]);
    bridges.push({ a, b: cells.length - 1, count: rand() < 0.4 ? 2 : 1 });
  }
  return { cells, bridges };
}

export function generateBridges(size: number, seed: number): BridgesPuzzle {
  const rand = mulberry32(seed);
  for (;;) {
    const target = Math.round(size * size * 0.22);
    const { cells, bridges } = grow(size, target, rand);
    // A web that stalled early makes a thin puzzle.
    if (cells.length < target - 1) continue;
    const order = shuffle([...cells.keys()], rand).sort((a, b) => cells[a] - cells[b]);
    const rank = new Map(order.map((old, i) => [old, i]));
    const islands = order.map((old) => ({ cell: cells[old], need: 0 }));
    const spans = spansOf(size, islands);
    const solution = spans.map(() => 0);
    for (const b of bridges) {
      const [x, y] = [rank.get(b.a)!, rank.get(b.b)!].sort((p, q) => p - q);
      const s = spans.findIndex((sp) => sp.a === x && sp.b === y);
      solution[s] = b.count;
      islands[x].need += b.count;
      islands[y].need += b.count;
    }
    if (countBridges(islands, spans) === 1) return { size, islands, spans, solution };
  }
}

export const bridgesAt = (p: BridgesPuzzle, state: number[], island: number): number =>
  p.spans.reduce((sum, s, i) => sum + (s.a === island || s.b === island ? state[i] : 0), 0);

export function bridgesSolved(p: BridgesPuzzle, state: number[]): boolean {
  return (
    p.islands.every((s, i) => bridgesAt(p, state, i) === s.need) &&
    connected(p.islands.length, p.spans, (i) => state[i] > 0)
  );
}
