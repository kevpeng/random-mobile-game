import { signal } from '@preact/signals';
import { useRef } from 'preact/hooks';
import { haptic } from '../../shared/haptics';
import { FlagIcon, MineIcon, ShovelIcon } from '../../shared/icons';
import { sound } from '../../shared/sound';
import { ToolButton } from '../../shared/ToolButton';
import { around, flood, numberAt, type MinesPuzzle } from '../games/mines';
import { createStore, HINT_PENALTY_MS } from '../store';
import { Screen } from './Screen';

interface State {
  open: number[];
  flags: number[];
  /** The mine that was dug up, until it is undone. */
  boom: number | null;
}

function initial(p: MinesPuzzle): State {
  const open = new Set<number>();
  flood(p, open, p.start);
  return { open: [...open], flags: [], boom: null };
}

const store = createStore<MinesPuzzle, State>({
  id: 'mines',
  defaultVariant: 'easy',
  variantOf: (p) => p.level,
  initial,
  solved: (p, s) => s.boom === null && s.open.length === p.width * p.height - p.mines.length,
  touched: (p, s) => s.flags.length > 0 || s.boom !== null || s.open.length !== initial(p).open.length,
});

const VARIANTS = [
  { id: 'easy', label: 'Easy', title: 'Easy' },
  { id: 'medium', label: 'Medium', title: 'Medium' },
  { id: 'hard', label: 'Hard', title: 'Hard' },
];

const flagging = signal(false);
const LONG_PRESS_MS = 350;

function toggleFlag(i: number) {
  const s = store.state.value!;
  if (s.boom !== null || s.open.includes(i)) return;
  haptic.tap();
  sound.mark();
  const flags = s.flags.includes(i) ? s.flags.filter((f) => f !== i) : [...s.flags, i];
  store.play({ ...s, flags });
}

/** Digs one square, or, on a satisfied number, everything unflagged around it. */
function dig(i: number) {
  const p = store.puzzle.value!;
  const s = store.state.value!;
  if (s.boom !== null || s.flags.includes(i)) return;
  const open = new Set(s.open);
  let targets = [i];
  if (open.has(i)) {
    const near = around(p.width, p.height, i);
    if (near.filter((j) => s.flags.includes(j)).length !== numberAt(p, i)) return;
    targets = near.filter((j) => !open.has(j) && !s.flags.includes(j));
  }
  if (!targets.length) return;
  const boom = targets.find((j) => p.mines.includes(j)) ?? null;
  if (boom !== null) {
    store.timer.add(HINT_PENALTY_MS);
    haptic.conflict();
    sound.conflict();
    store.play({ ...s, boom });
    return;
  }
  targets.forEach((j) => flood(p, open, j));
  haptic.tap();
  sound.mark();
  store.play({ ...s, open: [...open], flags: s.flags.filter((f) => !open.has(f)) });
}

function Board() {
  const p = store.puzzle.value!;
  const s = store.state.value!;
  const open = new Set(s.open), flags = new Set(s.flags), mines = new Set(p.mines);
  const press = useRef<{ id: number; i: number; timer: number } | null>(null);
  const isWon = store.won.value;

  const onDown = (e: PointerEvent, i: number) => {
    if (press.current || isWon || s.boom !== null) return;
    const timer = window.setTimeout(() => {
      press.current = null;
      // Long press does whatever the toggle doesn't.
      if (flagging.value) dig(i);
      else toggleFlag(i);
    }, LONG_PRESS_MS);
    press.current = { id: e.pointerId, i, timer };
  };
  const end = (e: PointerEvent, act: boolean) => {
    const d = press.current;
    if (!d || d.id !== e.pointerId) return;
    clearTimeout(d.timer);
    press.current = null;
    if (!act) return;
    if (flagging.value && !open.has(d.i)) toggleFlag(d.i);
    else dig(d.i);
  };

  return (
    <div class="mines-wrap">
      <div class="mines__count">
        <MineIcon />
        <b>{p.mines.length - s.flags.length}</b> left
      </div>
      <div
        class="board mines"
        style={{ '--w': p.width, '--h': p.height }}
        onContextMenu={(e) => e.preventDefault()}
        role="grid"
        aria-label={`${p.width} by ${p.height} Minesweeper board`}
      >
        {Array.from({ length: p.width * p.height }, (_, i) => {
          const isOpen = open.has(i);
          const n = isOpen ? numberAt(p, i, mines) : 0;
          const shown = mines.has(i) && (s.boom !== null || isWon);
          return (
            <div
              key={i}
              data-i={i}
              class={`cell mines__cell${isOpen ? ' mines__cell--open' : ''}${s.boom === i ? ' mines__cell--boom' : ''}${
                flags.has(i) ? ' mines__cell--flag' : ''
              }`}
              // Openings ripple out from the square the board started on.
              style={{ '--d': `${Math.min(14, Math.abs((i % p.width) - (p.start % p.width)) + Math.abs(Math.floor(i / p.width) - Math.floor(p.start / p.width))) * 18}ms` }}
              onPointerDown={(e) => e.button === 0 && onDown(e, i)}
              onPointerUp={(e) => end(e, true)}
              onPointerLeave={(e) => end(e, false)}
              onPointerCancel={(e) => end(e, false)}
              onContextMenu={() => !isWon && toggleFlag(i)}
            >
              {flags.has(i) ? <FlagIcon /> : shown ? <MineIcon /> : n ? <span class={`mines__n${n}`}>{n}</span> : null}
            </div>
          );
        })}
      </div>
      {s.boom !== null && (
        <div class="mines__boom" role="alert">
          Boom. Tap Undo to carry on (+10s).
        </div>
      )}
    </div>
  );
}

/** Opens a safe square next to what's already open. */
function hint() {
  const p = store.puzzle.value;
  const s = store.state.value;
  if (!p || !s || s.boom !== null) return;
  const open = new Set(s.open);
  const safe = Array.from({ length: p.width * p.height }, (_, i) => i).filter((i) => !open.has(i) && !p.mines.includes(i));
  const edge = safe.filter((i) => around(p.width, p.height, i).some((j) => open.has(j)));
  const pool = edge.length ? edge : safe;
  if (!pool.length) return;
  flood(p, open, pool[Math.floor(Math.random() * pool.length)]);
  store.hint({ ...s, open: [...open], flags: s.flags.filter((f) => !open.has(f)) });
}

export function MinesGame() {
  const p = store.puzzle.value;
  const s = store.state.value;
  return (
    <Screen
      store={store}
      name="Mines"
      variants={VARIANTS}
      onHint={hint}
      toolCount={4}
      tools={
        <ToolButton label={flagging.value ? 'Flag' : 'Dig'} onPress={() => (flagging.value = !flagging.value)} disabled={store.won.value}>
          {flagging.value ? <FlagIcon /> : <ShovelIcon />}
        </ToolButton>
      }
    >
      {p && s && <Board />}
    </Screen>
  );
}
