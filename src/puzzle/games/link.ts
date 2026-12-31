/**
 * Link (Flow): join each pair of same-coloured dots so the paths fill the whole
 * grid without crossing. Any way of doing that counts.
 */
import { mulberry32 } from '../../shared/rng';
import { neighbours, randomPath } from './trail';

export interface LinkPuzzle {
  size: number;
  /** One way to fill the grid: a path per colour. Its two ends are the dots. */
  solution: number[][];
}

export function generateLink(size: number, seed: number): LinkPuzzle {
  const rand = mulberry32(seed);
  for (;;) {
    // Cut one path through every square into pieces.
    const path = randomPath(size, rand);
    const solution: number[][] = [];
    let from = 0;
    while (from < path.length) {
      let to = from + 1;
      const want = 3 + Math.floor(rand() * size);
      // A piece never brushes against itself: that would make a silly puzzle.
      while (to < path.length && to - from < want) {
        const piece = path.slice(from, to);
        if (neighbours(size, path[to]).some((c) => c !== path[to - 1] && piece.includes(c))) break;
        to++;
      }
      solution.push(path.slice(from, to));
      from = to;
    }
    if (solution.every((p) => p.length >= 3) && solution.length >= size - 1 && solution.length <= size + 2) {
      return { size, solution };
    }
  }
}

export const dotsOf = (p: LinkPuzzle): [number, number][] => p.solution.map((s) => [s[0], s[s.length - 1]]);

/** Is this colour's path complete, from one dot to the other? */
export function joined(p: LinkPuzzle, colour: number, path: number[]): boolean {
  const [a, b] = dotsOf(p)[colour];
  const first = path[0], last = path[path.length - 1];
  return path.length > 1 && ((first === a && last === b) || (first === b && last === a));
}

export function linkSolved(p: LinkPuzzle, paths: number[][]): boolean {
  return paths.every((path, k) => joined(p, k, path)) && paths.flat().length === p.size * p.size;
}

/**
 * The paths after dragging colour `k` onto `cell`: it steps back along itself,
 * or grows and cuts whatever it runs over. Null if it can't go there.
 */
export function extend(p: LinkPuzzle, paths: number[][], k: number, cell: number): number[][] | null {
  const path = paths[k];
  const at = path.indexOf(cell);
  if (at >= 0) return at === path.length - 1 ? null : paths.map((q, i) => (i === k ? q.slice(0, at + 1) : q));
  if (joined(p, k, path) || !neighbours(p.size, path[path.length - 1]).includes(cell)) return null;
  const dots = dotsOf(p);
  if (dots.some((d, i) => i !== k && d.includes(cell))) return null;
  return paths.map((q, i) => {
    if (i === k) return [...q, cell];
    const cut = q.indexOf(cell);
    return cut < 0 ? q : q.slice(0, cut);
  });
}
