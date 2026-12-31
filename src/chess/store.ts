import { batch, effect, signal } from '@preact/signals';
import { haptic } from '../shared/haptics';
import { sound } from '../shared/sound';
import { load, save } from '../shared/storage';
import { judge, type ChessPuzzle, type Level } from './game';

const KEY = 'chess:game:v1';

interface Saved {
  level: Level;
  puzzle: ChessPuzzle | null;
  /** Moves played so far, counting the opponent's. */
  ply: number;
  /** A mating move that wasn't the listed one. */
  mate: string | null;
  /** No mistake or hint on this puzzle yet. */
  clean: boolean;
  streak: number;
  solvedCount: number;
  seen: string[];
}

const saved = load<Saved>(KEY, {
  level: 'easy', puzzle: null, ply: 0, mate: null, clean: true, streak: 0, solvedCount: 0, seen: [],
});

export const level = signal(saved.level);
export const puzzle = signal(saved.puzzle);
export const ply = signal(saved.ply);
export const mate = signal(saved.mate);
export const solved = signal(saved.mate !== null || (!!saved.puzzle && saved.ply >= saved.puzzle[2].split(' ').length));
export const clean = signal(saved.clean);
export const streak = signal(saved.streak);
export const solvedCount = signal(saved.solvedCount);
export const wrong = signal(false);
/** 0: none, 1: show the piece, 2: show where it goes. */
export const hintStage = signal(0);
let seen = saved.seen;

effect(() =>
  save(KEY, {
    level: level.value, puzzle: puzzle.value, ply: ply.value, mate: mate.value, clean: clean.value,
    streak: streak.value, solvedCount: solvedCount.value, seen,
  } satisfies Saved),
);

let timers: number[] = [];
const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));

/** The puzzle set is its own chunk: precached, but only parsed when chess is opened. */
const bank = () => import('./puzzles.json').then((m) => m.default as unknown as Record<Level, ChessPuzzle[]>);

export async function next(to: Level = level.value): Promise<void> {
  const all = (await bank())[to];
  let fresh = all.filter((p) => !seen.includes(p[0]));
  if (!fresh.length) {
    seen = [];
    fresh = all;
  }
  const p = fresh[Math.floor(Math.random() * fresh.length)];
  if (!p) return;
  timers.forEach(clearTimeout);
  // Skipping an unsolved puzzle breaks the streak.
  if (puzzle.value && !solved.value) streak.value = 0;
  seen = [...seen.slice(-2000), p[0]];
  batch(() => {
    level.value = to;
    puzzle.value = p;
    // The opponent's first move is already on the board: you start on your turn.
    ply.value = 1;
    mate.value = null;
    solved.value = false;
    clean.value = true;
    wrong.value = false;
    hintStage.value = 0;
  });
}

/** A game saved before the opponent's first move skips straight past it. */
export function skipOpening(): void {
  if (puzzle.value && ply.value === 0) ply.value = 1;
}

export function tryMove(uci: string): void {
  const p = puzzle.value;
  // Odd plies are the solver's turn.
  if (!p || solved.value || wrong.value || ply.value % 2 !== 1) return;
  const verdict = judge(p, ply.value, uci);
  hintStage.value = 0;
  if (verdict === 'wrong') {
    haptic.conflict();
    sound.conflict();
    batch(() => {
      wrong.value = true;
      clean.value = false;
      streak.value = 0;
    });
    later(900, () => (wrong.value = false));
    return;
  }
  if (verdict === 'solved') {
    haptic.win();
    sound.win();
    batch(() => {
      if (uci !== p[2].split(' ')[ply.value]) mate.value = uci;
      else ply.value++;
      solved.value = true;
      solvedCount.value++;
      if (clean.value) streak.value++;
    });
    return;
  }
  haptic.tap();
  sound.mark();
  ply.value++;
  later(450, () => ply.value++);
}

export function hint(): void {
  if (solved.value) return;
  clean.value = false;
  streak.value = 0;
  hintStage.value = Math.min(2, hintStage.value + 1);
}
