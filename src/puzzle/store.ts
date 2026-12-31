/**
 * The life of one puzzle game: a saved game, undo, best times, "Go back" after
 * New, and a puzzle generated ahead of time in a Web Worker.
 */
import { batch, effect, signal } from '@preact/signals';
import { haptic } from '../shared/haptics';
import { randomSeed } from '../shared/rng';
import { sound } from '../shared/sound';
import { load, save } from '../shared/storage';
import { createTimer } from '../shared/timer';
import { generate, type GameId } from './generate';

export const HINT_PENALTY_MS = 10_000;
const HISTORY_CAP = 300;

let worker: Worker | null = null;
try {
  worker = new Worker(new URL('./gen.worker.ts', import.meta.url), { type: 'module' });
} catch {
  worker = null;
}
let nextId = 0;
const pending = new Map<number, (p: unknown) => void>();
worker?.addEventListener('message', (e: MessageEvent<{ id: number; puzzle: unknown }>) => {
  pending.get(e.data.id)?.(e.data.puzzle);
  pending.delete(e.data.id);
});

function request(game: GameId, variant: string): Promise<unknown> {
  const seed = randomSeed();
  if (!worker) return Promise.resolve(generate(game, variant, seed));
  const id = nextId++;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    worker!.postMessage({ id, game, variant, seed });
  });
}

export interface GameDef<P, S> {
  id: GameId;
  defaultVariant: string;
  variantOf(p: P): string;
  initial(p: P): S;
  solved(p: P, s: S): boolean;
  /** Has the player done anything on this board? */
  touched(p: P, s: S): boolean;
}

interface Snapshot<P, S> {
  puzzle: P;
  state: S;
  history: S[];
  hints: number;
  elapsed: number;
}

export function createStore<P, S>(def: GameDef<P, S>) {
  const SETTINGS_KEY = `${def.id}:settings:v1`;
  const GAME_KEY = `${def.id}:game:v1`;
  const BESTS_KEY = `${def.id}:bests:v1`;

  const variant = signal(load(SETTINGS_KEY, { variant: def.defaultVariant }).variant);
  const bests = signal<Record<string, number>>(load(BESTS_KEY, {}));
  const puzzle = signal<P | null>(null);
  const state = signal<S | null>(null);
  const history = signal<S[]>([]);
  const won = signal(false);
  const newBest = signal(false);
  const hintsUsed = signal(0);
  const previous = signal<Snapshot<P, S> | null>(null);
  const timer = createTimer();

  const ready = new Map<string, Promise<P>>();
  const prefetch = (v: string) => {
    if (!ready.has(v)) ready.set(v, request(def.id, v) as Promise<P>);
  };
  const take = (v: string): Promise<P> => {
    prefetch(v);
    const p = ready.get(v)!;
    ready.delete(v);
    void p.then(() => prefetch(v));
    return p;
  };

  function persist(): void {
    if (!puzzle.peek()) return;
    save(GAME_KEY, {
      puzzle: puzzle.peek(),
      state: state.peek(),
      history: history.peek().slice(-50),
      hints: hintsUsed.peek(),
      elapsed: timer.elapsed(),
      won: won.peek(),
    });
  }

  /** A live change, mid-gesture: not yet an undo step. */
  function set(next: S): void {
    if (won.value) return;
    state.value = next;
    timer.start();
  }

  /** Ends a gesture that began at `before`. */
  function commit(before: S): 'win' | 'change' | null {
    const p = puzzle.value;
    const s = state.value;
    if (!p || s === null || s === before || won.value) return null;
    batch(() => {
      previous.value = null; // played on: this is the game now
      history.value = [...history.value.slice(-HISTORY_CAP + 1), before];
    });
    if (!def.solved(p, s)) {
      persist();
      return 'change';
    }
    timer.pause();
    const t = timer.elapsed();
    batch(() => {
      won.value = true;
      const k = def.variantOf(p);
      newBest.value = bests.value[k] === undefined || t < bests.value[k];
      if (newBest.value) bests.value = { ...bests.value, [k]: t };
    });
    persist();
    haptic.win();
    sound.win();
    return 'win';
  }

  /** A whole move in one step. */
  function play(next: S): 'win' | 'change' | null {
    const before = state.value;
    if (before === null) return null;
    set(next);
    return commit(before);
  }

  function hint(next: S): void {
    if (won.value) return;
    hintsUsed.value++;
    timer.add(HINT_PENALTY_MS);
    play(next);
  }

  function undo(): void {
    const h = history.value;
    if (!h.length || won.value) return;
    batch(() => {
      state.value = h[h.length - 1];
      history.value = h.slice(0, -1);
    });
    persist();
  }

  function start(p: P): void {
    timer.reset();
    batch(() => {
      puzzle.value = p;
      state.value = def.initial(p);
      history.value = [];
      won.value = false;
      newBest.value = false;
      hintsUsed.value = 0;
    });
    persist();
  }

  let wanted = 0;
  async function newGame(v = variant.value): Promise<void> {
    const p = puzzle.value;
    const s = state.value;
    // Keep a game worth returning to; pressing New again on an untouched puzzle
    // keeps the original one.
    if (p && s !== null && !won.value && def.touched(p, s)) {
      previous.value = { puzzle: p, state: s, history: history.value, hints: hintsUsed.value, elapsed: timer.elapsed() };
    } else if (won.value) previous.value = null;
    variant.value = v;
    const mine = ++wanted;
    const next = await take(v);
    if (mine === wanted) start(next); // a later request wins
  }

  function goBack(): void {
    const s = previous.value;
    if (!s) return;
    wanted++;
    batch(() => {
      previous.value = null;
      variant.value = def.variantOf(s.puzzle);
      puzzle.value = s.puzzle;
      state.value = s.state;
      history.value = s.history;
      hintsUsed.value = s.hints;
      won.value = false;
    });
    timer.reset(s.elapsed);
    timer.start();
    persist();
  }

  let restored = false;
  /** Loads the saved game (or starts one) the first time the game is opened. */
  function restoreOrStart(): void {
    if (restored) return;
    restored = true;
    const saved = load<{ puzzle: P | null; state: S | null; history: S[]; hints: number; elapsed: number; won: boolean }>(
      GAME_KEY,
      { puzzle: null, state: null, history: [], hints: 0, elapsed: 0, won: false },
    );
    if (!saved.puzzle || saved.state === null) {
      void newGame();
      return;
    }
    timer.reset(saved.elapsed);
    batch(() => {
      puzzle.value = saved.puzzle;
      state.value = saved.state;
      history.value = saved.history;
      hintsUsed.value = saved.hints;
      won.value = saved.won;
    });
    // Resume the clock only if play had begun.
    if (!saved.won && def.touched(saved.puzzle, saved.state)) timer.startWhenShown();
    prefetch(def.variantOf(saved.puzzle));
  }

  effect(() => save(SETTINGS_KEY, { variant: variant.value }));
  effect(() => save(BESTS_KEY, bests.value));
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => document.hidden && persist());
    window.addEventListener('pagehide', persist);
  }

  return {
    def, variant, bests, puzzle, state, history, won, newBest, hintsUsed, previous, timer,
    set, commit, play, hint, undo, newGame, goBack, restoreOrStart,
  };
}

export type Store<P, S> = ReturnType<typeof createStore<P, S>>;
