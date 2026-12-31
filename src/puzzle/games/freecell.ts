/**
 * FreeCell. A card is rank * 4 + suit (rank 0 = ace; suits ♠ ♥ ♣ ♦, so odd
 * suits are red). Every deal is checked by the solver before it is offered.
 */
import { mulberry32, shuffle } from '../../shared/rng';

export interface Table {
  columns: number[][];
  /** -1 where the cell is empty. */
  free: number[];
  /** Cards already home per suit. */
  home: number[];
}

export interface FreecellPuzzle {
  cells: number;
  deal: number[][];
}

/** Where a move starts or ends. `from` a column takes `count` cards. */
export type Spot = { col: number } | { cell: number } | { home: true };
export interface Move {
  from: Spot;
  to: Spot;
  count: number;
}

export const rankOf = (c: number) => c >> 2;
export const suitOf = (c: number) => c & 3;
const red = (c: number) => (c & 1) === 1;
export const stacks = (top: number, card: number) => rankOf(top) === rankOf(card) + 1 && red(top) !== red(card);
const fitsHome = (t: Table, c: number) => t.home[suitOf(c)] === rankOf(c);

export const initialTable = (p: FreecellPuzzle): Table => ({
  columns: p.deal.map((c) => c.slice()),
  free: new Array(p.cells).fill(-1),
  home: [0, 0, 0, 0],
});

/** How many cards can travel as one stack, using the empty cells and columns. */
export function maxRun(t: Table, toEmptyColumn: boolean): number {
  const cells = t.free.filter((c) => c < 0).length;
  const columns = t.columns.filter((c) => !c.length).length - (toEmptyColumn ? 1 : 0);
  return (cells + 1) * 2 ** Math.max(0, columns);
}

/** The cards a move would carry, or null if they can't be picked up together. */
export function carried(t: Table, from: Spot, count: number): number[] | null {
  if ('cell' in from) return count === 1 && t.free[from.cell] >= 0 ? [t.free[from.cell]] : null;
  if (!('col' in from)) return null;
  const col = t.columns[from.col];
  if (count < 1 || count > col.length) return null;
  const run = col.slice(-count);
  return run.every((c, i) => !i || stacks(run[i - 1], c)) ? run : null;
}

export function apply(t: Table, move: Move): Table | null {
  const cards = carried(t, move.from, move.count);
  if (!cards) return null;
  const { from, to } = move;
  if ('col' in from && 'col' in to && from.col === to.col) return null;
  const next: Table = { columns: t.columns.slice(), free: t.free.slice(), home: t.home.slice() };
  if ('col' in to) {
    const col = t.columns[to.col];
    if (col.length && !stacks(col[col.length - 1], cards[0])) return null;
    if (cards.length > maxRun(t, !col.length)) return null;
    next.columns[to.col] = [...col, ...cards];
  } else if ('cell' in to) {
    if (cards.length !== 1 || t.free[to.cell] >= 0) return null;
    next.free[to.cell] = cards[0];
  } else {
    if (cards.length !== 1 || !fitsHome(t, cards[0])) return null;
    next.home[suitOf(cards[0])]++;
  }
  if ('col' in from) next.columns[from.col] = next.columns[from.col].slice(0, -move.count);
  else if ('cell' in from) next.free[from.cell] = -1;
  return next;
}

/** Sends home every card that nothing could still want to sit on. */
export function autoHome(t: Table): Table {
  for (;;) {
    const safe = (c: number) =>
      fitsHome(t, c) && (rankOf(c) < 2 || rankOf(c) <= Math.min(t.home[(suitOf(c) + 1) % 4], t.home[(suitOf(c) + 3) % 4]) + 1);
    const col = t.columns.findIndex((c) => c.length && safe(c[c.length - 1]));
    const cell = t.free.findIndex((c) => c >= 0 && safe(c));
    if (col < 0 && cell < 0) return t;
    t = apply(t, { from: col >= 0 ? { col } : { cell }, to: { home: true }, count: 1 })!;
  }
}

export const tableSolved = (t: Table) => t.home.every((h) => h === 13);

function moves(t: Table): Move[] {
  const out: Move[] = [];
  const emptyCell = t.free.indexOf(-1);
  const emptyColumn = t.columns.findIndex((c) => !c.length);
  const sources: [Spot, number[]][] = [
    ...t.columns.map((c, col): [Spot, number[]] => [{ col }, c]),
    ...t.free.map((c, cell): [Spot, number[]] => [{ cell }, c < 0 ? [] : [c]]),
  ];
  for (const [from, cards] of sources) {
    if (!cards.length) continue;
    const top = cards[cards.length - 1];
    if (fitsHome(t, top)) out.push({ from, to: { home: true }, count: 1 });
    let run = 1;
    while (run < cards.length && stacks(cards[cards.length - run - 1], cards[cards.length - run])) run++;
    for (let count = 1; count <= run; count++) {
      const head = cards[cards.length - count];
      t.columns.forEach((c, col) => {
        if (c.length && stacks(c[c.length - 1], head) && count <= maxRun(t, false)) {
          out.push({ from, to: { col }, count });
        }
      });
      const whole = 'col' in from && count === cards.length;
      if (emptyColumn >= 0 && !whole && count <= maxRun(t, true)) out.push({ from, to: { col: emptyColumn }, count });
    }
    if ('col' in from && emptyCell >= 0) out.push({ from, to: { cell: emptyCell }, count: 1 });
  }
  return out;
}

const key = (t: Table) =>
  t.columns.map((c) => String.fromCharCode(...c.map((x) => x + 33))).sort().join(' ') +
  '|' + t.free.slice().sort().join() + '|' + t.home.join();

/** Lower is closer to done: cards not home, and how deeply they're tangled. */
function cost(t: Table): number {
  let score = (52 - t.home.reduce((a, b) => a + b, 0)) * 4;
  for (const col of t.columns) {
    for (let i = 1; i < col.length; i++) if (!stacks(col[i - 1], col[i])) score += 2;
    // Cards sitting on the next ones wanted at home.
    for (let i = 0; i < col.length; i++) if (fitsHome(t, col[i])) score += (col.length - 1 - i) * 3;
  }
  score += t.free.filter((c) => c >= 0).length * 5;
  score -= t.columns.filter((c) => !c.length).length * 8;
  return score;
}

/** Best-first search for a way to finish. Returns the moves, or null. */
export function solveTable(start: Table, budget = 30_000): Move[] | null {
  interface Node { t: Table; move?: Move; parent?: Node; depth: number; score: number }
  const heap: Node[] = [];
  const push = (n: Node) => {
    let i = heap.push(n) - 1;
    while (i && heap[(i - 1) >> 1].score > n.score) {
      heap[i] = heap[(i - 1) >> 1];
      i = (i - 1) >> 1;
    }
    heap[i] = n;
  };
  const pop = (): Node => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      let i = 0;
      for (;;) {
        let k = 2 * i + 1;
        if (k >= heap.length) break;
        if (k + 1 < heap.length && heap[k + 1].score < heap[k].score) k++;
        if (heap[k].score >= last.score) break;
        heap[i] = heap[k];
        i = k;
      }
      heap[i] = last;
    }
    return top;
  };
  const seen = new Set([key(start)]);
  push({ t: start, depth: 0, score: cost(start) });
  for (let n = 0; heap.length && n < budget; n++) {
    const node = pop();
    for (const move of moves(node.t)) {
      const t = autoHome(apply(node.t, move)!);
      if (tableSolved(t)) {
        const out = [move];
        for (let at: Node | undefined = node; at?.move; at = at.parent) out.unshift(at.move);
        return out;
      }
      const k = key(t);
      if (seen.has(k)) continue;
      seen.add(k);
      push({ t, move, parent: node, depth: node.depth + 1, score: cost(t) + node.depth * 0.4 });
    }
  }
  return null;
}

export function generateFreecell(cells: number, seed: number): FreecellPuzzle {
  const rand = mulberry32(seed);
  for (;;) {
    const deck = shuffle(Array.from({ length: 52 }, (_, i) => i), rand);
    const deal: number[][] = Array.from({ length: 8 }, () => []);
    deck.forEach((c, i) => deal[i % 8].push(c));
    const p = { cells, deal };
    if (solveTable(autoHome(initialTable(p)))) return p;
  }
}
