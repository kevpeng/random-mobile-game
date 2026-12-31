import { signal } from '@preact/signals';
import { useRef } from 'preact/hooks';
import { haptic } from '../../shared/haptics';
import { ClearIcon } from '../../shared/icons';
import { sound } from '../../shared/sound';
import { ToolButton } from '../../shared/ToolButton';
import { dotsOf, extend, joined, linkSolved, type LinkPuzzle } from '../games/link';
import { createStore } from '../store';
import { Screen } from './Screen';

const store = createStore<LinkPuzzle, number[][]>({
  id: 'link',
  defaultVariant: '6',
  variantOf: (p) => String(p.size),
  initial: (p) => p.solution.map(() => []),
  solved: linkSolved,
  touched: (_p, s) => s.some((path) => path.length > 1),
});

const VARIANTS = [5, 6, 7, 8].map((n) => ({ id: String(n), label: `${n}×${n}`, title: `${n}×${n}` }));

const colour = (k: number) => `var(--c${[0, 6, 3, 2, 8, 1, 5, 9, 4, 10][k % 10]})`;

/** The loose end under the finger, between two squares. */
const tip = signal<{ k: number; x: number; y: number } | null>(null);

function Board() {
  const p = store.puzzle.value!;
  const s = store.state.value!;
  const n = p.size;
  const drag = useRef<{ id: number; k: number; before: number[][]; rect: DOMRect } | null>(null);
  const center = (i: number) => ({ x: (i % n) + 0.5, y: Math.floor(i / n) + 0.5 });
  const point = (rect: DOMRect, e: PointerEvent) => ({
    x: ((e.clientX - rect.left) / rect.width) * n,
    y: ((e.clientY - rect.top) / rect.height) * n,
  });

  /** Pulls colour k's loose end toward the finger, a square at a time. */
  const pull = (k: number, x: number, y: number) => {
    for (let guard = 0; guard < 2 * n; guard++) {
      const paths = store.state.value!;
      const path = paths[k];
      const head = path[path.length - 1];
      const at = center(head);
      const dx = x - at.x, dy = y - at.y;
      const r = Math.floor(head / n), c = head % n;
      const across = { cell: dx > 0 ? (c < n - 1 ? head + 1 : -1) : c > 0 ? head - 1 : -1, far: Math.abs(dx), h: true };
      const down = { cell: dy > 0 ? (r < n - 1 ? head + n : -1) : r > 0 ? head - n : -1, far: Math.abs(dy), h: false };
      const way = (across.far > down.far ? [across, down] : [down, across]).find(
        (w) => w.far > 0.04 && w.cell >= 0 && extend(p, paths, k, w.cell),
      );
      if (!way || store.won.value) break;
      if (way.far > 0.52) {
        store.set(extend(p, paths, k, way.cell)!);
        haptic.tap();
        sound.mark();
        continue;
      }
      tip.value = way.h ? { k, x: at.x + dx, y: at.y } : { k, x: at.x, y: at.y + dy };
      return;
    }
    tip.value = null;
  };

  const onDown = (e: PointerEvent) => {
    if (drag.current || store.won.value) return;
    const el = e.currentTarget as Element;
    const rect = el.getBoundingClientRect();
    const { x, y } = point(rect, e);
    if (x < 0 || y < 0 || x >= n || y >= n) return;
    const cell = Math.floor(y) * n + Math.floor(x);
    // Start at a dot (afresh), or pick a path up anywhere along it.
    let k = dotsOf(p).findIndex((d) => d.includes(cell));
    let next: number[][];
    if (k >= 0) next = s.map((path, i) => (i === k ? [cell] : path));
    else {
      k = s.findIndex((path) => path.includes(cell));
      if (k < 0) return;
      next = s.map((path, i) => (i === k ? path.slice(0, path.indexOf(cell) + 1) : path));
    }
    el.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, k, before: s, rect };
    haptic.tap();
    store.set(next);
  };
  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const events = e.getCoalescedEvents?.() ?? [e];
    for (const ev of events.length ? events : [e]) {
      const { x, y } = point(d.rect, ev);
      pull(d.k, x, y);
    }
    if (linkSolved(p, store.state.value!)) onUp(e);
  };
  const onUp = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    tip.value = null;
    store.commit(d.before);
  };

  const end = tip.value;
  return (
    <div class="board grid-svg link">
      <svg
        viewBox={`0 0 ${n} ${n}`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        role="application"
        aria-label={`${n} by ${n} Link board, ${s.flat().length} of ${n * n} squares filled`}
      >
        {Array.from({ length: n * n }, (_, i) => {
          const k = s.findIndex((path) => path.includes(i));
          return (
            <rect
              key={i}
              x={i % n}
              y={Math.floor(i / n)}
              width="1"
              height="1"
              class="link__cell"
              style={k >= 0 && joined(p, k, s[k]) ? { fill: `color-mix(in srgb, ${colour(k)} 24%, var(--surface))` } : undefined}
            />
          );
        })}
        {s.map((path, k) => {
          const points = path.map(center);
          if (end?.k === k && points.length) {
            const last = points[points.length - 1], before = points[points.length - 2];
            const retracting = before && (before.x - last.x) * (end.x - last.x) + (before.y - last.y) * (end.y - last.y) > 0;
            if (retracting) points[points.length - 1] = end;
            else points.push(end);
          }
          return points.length > 1 ? (
            <polyline key={k} class="link__line" style={{ stroke: colour(k) }} points={points.map((q) => `${q.x},${q.y}`).join(' ')} />
          ) : null;
        })}
        {dotsOf(p).map((dots, k) =>
          dots.map((c) => <circle key={c} data-i={c} cx={center(c).x} cy={center(c).y} r="0.32" style={{ fill: colour(k) }} />),
        )}
      </svg>
    </div>
  );
}

/** Draws one unfinished colour the way the maker did. */
function hint() {
  const p = store.puzzle.value;
  const s = store.state.value;
  if (!p || !s) return;
  const same = (k: number) => {
    const want = p.solution[k].join();
    return s[k].join() === want || s[k].slice().reverse().join() === want;
  };
  const k = [...s.keys()].find((i) => !same(i));
  if (k === undefined) return;
  const taken = new Set(p.solution[k]);
  store.hint(
    s.map((path, i) => {
      if (i === k) return p.solution[k].slice();
      const cut = path.findIndex((c) => taken.has(c));
      return cut < 0 ? path : path.slice(0, cut);
    }),
  );
}

export function LinkGame() {
  const p = store.puzzle.value;
  const s = store.state.value;
  return (
    <Screen
      store={store}
      name="Link"
      variants={VARIANTS}
      onHint={hint}
      tools={
        <ToolButton label="Clear" onPress={() => store.play(s!.map(() => []))} disabled={store.won.value || !s?.some((q) => q.length > 1)}>
          <ClearIcon />
        </ToolButton>
      }
    >
      {p && s && <Board />}
    </Screen>
  );
}
