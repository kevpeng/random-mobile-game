import { describe, expect, it } from 'vitest';
import { slide, stuck, type Merge } from '../src/merge/game';
import { score } from '../src/words/game';
import bank from '../src/words/words.json';

const board = (values: number[]): Merge => ({
  tiles: values.flatMap((value, cell) => (value ? [{ id: cell + 1, value, cell }] : [])),
  score: 0,
  nextId: 100,
});
const values = (m: Merge) => {
  const out = new Array(16).fill(0);
  for (const t of m.tiles) if (!t.gone && !t.fresh) out[t.cell] = t.value;
  return out;
};

describe('2048', () => {
  it('merges each tile once per move, nearest the wall first', () => {
    const after = slide(board([2, 2, 2, 2, 4, 0, 4, 8]), 'left')!;
    expect(values(after).slice(0, 8)).toEqual([4, 4, 0, 0, 8, 8, 0, 0]);
    expect(after.score).toBe(16);
    expect(values(slide(board([2, 2, 2, 0]), 'right')!).slice(0, 4)).toEqual([0, 0, 2, 4]);
  });
  it('knows when nothing can move', () => {
    expect(slide(board([2, 4]), 'left')).toBeNull();
    expect(stuck(board([2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2]))).toBe(true);
    expect(stuck(board([2, 2, 4, 8]))).toBe(false);
  });
});

describe('words', () => {
  it('marks repeated letters only as often as the answer has them', () => {
    expect(score('lolly', 'world')).toEqual(['miss', 'hit', 'miss', 'hit', 'miss']);
    expect(score('eerie', 'there')).toEqual(['near', 'miss', 'near', 'miss', 'hit']);
  });
  it('accepts every answer as a guess', () => {
    const guesses = new Set(bank.guesses.split(' '));
    expect(bank.answers.length).toBeGreaterThan(1500);
    expect(bank.answers.every((w) => w.length === 5 && guesses.has(w))).toBe(true);
  });
});
