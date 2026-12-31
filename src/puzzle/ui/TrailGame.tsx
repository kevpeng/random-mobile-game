import { useRef } from 'preact/hooks';
import { ClearIcon } from '../../shared/icons';
import { haptic } from '../../shared/haptics';
import { sound } from '../../shared/sound';
import { ToolButton } from '../../shared/ToolButton';
import { canExtend, trailSolved, type TrailPuzzle } from '../games/trail';
import { createStore } from '../store';
import { Screen } from './Screen';

const store = createStore<TrailPuzzle, number[]>({
  id: 'trail',
  defaultVariant: '6',
  variantOf: (p) => String(p.size),
  initial: (p) => [p.stops[0]],
  solved: trailSolved,
  touched: (_p, s) => s.length > 1,
});

const VARIANTS = [
  { id: '5', label: '5×5', title: '5×5' },
  { id: '6', label: '6×6', title: '6×6' },
  { id: '7', label: '7×7', title: '7×7' },
];

function feedback() {
  haptic.tap();
  sound.mark();
}

/**
 * Moves the head toward `cell`: back along the path, or forward in a straight
 * line (so a fast swipe doesn't have to touch every cell).
 */
function dragTo(cell: number) {
  const p = store.puzzle.value!;
  let path = store.state.value!;
  const n = p.size;
  if (cell === path[path.length - 2]) {
    store.set(path.slice(0, -1));
    feedback();
    return;
  }
  const head = path[path.length - 1];
  const dr = Math.floor(cell / n) - Math.floor(head / n), dc = (cell % n) - (head % n);
  if (cell === head || (dr && dc)) return;
  const step = Math.sign(dr) * n + Math.sign(dc);
  let moved = false;
  for (let i = head + step; ; i += step) {
    if (!canExtend(p, path, i)) break;
    path = [...path, i];
    moved = true;
    if (i === cell) break;
  }
  if (moved) {
    store.set(path);
    feedback();
  }
}

function Board() {
  const p = store.puzzle.value!;
  const path = store.state.value!;
  const n = p.size;
  const drag = useRef<{ id: number; before: number[]; rect: DOMRect } | null>(null);

  const cellAt = (rect: DOMRect, x: number, y: number, slack: number): number => {
    const fx = ((x - rect.left) / rect.width) * n, fy = ((y - rect.top) / rect.height) * n;
    const c = Math.floor(fx), r = Math.floor(fy);
    if (r < 0 || r >= n || c < 0 || c >= n) return -1;
    // Ignore the very edges so a slightly wobbly swipe doesn't turn corners.
    return Math.abs(fx - c - 0.5) > slack || Math.abs(fy - r - 0.5) > slack ? -1 : r * n + c;
  };

  const onDown = (e: PointerEvent) => {
    if (drag.current || store.won.value) return;
    const el = e.currentTarget as HTMLElement;
    const rect = el.getBoundingClientRect();
    const i = cellAt(rect, e.clientX, e.clientY, 0.5);
    if (i < 0) return;
    el.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, before: path, rect };
    const at = path.indexOf(i);
    if (at >= 0) {
      // Tapping the path cuts it back to that cell.
      if (at < path.length - 1) {
        store.set(path.slice(0, at + 1));
        feedback();
      }
    } else dragTo(i);
  };

  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const events = e.getCoalescedEvents?.() ?? [e];
    for (const ev of events.length ? events : [e]) {
      const i = cellAt(d.rect, ev.clientX, ev.clientY, 0.42);
      if (i >= 0 && !store.won.value) dragTo(i);
    }
    if (trailSolved(p, store.state.value!)) onUp(e);
  };

  const onUp = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    store.commit(d.before);
  };

  const at = (i: number) => ({ x: (i % n) + 0.5, y: Math.floor(i / n) + 0.5 });
  const head = at(path[path.length - 1]);
  return (
    <div
      class={`board trail${store.won.value ? ' trail--won' : ''}`}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onContextMenu={(e) => e.preventDefault()}
      aria-label={`${n} by ${n} Trail board, ${path.length} of ${n * n} cells filled`}
      role="application"
    >
      <svg viewBox={`0 0 ${n} ${n}`}>
        {Array.from({ length: n * n }, (_, i) => (
          <rect
            key={i}
            data-i={i}
            x={i % n}
            y={Math.floor(i / n)}
            width="1"
            height="1"
            class={path.includes(i) ? 'trail__cell trail__cell--on' : 'trail__cell'}
          />
        ))}
        <polyline class="trail__line" points={path.map((i) => `${at(i).x},${at(i).y}`).join(' ')} />
        <circle class="trail__head" cx={head.x} cy={head.y} r="0.3" />
        {p.stops.map((c, k) => (
          <g key={c} class={`trail__stop${path.includes(c) ? ' trail__stop--on' : ''}`}>
            <circle cx={at(c).x} cy={at(c).y} r="0.3" />
            <text x={at(c).x} y={at(c).y}>
              {k + 1}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

/** Cuts back to the last correct cell, then draws a few more. */
function hint() {
  const p = store.puzzle.value;
  const path = store.state.value;
  if (!p || !path) return;
  let good = 0;
  while (good < path.length && path[good] === p.solution[good]) good++;
  let end = good;
  while (end < p.solution.length && end < good + 4) {
    end++;
    if (p.stops.includes(p.solution[end - 1])) break;
  }
  store.hint(p.solution.slice(0, end));
}

export function TrailGame() {
  const p = store.puzzle.value;
  const s = store.state.value;
  return (
    <Screen
      store={store}
      name="Trail"
      variants={VARIANTS}
      rules="Drag from 1 to draw a single path through every cell, passing the numbers in order and finishing on the last one. Drag back, or tap the path, to rewind."
      onHint={hint}
      tools={
        <ToolButton
          label="Clear"
          onPress={() => store.play([p!.stops[0]])}
          disabled={store.won.value || !s || s.length < 2}
        >
          <ClearIcon />
        </ToolButton>
      }
    >
      {p && <Board />}
    </Screen>
  );
}
