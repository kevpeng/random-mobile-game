/** 2048: slide the tiles; two of a kind that collide become their sum. */
export interface Tile {
  id: number;
  value: number;
  cell: number;
  /** Slid under another tile and merged into it; drawn for one move, then dropped. */
  gone?: boolean;
  fresh?: boolean;
  merged?: boolean;
}

export type Direction = 'left' | 'right' | 'up' | 'down';

export interface Merge {
  tiles: Tile[];
  score: number;
  nextId: number;
}

export function spawn(tiles: Tile[], id: number, rand = Math.random): Tile[] {
  const taken = new Set(tiles.filter((t) => !t.gone).map((t) => t.cell));
  const free = Array.from({ length: 16 }, (_, i) => i).filter((i) => !taken.has(i));
  if (!free.length) return tiles;
  return [...tiles, { id, value: rand() < 0.9 ? 2 : 4, cell: free[Math.floor(rand() * free.length)], fresh: true }];
}

/** The cells of line `k`, in the order tiles pile up when moving `dir`. */
const line = (dir: Direction, k: number): number[] =>
  [0, 1, 2, 3].map((i) =>
    dir === 'left' ? k * 4 + i : dir === 'right' ? k * 4 + 3 - i : dir === 'up' ? i * 4 + k : (3 - i) * 4 + k,
  );

/** The board after a move, or null if nothing would change. */
export function slide(state: Merge, dir: Direction, rand = Math.random): Merge | null {
  const at = new Map(state.tiles.filter((t) => !t.gone).map((t) => [t.cell, t]));
  const out: Tile[] = [];
  let score = state.score, moved = false;
  for (let k = 0; k < 4; k++) {
    const cells = line(dir, k);
    let n = 0;
    let last: Tile | null = null;
    for (const c of cells) {
      const t = at.get(c);
      if (!t) continue;
      if (last && !last.merged && last.value === t.value) {
        last.value *= 2;
        last.merged = true;
        score += last.value;
        out.push({ id: t.id, value: t.value, cell: last.cell, gone: true });
        moved = true;
      } else {
        const to = cells[n++];
        last = { id: t.id, value: t.value, cell: to };
        out.push(last);
        if (to !== c) moved = true;
      }
    }
  }
  if (!moved) return null;
  return { tiles: spawn(out, state.nextId, rand), score, nextId: state.nextId + 1 };
}

export const stuck = (state: Merge) =>
  (['left', 'right', 'up', 'down'] as const).every((d) => !slide(state, d));
