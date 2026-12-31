import { describe, expect, it } from 'vitest';
import { bridgesSolved, countBridges, generateBridges } from '../src/puzzle/games/bridges';
import { calcConflicts, countCalc, generateCalc } from '../src/puzzle/games/calc';
import { apply, autoHome, generateFreecell, initialTable, solveTable, tableSolved } from '../src/puzzle/games/freecell';
import { extend, generateLink, linkSolved } from '../src/puzzle/games/link';
import { generateLoop, loopSolved, solveLoop } from '../src/puzzle/games/loop';

const seeds = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

/** Runs `make` for each seed and reports the slowest, to keep generation snappy. */
function each(name: string, count: number, make: (seed: number) => void) {
  let worst = 0;
  for (const seed of seeds(count)) {
    const from = performance.now();
    make(seed);
    worst = Math.max(worst, performance.now() - from);
  }
  console.log(`${name}: slowest ${Math.round(worst)}ms`);
}

describe('bridges', () => {
  for (const size of [7, 9, 11]) {
    it(`${size}×${size} has one solution`, () => {
      each(`bridges ${size}`, 20, (seed) => {
        const p = generateBridges(size, seed);
        expect(countBridges(p.islands, p.spans)).toBe(1);
        expect(bridgesSolved(p, p.solution)).toBe(true);
      });
    }, 60_000);
  }
});

describe('loop', () => {
  for (const size of [5, 7, 9]) {
    it(`${size}×${size} solves without long guessing`, () => {
      each(`loop ${size}`, 15, (seed) => {
        const p = generateLoop(size, seed);
        const found = [...solveLoop(size, p.clues)!].map((v) => (v === 1 ? 1 : 0));
        expect(found).toEqual(p.solution);
        expect(loopSolved(p, p.solution)).toBe(true);
      });
    }, 60_000);
  }
});

describe('calc', () => {
  for (const size of [4, 5, 6, 7]) {
    it(`${size}×${size} has one solution`, () => {
      each(`calc ${size}`, 15, (seed) => {
        const p = generateCalc(size, seed);
        expect(countCalc(size, p.cages, 2_000_000)).toBe(1);
        expect(calcConflicts(p, p.solution).size).toBe(0);
      });
    }, 60_000);
  }
});

describe('link', () => {
  for (const size of [5, 6, 7, 8]) {
    it(`${size}×${size} can be drawn move by move`, () => {
      each(`link ${size}`, 30, (seed) => {
        const p = generateLink(size, seed);
        let paths: number[][] = p.solution.map(() => []);
        p.solution.forEach((s, k) => {
          paths[k] = [s[0]];
          for (const c of s.slice(1)) paths = extend(p, paths, k, c)!;
        });
        expect(linkSolved(p, paths)).toBe(true);
      });
    }, 60_000);
  }
});

describe('freecell', () => {
  for (const cells of [4, 3]) {
    it(`deals with ${cells} cells can be won`, () => {
      each(`freecell ${cells}`, 15, (seed) => {
        const p = generateFreecell(cells, seed);
        let t = autoHome(initialTable(p));
        for (const move of solveTable(t)!) t = autoHome(apply(t, move)!);
        expect(tableSolved(t)).toBe(true);
      });
    }, 120_000);
  }
});
