import { signal } from '@preact/signals';
import { useRef } from 'preact/hooks';
import { haptic } from '../../shared/haptics';
import { sound } from '../../shared/sound';
import { RestartIcon } from '../../shared/icons';
import { ToolButton } from '../../shared/ToolButton';
import {
  apply, autoHome, carried, initialTable, rankOf, solveTable, suitOf, tableSolved,
  type FreecellPuzzle, type Move, type Spot, type Table,
} from '../games/freecell';
import { createStore } from '../store';
import { Screen } from './Screen';

const store = createStore<FreecellPuzzle, Table>({
  id: 'freecell',
  defaultVariant: '4',
  variantOf: (p) => String(p.cells),
  initial: (p) => autoHome(initialTable(p)),
  solved: (_p, t) => tableSolved(t),
  touched: (p, t) => JSON.stringify(t) !== JSON.stringify(autoHome(initialTable(p))),
});

const VARIANTS = [
  { id: '4', label: 'Classic', title: 'Classic' },
  { id: '3', label: '3 cells', title: '3 cells' },
];

const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
// \uFE0E keeps the suits as text rather than emoji.
const SUITS = ['♠', '♥', '♣', '♦'].map((s) => s + '\uFE0E');
const NAMES = ['spades', 'hearts', 'clubs', 'diamonds'];

const picked = signal<{ from: Spot; count: number } | null>(null);
/** Where the held stack has been dragged to, in pixels from where it was. */
const offset = signal<{ x: number; y: number } | null>(null);
const note = signal('');

const same = (a: Spot, b: Spot) => JSON.stringify(a) === JSON.stringify(b);

function play(move: Move): boolean {
  const t = store.state.value!;
  const next = apply(t, move);
  if (!next) return false;
  haptic.tap();
  sound.mark();
  note.value = '';
  store.play(autoHome(next));
  return true;
}

/** A tap with nothing chosen sends the card somewhere useful, if there is such a place. */
function quickMove(from: Spot, count: number): boolean {
  const t = store.state.value!;
  if (count === 1 && play({ from, to: { home: true }, count })) return true;
  const columns = [...t.columns.keys()];
  // Onto a card first, then into an empty column.
  columns.sort((a, b) => Number(!t.columns[a].length) - Number(!t.columns[b].length));
  for (const col of columns) {
    const whole = 'col' in from && count === t.columns[from.col].length && !t.columns[col].length;
    if (!whole && play({ from, to: { col }, count })) return true;
  }
  const cell = t.free.indexOf(-1);
  return 'col' in from && count === 1 && cell >= 0 && play({ from, to: { cell }, count });
}

function Card(props: { card: number; class?: string; style?: Record<string, string> }) {
  const { card } = props;
  return (
    <div
      class={`card${suitOf(card) % 2 ? ' card--red' : ''} ${props.class ?? ''}`}
      style={props.style}
      aria-label={`${RANKS[rankOf(card)]} of ${NAMES[suitOf(card)]}`}
      role="img"
    >
      <b>{RANKS[rankOf(card)]}</b>
      <span>{SUITS[suitOf(card)]}</span>
      <i>{SUITS[suitOf(card)]}</i>
    </div>
  );
}

function Board() {
  const t = store.state.value!;
  const drag = useRef<{ id: number; from: Spot; count: number; x: number; y: number; moved: boolean } | null>(null);
  const held = picked.value;
  const moved = offset.value;

  /** The column, cell or home pile under a point. */
  const spotAt = (x: number, y: number): Spot | null => {
    for (const el of document.elementsFromPoint(x, y)) {
      if (el.closest('.card--held')) continue;
      const d = (el.closest('[data-spot]') as HTMLElement | null)?.dataset.spot;
      if (d) return JSON.parse(d) as Spot;
    }
    return null;
  };

  const onDown = (e: PointerEvent) => {
    if (drag.current || store.won.value) return;
    const el = (e.target as Element).closest('[data-spot]') as HTMLElement | null;
    if (!el) return void (picked.value = null);
    const spot = JSON.parse(el.dataset.spot!) as Spot;
    // A card already chosen: this tap says where it goes.
    if (held && !same(held.from, spot) && play({ from: held.from, to: spot, count: held.count })) {
      picked.value = null;
      return;
    }
    const depth = (e.target as Element).closest('[data-depth]') as HTMLElement | null;
    const count = depth ? Number(depth.dataset.depth) : 1;
    if (!carried(t, spot, count)) {
      picked.value = null;
      return;
    }
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, from: spot, count, x: e.clientX, y: e.clientY, moved: false };
    haptic.tap();
  };
  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const by = { x: e.clientX - d.x, y: e.clientY - d.y };
    if (!d.moved && Math.hypot(by.x, by.y) < 8) return;
    d.moved = true;
    picked.value = { from: d.from, count: d.count };
    offset.value = by;
  };
  const onUp = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    offset.value = null;
    if (e.type !== 'pointerup') return void (picked.value = null);
    if (d.moved) {
      const to = spotAt(e.clientX, e.clientY);
      if (to) play({ from: d.from, to, count: d.count });
      picked.value = null;
      return;
    }
    // A tap: move it straight away if there's an obvious place, else keep hold.
    if (held && same(held.from, d.from) && held.count === d.count) picked.value = null;
    else picked.value = quickMove(d.from, d.count) ? null : { from: d.from, count: d.count };
  };

  const heldStyle = (on: boolean) => (on && moved ? { transform: `translate(${moved.x}px, ${moved.y}px)` } : undefined);
  const isHeld = (from: Spot, depth: number) => !!held && same(held.from, from) && depth <= held.count;
  const longest = Math.max(...t.columns.map((c) => c.length));

  return (
    <div class="freecell" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      <div class="freecell__top">
        {t.free.map((c, cell) => {
          const on = isHeld({ cell }, 1);
          return (
            <div key={cell} class="slot" data-spot={JSON.stringify({ cell })} aria-label={`Free cell ${cell + 1}`}>
              {c >= 0 && <Card card={c} class={on ? 'card--held' : ''} style={heldStyle(on)} />}
            </div>
          );
        })}
        <div class="freecell__gap" />
        {t.home.map((h, suit) => (
          <div key={suit} class="slot slot--home" data-spot={JSON.stringify({ home: true })} aria-label={`${NAMES[suit]} home`}>
            {h ? <Card card={(h - 1) * 4 + suit} /> : <span class="slot__suit">{SUITS[suit]}</span>}
          </div>
        ))}
      </div>
      {/* Long columns close up so they still fit. */}
      <div class="freecell__columns" style={{ '--step': String(Math.min(0.42, 4.6 / Math.max(1, longest - 1))) }}>
        {t.columns.map((col, i) => (
          <div key={i} class="column" data-spot={JSON.stringify({ col: i })} aria-label={`Column ${i + 1}`}>
            {col.map((c, row) => {
              const depth = col.length - row;
              const on = isHeld({ col: i }, depth);
              return (
                <div key={c} class="column__card" data-depth={depth} style={{ top: `calc(${row} * var(--step) * var(--h))`, zIndex: on && moved ? 50 + row : row }}>
                  <Card card={c} class={on ? 'card--held' : ''} style={heldStyle(on)} />
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {note.value && <div class="toast">{note.value}</div>}
    </div>
  );
}

function hint() {
  const t = store.state.value;
  if (!t) return;
  const path = solveTable(t, 60_000);
  if (!path) {
    note.value = "No way found from here. Try undoing a few moves.";
    return;
  }
  picked.value = null;
  store.hint(autoHome(apply(t, path[0])!));
}

export function FreecellGame() {
  const p = store.puzzle.value;
  const t = store.state.value;
  return (
    <Screen
      store={store}
      name="FreeCell"
      variants={VARIANTS}
      onHint={hint}
      tools={
        <ToolButton label="Restart" onPress={() => store.play(autoHome(initialTable(p!)))} disabled={store.won.value || !store.history.value.length}>
          <RestartIcon />
        </ToolButton>
      }
    >
      {p && t && <Board />}
    </Screen>
  );
}
