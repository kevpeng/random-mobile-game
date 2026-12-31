/**
 * Trail: draw one path through every cell of the grid, visiting the numbered
 * cells in order.
 */
import { mulberry32 } from '../../shared/rng';

export interface TrailPuzzle {
  size: number;
  /** Cells of the numbers 1, 2, 3… The path starts at the first and ends at the last. */
  stops: number[];
  solution: number[];
}

export function neighbours(n: number, i: number): number[] {
  const out: number[] = [];
  if (i >= n) out.push(i - n);
  if (i % n < n - 1) out.push(i + 1);
  if (i + n < n * n) out.push(i + n);
  if (i % n > 0) out.push(i - 1);
  return out;
}

/** A random path through every cell: a snake, shuffled with "backbite" moves. */
export function randomPath(n: number, rand: () => number): number[] {
  const path: number[] = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) path.push(r * n + (r % 2 ? n - 1 - c : c));
  for (let step = 0; step < n * n * n * 8; step++) {
    if (rand() < 0.5) path.reverse();
    const near = neighbours(n, path[0]).filter((x) => x !== path[1]);
    const to = near[Math.floor(rand() * near.length)];
    // Join the end to a neighbour and cut the loop this makes just before it.
    const k = path.indexOf(to);
    path.splice(0, k, ...path.slice(0, k).reverse());
  }
  return path;
}

/**
 * Looks for a solution other than `known`. Returns it, null if there is none,
 * or 'gave-up' when the search gets too long to be sure.
 */
export function otherSolution(n: number, stops: number[], known: number[], budget = 60_000): number[] | null | 'gave-up' {
  const total = n * n;
  const near = Array.from({ length: total }, (_, i) => neighbours(n, i));
  const stopAt = new Array<number>(total).fill(-1);
  stops.forEach((c, k) => (stopAt[c] = k));
  const end = stops[stops.length - 1];
  const used = new Uint8Array(total);
  const path = [stops[0]];
  used[stops[0]] = 1;
  let nodes = 0;

  // Every free cell must still be reachable, with a way in and a way out.
  const feasible = (head: number): boolean => {
    const free = total - path.length;
    if (!free) return true;
    for (let i = 0; i < total; i++) {
      if (used[i] || i === end) continue;
      let exits = 0;
      for (const j of near[i]) if (!used[j] || j === head) exits++;
      if (exits < 2) return false;
    }
    const seen = new Uint8Array(total);
    const stack = near[head].filter((j) => !used[j]).slice(0, 1);
    if (!stack.length) return false;
    seen[stack[0]] = 1;
    let count = 1;
    while (stack.length) {
      for (const j of near[stack.pop()!]) {
        if (used[j] || seen[j]) continue;
        seen[j] = 1;
        count++;
        stack.push(j);
      }
    }
    return count === free;
  };

  const walk = (head: number, next: number): number[] | null | 'gave-up' => {
    if (path.length === total) return head === end && path.some((c, i) => c !== known[i]) ? path.slice() : null;
    if (++nodes > budget) return 'gave-up';
    for (const j of near[head]) {
      if (used[j]) continue;
      const k = stopAt[j];
      if (k >= 0 && k !== next) continue;
      if (j === end && path.length !== total - 1) continue;
      used[j] = 1;
      path.push(j);
      const found = feasible(j) ? walk(j, k >= 0 ? next + 1 : next) : null;
      path.pop();
      used[j] = 0;
      if (found) return found;
    }
    return null;
  };
  return walk(stops[0], 1);
}

export function generateTrail(size: number, seed: number): TrailPuzzle {
  const rand = mulberry32(seed);
  const solution = randomPath(size, rand);
  const total = size * size;
  const picked = new Set([0, total - 1]); // positions along the path
  const stopsFor = (set: Set<number>) => [...set].sort((a, b) => a - b).map((i) => solution[i]);

  // Add numbers until only the intended path is left.
  for (;;) {
    const other = otherSolution(size, stopsFor(picked), solution);
    if (other === null) break;
    const free = [...solution.keys()].filter((i) => !picked.has(i));
    // Pin a cell the other path visits at a different moment.
    const differs = other === 'gave-up' ? [] : free.filter((i) => other[i] !== solution[i]);
    const pool = differs.length ? differs : free;
    picked.add(pool[Math.floor(rand() * pool.length)]);
  }
  // Then take away the ones that turned out not to be needed.
  const extra = [...picked].filter((i) => i > 0 && i < total - 1);
  while (extra.length) {
    const i = extra.splice(Math.floor(rand() * extra.length), 1)[0];
    picked.delete(i);
    if (otherSolution(size, stopsFor(picked), solution) !== null) picked.add(i);
  }
  return { size, stops: stopsFor(picked), solution };
}

/** May the path grow from its head into `cell`? */
export function canExtend(p: TrailPuzzle, path: number[], cell: number): boolean {
  const head = path[path.length - 1];
  if (head === p.stops[p.stops.length - 1]) return false; // the last number ends the path
  if (!neighbours(p.size, head).includes(cell) || path.includes(cell)) return false;
  const k = p.stops.indexOf(cell);
  return k < 0 || k === p.stops.filter((s) => path.includes(s)).length;
}

export function trailSolved(p: TrailPuzzle, path: number[]): boolean {
  return path.length === p.size * p.size && path[path.length - 1] === p.stops[p.stops.length - 1];
}
