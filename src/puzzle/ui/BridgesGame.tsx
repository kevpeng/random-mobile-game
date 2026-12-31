import { signal } from '@preact/signals';
import { useRef } from 'preact/hooks';
import { haptic } from '../../shared/haptics';
import { ClearIcon } from '../../shared/icons';
import { sound } from '../../shared/sound';
import { ToolButton } from '../../shared/ToolButton';
import { bridgesAt, bridgesSolved, crossings, type BridgesPuzzle } from '../games/bridges';
import { createStore } from '../store';
import { Screen } from './Screen';

const store = createStore<BridgesPuzzle, number[]>({
  id: 'bridges',
  defaultVariant: '7',
  variantOf: (p) => String(p.size),
  initial: (p) => p.spans.map(() => 0),
  solved: bridgesSolved,
  touched: (_p, s) => s.some(Boolean),
});

const VARIANTS = [
  { id: '7', label: '7×7', title: '7×7' },
  { id: '9', label: '9×9', title: '9×9' },
  { id: '11', label: '11×11', title: '11×11' },
];

/** The island being dragged from, so it can be lit up. */
const from = signal<number | null>(null);

/** One more bridge on a span (none → one → two → none), if nothing is in the way. */
function cycle(k: number) {
  const p = store.puzzle.value!;
  const s = store.state.value!;
  if (store.won.value) return;
  if (!s[k] && crossings(p.spans)[k].some((j) => s[j])) {
    haptic.conflict();
    sound.conflict();
    return;
  }
  haptic.tap();
  sound.mark();
  const next = s.slice();
  next[k] = (s[k] + 1) % 3;
  store.play(next);
}

function Board() {
  const p = store.puzzle.value!;
  const s = store.state.value!;
  const n = p.size;
  const drag = useRef<{ id: number; island: number; rect: DOMRect; done: boolean } | null>(null);
  const at = (i: number) => ({ x: (p.islands[i].cell % n) + 0.5, y: Math.floor(p.islands[i].cell / n) + 0.5 });
  const point = (rect: DOMRect, e: PointerEvent) => ({
    x: ((e.clientX - rect.left) / rect.width) * n,
    y: ((e.clientY - rect.top) / rect.height) * n,
  });

  const onDown = (e: PointerEvent) => {
    if (drag.current || store.won.value) return;
    const el = e.currentTarget as Element;
    const rect = el.getBoundingClientRect();
    const { x, y } = point(rect, e);
    const island = p.islands.findIndex((_, i) => Math.hypot(at(i).x - x, at(i).y - y) < 0.55);
    if (island >= 0) {
      el.setPointerCapture(e.pointerId);
      drag.current = { id: e.pointerId, island, rect, done: false };
      from.value = island;
      return;
    }
    // A tap between two islands: take the nearest line that passes this square.
    const cell = Math.floor(y) * n + Math.floor(x);
    const near = p.spans
      .map((span, k) => ({ span, k }))
      .filter(({ span }) => span.cells.includes(cell))
      .map(({ span, k }) => ({ k, far: span.horizontal ? Math.abs(y - at(span.a).y) : Math.abs(x - at(span.a).x), on: s[k] > 0 }))
      .sort((a, b) => Number(b.on) - Number(a.on) || a.far - b.far);
    if (near.length) cycle(near[0].k);
  };
  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || d.done) return;
    const { x, y } = point(d.rect, e);
    const a = at(d.island);
    const dx = x - a.x, dy = y - a.y;
    if (Math.hypot(dx, dy) < 0.7) return;
    const horizontal = Math.abs(dx) > Math.abs(dy);
    const k = p.spans.findIndex((span) => {
      if (span.horizontal !== horizontal || (span.a !== d.island && span.b !== d.island)) return false;
      const other = at(span.a === d.island ? span.b : span.a);
      return horizontal ? Math.sign(other.x - a.x) === Math.sign(dx) : Math.sign(other.y - a.y) === Math.sign(dy);
    });
    d.done = true;
    from.value = null;
    if (k >= 0) cycle(k);
  };
  const onUp = (e: PointerEvent) => {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    from.value = null;
  };

  return (
    <div class={`board grid-svg bridges${store.won.value ? ' bridges--won' : ''}`}>
      <svg
        viewBox={`0 0 ${n} ${n}`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        role="application"
        aria-label={`${n} by ${n} Bridges board`}
      >
        {p.spans.map((span, k) => {
          if (!s[k]) return null;
          const a = at(span.a), b = at(span.b);
          return (s[k] === 1 ? [0] : [-0.11, 0.11]).map((o) => (
            <line
              key={`${k}:${o}`}
              class="bridges__line"
              data-span={k}
              x1={a.x + (span.horizontal ? 0 : o)}
              y1={a.y + (span.horizontal ? o : 0)}
              x2={b.x + (span.horizontal ? 0 : o)}
              y2={b.y + (span.horizontal ? o : 0)}
            />
          ));
        })}
        {p.islands.map((island, i) => {
          const have = bridgesAt(p, s, i);
          const state = have === island.need ? ' bridges__island--done' : have > island.need ? ' bridges__island--over' : '';
          return (
            <g key={island.cell} data-island={i} class={`bridges__island${state}${from.value === i ? ' bridges__island--from' : ''}`}>
              <circle cx={at(i).x} cy={at(i).y} r="0.4" />
              <text x={at(i).x} y={at(i).y}>
                {island.need}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Takes away a wrong bridge if there is one, otherwise adds a right one. */
function hint() {
  const p = store.puzzle.value;
  const s = store.state.value;
  if (!p || !s) return;
  const all = [...s.keys()];
  const wrong = all.filter((k) => s[k] > p.solution[k]);
  const pool = wrong.length ? wrong : all.filter((k) => s[k] < p.solution[k]);
  if (!pool.length) return;
  const k = pool[Math.floor(Math.random() * pool.length)];
  const next = s.slice();
  next[k] = p.solution[k];
  store.hint(next);
}

export function BridgesGame() {
  const p = store.puzzle.value;
  const s = store.state.value;
  return (
    <Screen
      store={store}
      name="Bridges"
      variants={VARIANTS}
      onHint={hint}
      tools={
        <ToolButton label="Clear" onPress={() => store.play(s!.map(() => 0))} disabled={store.won.value || !s?.some(Boolean)}>
          <ClearIcon />
        </ToolButton>
      }
    >
      {p && s && <Board />}
    </Screen>
  );
}
