import { describe, expect, it } from 'vitest';
import { judge, parseMove, positionAt, solverColor, type ChessPuzzle } from '../src/chess/game';
import bank from '../src/chess/puzzles.json';

const all = Object.values(bank).flat() as unknown as ChessPuzzle[];

describe('chess puzzles', () => {
  it('every bundled puzzle plays through to the end', () => {
    expect(all.length).toBeGreaterThan(3000);
    for (const p of all) {
      const moves = p[2].split(' ');
      // The solver moves second, fourth, …, so there is an even number of moves.
      expect(moves.length % 2).toBe(0);
      expect(positionAt(p, 1).turn()).toBe(solverColor(p));
      const end = positionAt(p, moves.length - 1);
      end.move(parseMove(moves[moves.length - 1]));
      expect(judge(p, moves.length - 1, moves[moves.length - 1])).toBe('solved');
    }
  }, 60_000);

  it('accepts any mate and rejects other moves', () => {
    const p: ChessPuzzle = ['two-mates', '6k1/5ppp/8/8/8/8/r4PPP/1R1R2K1 b - - 0 1', 'a2c2 b1b8 c2c8 b8c8', 600, 1];
    expect(judge(p, 1, 'g1f1')).toBe('wrong');
    expect(judge(p, 1, 'b1b8')).toBe('right');
  });
});
