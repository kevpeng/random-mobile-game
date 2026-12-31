import { signal } from '@preact/signals';
import { useRef } from 'preact/hooks';
import { haptic } from '../../shared/haptics';
import { ClearIcon, Cross, FillIcon } from '../../shared/icons';
import { sound } from '../../shared/sound';
import { ToolButton } from '../../shared/ToolButton';
import { BLANK, clue, CROSS, FILL, nonogramSolved, type NonogramPuzzle } from '../games/nonogram';
import { createStore } from '../store';
import { Screen } from './Screen';

const store = createStore<NonogramPuzzle, number[]>({
  id: 'nonogram',
  defaultVariant: '10',
  variantOf: (p) => String(p.size),
  initial: (p) => new Array(p.size * p.size).fill(BLANK),
  solved: nonogramSolved,
  touched: (_p, s) => s.some((v) => v !== BLANK),
});

const VARIANTS = [
  { id: '5', label: '5×5', title: '5×5' },
  { id: '10', label: '10×10', title: '10×10' },
  { id: '15', label: '15×15', title: '15×15' },
];

/** What a tap puts down: a filled square or a ✕. */
const brush = signal(FILL);

function Clue(props: { runs: number[]; line: number[] }) {
  const done = clue(props.line).join() === props.runs.join();
  return (
    <div class={done ? 'nono__clue nono__clue--done' : 'nono__clue'}>
      {(props.runs.length ? props.runs : [0]).map((v, i) => (
        <b key={i}>{v}</b>
      ))}
    </div>
  );
}

function Board() {
  const p = store.puzzle.value!;
  const s = store.state.value!;
  const n = p.size;
  // One stroke paints one value over squares that started out like the first.
  const drag = useRef<{ id: number; before: number[]; from: number; to: number; rect: DOMRect } | null>(null);

  const cellAt = (rect: DOMRect, x: number, y: number) => {
    const c = Math.floor(((x - rect.left) / rect.width) * n), r = Math.floor(((y - rect.top) / rect.height) * n);
    return r < 0 || r >= n || c < 0 || c >= n ? -1 : r * n + c;
  };
  const paint = (i: number) => {
    const d = drag.current!;
    const cells = store.state.value!;
    if (i < 0 || cells[i] !== d.from || d.from === d.to) return;
    const next = cells.slice();
    next[i] = d.to;
    store.set(next);
    haptic.tap();
    sound.mark();
  };
  const onDown = (e: PointerEvent) => {
    if (drag.current || store.won.value) return;
    const el = e.currentTarget as HTMLElement;
    const rect = el.getBoundingClientRect();
    const i = cellAt(rect, e.clientX, e.clientY);
    if (i < 0) return;
    el.setPointerCapture(e.pointerId);
    const from = s[i];
    drag.current = { id: e.pointerId, before: s, from, to: from === brush.value ? BLANK : brush.value, rect };
    paint(i);
  };
  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const events = e.getCoalescedEvents?.() ?? [e];
    for (const ev of events.length ? events : [e]) if (!store.won.value) paint(cellAt(d.rect, ev.clientX, ev.clientY));
  };
  const onUp = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    store.commit(d.before);
  };

  const line = (at: (i: number) => number) => Array.from({ length: n }, (_, i) => s[at(i)]);
  return (
    <div class={`nono${store.won.value ? ' nono--won' : ''}`} style={{ '--n': n }}>
      <div />
      <div class="nono__cols">
        {p.cols.map((runs, c) => (
          <Clue key={c} runs={runs} line={line((i) => i * n + c)} />
        ))}
      </div>
      <div class="nono__rows">
        {p.rows.map((runs, r) => (
          <Clue key={r} runs={runs} line={line((i) => r * n + i)} />
        ))}
      </div>
      <div
        class="nono__grid"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onContextMenu={(e) => e.preventDefault()}
        role="grid"
        aria-label={`${n} by ${n} Nonogram board`}
      >
        {s.map((v, i) => (
          <div
            key={i}
            data-i={i}
            class={[
              'nono__cell',
              v === FILL ? 'nono__cell--fill' : '',
              (i % n) % 5 === 4 && i % n < n - 1 ? 'nono__cell--edge-r' : '',
              Math.floor(i / n) % 5 === 4 && i < n * (n - 1) ? 'nono__cell--edge-b' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            {v === CROSS && <Cross />}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Fixes a wrong square if there is one, otherwise reveals one. */
function hint() {
  const p = store.puzzle.value;
  const s = store.state.value;
  if (!p || !s) return;
  const want = (i: number) => (p.solution[i] === FILL ? FILL : CROSS);
  const all = [...s.keys()];
  const wrong = all.filter((i) => s[i] !== BLANK && s[i] !== want(i));
  const missing = all.filter((i) => s[i] === BLANK && want(i) === FILL);
  const pool = wrong.length ? wrong : missing;
  if (!pool.length) return;
  const i = pool[Math.floor(Math.random() * pool.length)];
  const next = s.slice();
  next[i] = want(i);
  store.hint(next);
}

export function NonogramGame() {
  const p = store.puzzle.value;
  const s = store.state.value;
  const filling = brush.value === FILL;
  return (
    <Screen
      store={store}
      name="Nonogram"
      variants={VARIANTS}
      rules="The numbers beside each row and column are the lengths of its runs of filled squares, in order, with at least one gap between runs. Tap or drag to fill. Switch to ✕ to mark squares you know are empty."
      onHint={hint}
      toolCount={5}
      tools={
        <>
          <ToolButton label={filling ? 'Fill' : 'Mark ✕'} onPress={() => (brush.value = filling ? CROSS : FILL)} disabled={store.won.value}>
            {filling ? <FillIcon /> : <Cross />}
          </ToolButton>
          <ToolButton
            label="Clear"
            onPress={() => store.play(s!.map(() => BLANK))}
            disabled={store.won.value || !s || !s.some(Boolean)}
          >
            <ClearIcon />
          </ToolButton>
        </>
      }
    >
      {p && s && <Board />}
    </Screen>
  );
}
