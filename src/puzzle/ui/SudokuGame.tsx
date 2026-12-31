import { signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { haptic } from '../../shared/haptics';
import { ClearIcon, PencilIcon } from '../../shared/icons';
import { sound } from '../../shared/sound';
import { ToolButton } from '../../shared/ToolButton';
import { peersOf, sudokuConflicts, type SudokuPuzzle } from '../games/sudoku';
import { createStore } from '../store';
import { Screen } from './Screen';

interface State {
  values: number[];
  /** Pencil marks, one bit per digit. */
  notes: number[];
}

const store = createStore<SudokuPuzzle, State>({
  id: 'sudoku',
  defaultVariant: 'easy',
  variantOf: (p) => p.level,
  initial: (p) => ({ values: p.givens.slice(), notes: new Array(p.givens.length).fill(0) }),
  solved: (p, s) => s.values.every((v, i) => v === p.solution[i]),
  touched: (p, s) => s.values.some((v, i) => v !== p.givens[i]) || s.notes.some(Boolean),
});

const VARIANTS = [
  { id: 'mini', label: 'Mini', title: 'Mini' },
  { id: 'easy', label: 'Easy', title: 'Easy' },
  { id: 'medium', label: 'Medium', title: 'Medium' },
  { id: 'hard', label: 'Hard', title: 'Hard' },
];

const selected = signal(-1);
const noting = signal(false);

function enter(digit: number) {
  const p = store.puzzle.value;
  const s = store.state.value;
  const i = selected.value;
  if (!p || !s || i < 0 || i >= s.values.length || p.givens[i] || store.won.value) return;
  const values = s.values.slice();
  const notes = s.notes.slice();
  if (digit && noting.value) {
    if (values[i]) return;
    notes[i] ^= 1 << (digit - 1);
  } else {
    values[i] = values[i] === digit ? 0 : digit;
    notes[i] = 0;
    // A placed digit can no longer be a candidate next to it.
    if (values[i]) for (const j of peersOf(p)[i]) notes[j] &= ~(1 << (digit - 1));
  }
  if (values.every((v, j) => v === s.values[j]) && notes.every((v, j) => v === s.notes[j])) return;
  sound.mark();
  store.play({ values, notes });
}

/** Fills the selected cell if it needs it, otherwise a mistake or an empty cell. */
function hint() {
  const p = store.puzzle.value;
  const s = store.state.value;
  if (!p || !s) return;
  const needs = (i: number) => i >= 0 && s.values[i] !== p.solution[i];
  const all = [...s.values.keys()].filter(needs);
  const mistake = all.find((i) => s.values[i]);
  const i = needs(selected.value) ? selected.value : (mistake ?? all[Math.floor(Math.random() * all.length)]);
  if (i === undefined) return;
  const values = s.values.slice();
  const notes = s.notes.slice();
  values[i] = p.solution[i];
  notes[i] = 0;
  for (const j of peersOf(p)[i]) notes[j] &= ~(1 << (values[i] - 1));
  selected.value = i;
  store.hint({ values, notes });
}

function onKey(e: KeyboardEvent) {
  const p = store.puzzle.value;
  if (!p || e.metaKey || e.ctrlKey || e.altKey) return;
  const n = p.size;
  const i = selected.value;
  const move = { ArrowUp: -n, ArrowDown: n, ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (move !== undefined) {
    e.preventDefault();
    const next = i < 0 ? 0 : i + move;
    if (next >= 0 && next < n * n) selected.value = next;
  } else if (Number(e.key) >= 1 && Number(e.key) <= n) enter(Number(e.key));
  else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') enter(0);
  else if (e.key === 'n') noting.value = !noting.value;
}

function Board() {
  const p = store.puzzle.value!;
  const s = store.state.value!;
  const n = p.size;
  const sel = selected.value < n * n ? selected.value : -1;
  const bad = sudokuConflicts(p, s.values);
  const near = sel < 0 ? [] : peersOf(p)[sel];
  return (
    <div class="board sudoku" style={{ '--n': n }} role="grid" aria-label={`${n} by ${n} Sudoku board`}>
      {s.values.map((v, i) => {
        const r = Math.floor(i / n), c = i % n;
        const cls = [
          'cell sudoku__cell',
          p.givens[i] ? 'sudoku__cell--given' : '',
          near.includes(i) ? 'sudoku__cell--near' : '',
          sel >= 0 && v && v === s.values[sel] ? 'sudoku__cell--match' : '',
          i === sel ? 'sudoku__cell--sel' : '',
          bad.has(i) ? 'sudoku__cell--bad' : '',
          c % p.boxW === p.boxW - 1 && c < n - 1 ? 'sudoku__cell--edge-r' : '',
          r % p.boxH === p.boxH - 1 && r < n - 1 ? 'sudoku__cell--edge-b' : '',
        ];
        return (
          <div
            key={i}
            data-i={i}
            class={cls.filter(Boolean).join(' ')}
            onPointerDown={() => {
              haptic.tap();
              selected.value = i;
            }}
          >
            {v ? (
              <span>{v}</span>
            ) : s.notes[i] ? (
              <span class="sudoku__notes" style={{ gridTemplateColumns: `repeat(${p.boxW}, 1fr)` }}>
                {Array.from({ length: n }, (_, d) => (
                  <i key={d}>{s.notes[i] & (1 << d) ? d + 1 : ''}</i>
                ))}
              </span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

export function SudokuGame() {
  useEffect(() => {
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const p = store.puzzle.value;
  const s = store.state.value;
  const i = selected.value;
  const editable = !!p && !!s && i >= 0 && i < s.values.length && !p.givens[i] && !store.won.value;
  return (
    <Screen
      store={store}
      name="Sudoku"
      variants={VARIANTS}
      rules="Fill the grid so every row, column and box holds each digit once. Tap a cell, then a number. Turn on Notes to pencil in candidates. Mini is 6×6."
      onHint={hint}
      toolCount={5}
      tools={
        <>
          <ToolButton label="Erase" onPress={() => enter(0)} disabled={!editable || (!s!.values[i] && !s!.notes[i])}>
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
              <button
                key={d}
                // All of a digit placed: nothing left to do with it.
                class={s.values.filter((v) => v === d).length >= p.size ? 'pad--done' : ''}
                onPointerDown={() => haptic.tap()}
                onClick={() => enter(d)}
              >
                {d}
              </button>
            ))}
          </div>
        </div>
      )}
    </Screen>
  );
}
