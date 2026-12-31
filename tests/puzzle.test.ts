import { describe, expect, it } from 'vitest';
import { generateMines, MINE_LEVELS, numberAt, solvable, type MinesLevel } from '../src/puzzle/games/mines';
import { generateNonogram, nonogramSolved, solveNonogram } from '../src/puzzle/games/nonogram';
import { deduce, duoSolved, generateDuo } from '../src/puzzle/games/duo';
import { countSolutions, generateSudoku, LEVELS, solvableBySingles, type SudokuLevel } from '../src/puzzle/games/sudoku';
import { canExtend, generateTrail, otherSolution, trailSolved } from '../src/puzzle/games/trail';

const seeds = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe('duo', () => {
  for (const size of [6, 8]) {
    it(`${size}×${size} puzzles solve without guessing`, () => {
      for (const seed of seeds(size === 6 ? 100 : 30)) {
        const p = generateDuo(size, seed);
        expect(duoSolved(p, p.solution)).toBe(true);
        expect(deduce(size, p.givens, p.links)).toEqual(p.solution);
      }
    }, 30_000);
  }
});

describe('trail', () => {
  for (const size of [5, 6, 7]) {
    it(`${size}×${size} puzzles have one path, legal move by move`, () => {
      for (const seed of seeds(size === 7 ? 10 : 30)) {
        const p = generateTrail(size, seed);
        expect(new Set(p.solution).size).toBe(size * size);
        // Exhaustive: no other path, and the search didn't give up.
        expect(otherSolution(size, p.stops, p.solution)).toBeNull();
        for (let i = 1; i < p.solution.length; i++) {
          expect(canExtend(p, p.solution.slice(0, i), p.solution[i])).toBe(true);
        }
        expect(trailSolved(p, p.solution)).toBe(true);
      }
    }, 60_000);
  }
});

describe('sudoku', () => {
  for (const level of Object.keys(LEVELS) as SudokuLevel[]) {
    it(`${level} puzzles have one solution`, () => {
      for (const seed of seeds(20)) {
        const p = generateSudoku(level, seed);
        expect(countSolutions(p, p.givens)).toBe(1);
        if (LEVELS[level].singles) expect(solvableBySingles(p, p.givens)).toBe(true);
        p.givens.forEach((v, i) => v && expect(v).toBe(p.solution[i]));
      }
    }, 60_000);
  }
});

describe('nonogram', () => {
  for (const size of [5, 10, 15]) {
    it(`${size}×${size} pictures solve line by line`, () => {
      for (const seed of seeds(20)) {
        const p = generateNonogram(size, seed);
        const solved = solveNonogram(p.rows, p.cols);
        expect(solved.every((v) => v !== 0)).toBe(true);
        expect(nonogramSolved(p, solved)).toBe(true);
        expect(nonogramSolved(p, p.solution)).toBe(true);
      }
    }, 60_000);
  }
});

describe('mines', () => {
  for (const level of Object.keys(MINE_LEVELS) as MinesLevel[]) {
    it(`${level} boards need no guessing`, () => {
      for (const seed of seeds(20)) {
        const p = generateMines(level, seed);
        expect(p.mines.length).toBe(MINE_LEVELS[level].mines);
        expect(numberAt(p, p.start)).toBe(0);
        expect(solvable(p, p.start)).toBe(true);
      }
    }, 60_000);
  }
});
