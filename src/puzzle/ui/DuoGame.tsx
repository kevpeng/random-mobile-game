import { ClearIcon } from '../../shared/icons';
import { haptic } from '../../shared/haptics';
import { sound } from '../../shared/sound';
import { ToolButton } from '../../shared/ToolButton';
import { deduce, duoConflicts, duoSolved, EMPTY, MOON, SUN, type DuoPuzzle } from '../games/duo';
import { createStore } from '../store';
import { Screen } from './Screen';

const store = createStore<DuoPuzzle, number[]>({
  id: 'duo',
  defaultVariant: '6',
  variantOf: (p) => String(p.size),
  initial: (p) => p.givens.slice(),
  solved: duoSolved,
  touched: (p, s) => s.some((v, i) => v !== p.givens[i]),
});

const VARIANTS = [
  { id: '6', label: '6×6', title: '6×6' },
  { id: '8', label: '8×8', title: '8×8' },
];

export const Sun = () => (
  <svg viewBox="0 0 24 24" class="duo__sun" aria-label="Sun">
    <circle cx="12" cy="12" r="8" fill="currentColor" />
  </svg>
);
export const Moon = () => (
  <svg viewBox="0 0 24 24" class="duo__moon" aria-label="Moon">
    <path d="M15.5 3.8A9 9 0 1 0 20.2 16 7.4 7.4 0 0 1 15.5 3.8z" fill="currentColor" />
  </svg>
);

function tap(i: number) {
  const p = store.puzzle.value!;
  const s = store.state.value!;
  if (store.won.value || p.givens[i] !== EMPTY) return;
  haptic.tap();
  sound.mark();
  const next = s.slice();
  next[i] = (s[i] + 1) % 3;
  store.play(next);
}

function hint() {
  const p = store.puzzle.value;
  const s = store.state.value;
  if (!p || !s) return;
  const next = s.slice();
  const wrong = s.findIndex((v, i) => v !== EMPTY && v !== p.solution[i]);
  if (wrong >= 0) next[wrong] = p.solution[wrong];
  else {
    // Prefer a cell that already follows from what's on the board.
    const forced = deduce(p.size, s, p.links);
    const open = [...s.keys()].filter((i) => s[i] === EMPTY);
    const easy = open.filter((i) => forced[i] !== EMPTY);
    const pool = easy.length ? easy : open;
    if (!pool.length) return;
    const i = pool[Math.floor(Math.random() * pool.length)];
    next[i] = p.solution[i];
  }
  store.hint(next);
}

function Board() {
  const p = store.puzzle.value!;
  const s = store.state.value!;
  const n = p.size;
  const bad = duoConflicts(p, s);
  return (
    <div class="board duo" style={{ '--n': n }} role="grid" aria-label={`${n} by ${n} Duo board`}>
      {s.map((v, i) => (
        <div
          key={i}
          data-i={i}
          class={`cell duo__cell${p.givens[i] ? ' duo__cell--given' : ''}${bad.has(i) ? ' cell--bad duo__cell--bad' : ''}`}
          onPointerDown={() => tap(i)}
        >
          {v === SUN ? <Sun /> : v === MOON ? <Moon /> : null}
        </div>
      ))}
      {p.links.map((l) => (
        <span
          key={`${l.a}-${l.b}`}
          class="duo__link"
          style={{
            left: `${(((l.a % n) + (l.b % n)) / 2 + 0.5) * (100 / n)}%`,
            top: `${((Math.floor(l.a / n) + Math.floor(l.b / n)) / 2 + 0.5) * (100 / n)}%`,
          }}
        >
          {l.same ? '=' : '×'}
        </span>
      ))}
    </div>
  );
}

export function DuoGame() {
  const s = store.state.value;
  const p = store.puzzle.value;
  return (
    <Screen
      store={store}
      name="Duo"
      variants={VARIANTS}
      rules="Fill every cell with a sun or a moon. Each row and column has the same number of each, and never three alike next to each other. Cells joined by = match; cells joined by × differ. Tap to cycle sun, moon, empty."
      onHint={hint}
      tools={
        <ToolButton
          label="Clear"
          onPress={() => store.play(p!.givens.slice())}
          disabled={store.won.value || !p || !s || !store.def.touched(p, s)}
        >
          <ClearIcon />
        </ToolButton>
      }
    >
      {p && <Board />}
    </Screen>
  );
}
