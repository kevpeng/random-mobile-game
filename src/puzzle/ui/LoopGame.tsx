import { haptic } from '../../shared/haptics';
import { ClearIcon } from '../../shared/icons';
import { sound } from '../../shared/sound';
import { ToolButton } from '../../shared/ToolButton';
import { BLOCKED, LINE, loopGrid, loopSolved, NONE, type LoopPuzzle } from '../games/loop';
import { createStore } from '../store';
import { Screen } from './Screen';

const store = createStore<LoopPuzzle, number[]>({
  id: 'loop',
  defaultVariant: '5',
  variantOf: (p) => String(p.size),
  initial: (p) => new Array(loopGrid(p.size).edges).fill(NONE),
  solved: loopSolved,
  touched: (_p, s) => s.some(Boolean),
});

const VARIANTS = [
  { id: '5', label: '5×5', title: '5×5' },
  { id: '7', label: '7×7', title: '7×7' },
  { id: '9', label: '9×9', title: '9×9' },
];

const PAD = 0.3;

function Board() {
  const p = store.puzzle.value!;
  const s = store.state.value!;
  const n = p.size;
  const g = loopGrid(n);
  const dot = (d: number) => ({ x: d % (n + 1), y: Math.floor(d / (n + 1)) });
  const middle = (e: number) => {
    const a = dot(g.ends[e][0]), b = dot(g.ends[e][1]);
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };

  const onDown = (e: PointerEvent) => {
    if (store.won.value) return;
    const rect = (e.currentTarget as Element).getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * (n + 2 * PAD) - PAD;
    const y = ((e.clientY - rect.top) / rect.height) * (n + 2 * PAD) - PAD;
    // Whichever edge's middle is closest: every edge gets a diamond to tap.
    let best = -1, far = 0.75;
    for (let k = 0; k < g.edges; k++) {
      const m = middle(k);
      const d = Math.abs(m.x - x) + Math.abs(m.y - y);
      if (d < far) [best, far] = [k, d];
    }
    if (best < 0) return;
    haptic.tap();
    sound.mark();
    const next = s.slice();
    next[best] = (s[best] + 1) % 3;
    store.play(next);
  };

  return (
    <div class={`board grid-svg loop${store.won.value ? ' loop--won' : ''}`}>
      <svg viewBox={`${-PAD} ${-PAD} ${n + 2 * PAD} ${n + 2 * PAD}`} onPointerDown={onDown} role="application" aria-label={`${n} by ${n} Loop board`}>
        {p.clues.map((c, i) => {
          if (c < 0) return null;
          const on = g.sides[i].filter((e) => s[e] === LINE).length;
          return (
            <text key={i} x={(i % n) + 0.5} y={Math.floor(i / n) + 0.5} class={`loop__clue${on === c ? ' loop__clue--done' : on > c ? ' loop__clue--over' : ''}`}>
              {c}
            </text>
          );
        })}
        {s.map((v, k) => {
          const a = dot(g.ends[k][0]), b = dot(g.ends[k][1]), m = middle(k);
          return v === LINE ? (
            <line key={k} data-edge={k} class="loop__line" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
          ) : v === BLOCKED ? (
            <path key={k} data-edge={k} class="loop__cross" d={`M${m.x - 0.09} ${m.y - 0.09}l0.18 0.18m0 -0.18l-0.18 0.18`} />
          ) : (
            <line key={k} data-edge={k} class="loop__empty" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
          );
        })}
        {Array.from({ length: (n + 1) ** 2 }, (_, d) => (
          <circle key={d} class="loop__dot" cx={dot(d).x} cy={dot(d).y} r="0.08" />
        ))}
      </svg>
    </div>
  );
}

/** Removes a wrong line if there is one, otherwise draws a right one. */
function hint() {
  const p = store.puzzle.value;
  const s = store.state.value;
  if (!p || !s) return;
  const all = [...s.keys()];
  const wrong = all.filter((e) => (s[e] === LINE && !p.solution[e]) || (s[e] === BLOCKED && p.solution[e]));
  const pool = wrong.length ? wrong : all.filter((e) => p.solution[e] && s[e] !== LINE);
  if (!pool.length) return;
  const e = pool[Math.floor(Math.random() * pool.length)];
  const next = s.slice();
  next[e] = p.solution[e] ? LINE : BLOCKED;
  store.hint(next);
}

export function LoopGame() {
  const p = store.puzzle.value;
  const s = store.state.value;
  return (
    <Screen
      store={store}
      name="Loop"
      variants={VARIANTS}
      onHint={hint}
      tools={
        <ToolButton label="Clear" onPress={() => store.play(s!.map(() => NONE))} disabled={store.won.value || !s?.some(Boolean)}>
          <ClearIcon />
        </ToolButton>
      }
    >
      {p && s && <Board />}
    </Screen>
  );
}
