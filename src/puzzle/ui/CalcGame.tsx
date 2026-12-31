import { signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { haptic } from '../../shared/haptics';
import { ClearIcon, PencilIcon } from '../../shared/icons';
import { sound } from '../../shared/sound';
import { ToolButton } from '../../shared/ToolButton';
import { calcConflicts, type CalcPuzzle } from '../games/calc';
import { createStore } from '../store';
import { Screen } from './Screen';

interface State {
  values: number[];
  notes: number[];
}

const store = createStore<CalcPuzzle, State>({
  id: 'calc',
  defaultVariant: '4',
  variantOf: (p) => String(p.size),
  initial: (p) => ({ values: new Array(p.size ** 2).fill(0), notes: new Array(p.size ** 2).fill(0) }),
  solved: (p, s) => s.values.every(Boolean) && calcConflicts(p, s.values).size === 0,
  touched: (_p, s) => s.values.some(Boolean) || s.notes.some(Boolean),
});

const VARIANTS = [4, 5, 6, 7].map((n) => ({ id: String(n), label: `${n}×${n}`, title: `${n}×${n}` }));

const selected = signal(-1);
const noting = signal(false);

function enter(digit: number) {
  const p = store.puzzle.value;
  const s = store.state.value;
  const i = selected.value;
  if (!p || !s || i < 0 || i >= s.values.length || store.won.value) return;
  const n = p.size;
  const values = s.values.slice();
  const notes = s.notes.slice();
  if (digit && noting.value) {
    if (values[i]) return;
    notes[i] ^= 1 << (digit - 1);
  } else {
    values[i] = values[i] === digit ? 0 : digit;
    notes[i] = 0;
    if (values[i]) {
      for (let k = 0; k < n; k++) {
        for (const j of [Math.floor(i / n) * n + k, k * n + (i % n)]) notes[j] &= ~(1 << (digit - 1));
      }
    }
  }
  if (values.every((v, j) => v === s.values[j]) && notes.every((v, j) => v === s.notes[j])) return;
  sound.mark();
  store.play({ values, notes });
}

function hint() {
  const p = store.puzzle.value;
  const s = store.state.value;
  if (!p || !s) return;
  const needs = (i: number) => i >= 0 && s.values[i] !== p.solution[i];
  const all = [...s.values.keys()].filter(needs);
  const i = needs(selected.value) ? selected.value : (all.find((j) => s.values[j]) ?? all[Math.floor(Math.random() * all.length)]);
  if (i === undefined) return;
  const values = s.values.slice();
  const notes = s.notes.slice();
  values[i] = p.solution[i];
  notes[i] = 0;
  selected.value = i;
  store.hint({ values, notes });
}

function onKey(e: KeyboardEvent) {
  const p = store.puzzle.value;
  if (!p || e.metaKey || e.ctrlKey || e.altKey) return;
  if (Number(e.key) >= 1 && Number(e.key) <= p.size) enter(Number(e.key));
  else if (e.key === 'Backspace' || e.key === 'Delete') enter(0);
}

function Board() {
  const p = store.puzzle.value!;
  const s = store.state.value!;
  const n = p.size;
  const bad = calcConflicts(p, s.values);
  const cage = new Array<number>(n * n);
  p.cages.forEach((c, k) => c.cells.forEach((i) => (cage[i] = k)));
  return (
    <div class="board sudoku calc" style={{ '--n': n }} role="grid" aria-label={`${n} by ${n} Calc board`}>
      {s.values.map((v, i) => {
        const k = cage[i];
        const first = p.cages[k].cells[0] === i;
        const edges = [
          i >= n && cage[i - n] !== k ? 'inset 0 1.5px 0 var(--fg)' : '',
          i < n * (n - 1) && cage[i + n] !== k ? 'inset 0 -1.5px 0 var(--fg)' : '',
          i % n > 0 && cage[i - 1] !== k ? 'inset 1.5px 0 0 var(--fg)' : '',
          i % n < n - 1 && cage[i + 1] !== k ? 'inset -1.5px 0 0 var(--fg)' : '',
        ].filter(Boolean);
        return (
          <div
            key={i}
            data-i={i}
            class={`cell sudoku__cell calc__cell${i === selected.value ? ' sudoku__cell--sel' : ''}${bad.has(i) ? ' sudoku__cell--bad' : ''}`}
            style={{ boxShadow: edges.join(',') || 'none' }}
            onPointerDown={() => {
              haptic.tap();
              selected.value = i;
            }}
          >
            {first && (
              <small class="calc__label">
                {p.cages[k].target}
                {p.cages[k].op}
              </small>
            )}
            {v ? (
              <span>{v}</span>
            ) : s.notes[i] ? (
              <span class="calc__notes">
                {Array.from({ length: n }, (_, d) => (s.notes[i] & (1 << d) ? d + 1 : '')).join('')}
              </span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

export function CalcGame() {
  useEffect(() => {
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const p = store.puzzle.value;
  const s = store.state.value;
  const i = selected.value;
  const filled = !!s && i >= 0 && i < s.values.length && !!(s.values[i] || s.notes[i]);
  return (
    <Screen
      store={store}
      name="Calc"
      variants={VARIANTS}
      onHint={hint}
      toolCount={5}
      tools={
        <>
          <ToolButton label="Erase" onPress={() => enter(0)} disabled={!filled || store.won.value}>
            <ClearIcon />
          </ToolButton>
          <ToolButton label={noting.value ? 'Notes on' : 'Notes'} onPress={() => (noting.value = !noting.value)} disabled={store.won.value}>
            <PencilIcon />
          </ToolButton>
        </>
      }
    >
      {p && s && (
        <div class="sudoku-wrap">
          <Board />
          <div class={`pad${noting.value ? ' pad--notes' : ''}`} style={{ gridTemplateColumns: `repeat(${p.size}, 1fr)` }}>
            {Array.from({ length: p.size }, (_, d) => d + 1).map((d) => (
              <button key={d} onPointerDown={() => haptic.tap()} onClick={() => enter(d)}>
                {d}
              </button>
            ))}
          </div>
        </div>
      )}
    </Screen>
  );
}
