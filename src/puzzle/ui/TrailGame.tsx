import { signal } from '@preact/signals';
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

/** Where the finger has pulled the end of the line to, between two squares. */
const tip = signal<{ x: number; y: number } | null>(null);

const center = (n: number, i: number) => ({ x: (i % n) + 0.5, y: Math.floor(i / n) + 0.5 });

/**
 * Pulls the head toward the finger at (x, y), in squares. Past half way to the
 * next square the head moves on; heading back it gives the square up. The line
 * is drawn to the finger's position in between, so it never jumps.
 */
function pull(x: number, y: number): void {
  const p = store.puzzle.value!;
  const n = p.size;
  for (let guard = 0; guard < 2 * n; guard++) {
    const path = store.state.value!;
    const head = path[path.length - 1];
    const prev = path[path.length - 2];
    const at = center(n, head);
    const dx = x - at.x, dy = y - at.y;
    const r = Math.floor(head / n), c = head % n;
    const across = { cell: dx > 0 ? (c < n - 1 ? head + 1 : -1) : c > 0 ? head - 1 : -1, far: Math.abs(dx), h: true };
    const down = { cell: dy > 0 ? (r < n - 1 ? head + n : -1) : r > 0 ? head - n : -1, far: Math.abs(dy), h: false };
    // The stronger direction first; if the path can't go there, the other one.
    const way = (across.far > down.far ? [across, down] : [down, across]).find(
      (w) => w.far > 0.04 && w.cell >= 0 && (w.cell === prev || canExtend(p, path, w.cell)),
    );
    if (!way || store.won.value) {
      tip.value = null;
      return;
    }
    const back = way.cell === prev;
    if (way.far > (back ? 0.55 : 0.5)) {
      store.set(back ? path.slice(0, -1) : [...path, way.cell]);
      feedback();
      continue;
    }
    tip.value = way.h ? { x: at.x + dx, y: at.y } : { x: at.x, y: at.y + dy };
    return;
  }
}

function Board() {
  const p = store.puzzle.value!;
  const path = store.state.value!;
  const n = p.size;
  const drag = useRef<{ id: number; before: number[]; rect: DOMRect } | null>(null);

  const point = (rect: DOMRect, e: PointerEvent) => ({
    x: ((e.clientX - rect.left) / rect.width) * n,
    y: ((e.clientY - rect.top) / rect.height) * n,
  });

  const onDown = (e: PointerEvent) => {
    if (drag.current || store.won.value) return;
    const el = e.currentTarget as HTMLElement;
    const rect = el.getBoundingClientRect();
    const { x, y } = point(rect, e);
    if (x < 0 || y < 0 || x >= n || y >= n) return;
    el.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, before: path, rect };
    // Tapping the path cuts it back to that cell.
    const at = path.indexOf(Math.floor(y) * n + Math.floor(x));
    if (at >= 0 && at < path.length - 1) {
      store.set(path.slice(0, at + 1));
      feedback();
    }
    pull(x, y);
  };

  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const events = e.getCoalescedEvents?.() ?? [e];
    for (const ev of events.length ? events : [e]) {
      const { x, y } = point(d.rect, ev);
      pull(x, y);
    }
    if (trailSolved(p, store.state.value!)) onUp(e);
  };

  const onUp = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    drag.current = null;
    tip.value = null;
    store.commit(d.before);
  };

  const points = path.map((i) => center(n, i));
  const end = tip.value;
  if (end) {
    const last = points[points.length - 1], before = points[points.length - 2];
    // Pulling back along the last step shortens it instead of adding to it.
    const retracting = before && (before.x - last.x) * (end.x - last.x) + (before.y - last.y) * (end.y - last.y) > 0;
    if (retracting) points[points.length - 1] = end;
    else points.push(end);
  }
  const head = end ?? points[points.length - 1];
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
        <polyline class="trail__line" points={points.map((q) => `${q.x},${q.y}`).join(' ')} />
        <circle class="trail__head" cx={head.x} cy={head.y} r="0.3" />
        {p.stops.map((c, k) => (
          <g key={c} class={`trail__stop${path.includes(c) ? ' trail__stop--on' : ''}`}>
            <circle cx={center(n, c).x} cy={center(n, c).y} r="0.3" />
            <text x={center(n, c).x} y={center(n, c).y}>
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
