import { HowTo } from '../shared/HowTo';
import { useSignal } from '@preact/signals';
import type { Square } from 'chess.js';
import { useEffect, useRef } from 'preact/hooks';
import { BackButton } from '../shared/BackButton';
import { haptic } from '../shared/haptics';
import { ChevronDown, HintIcon, NewIcon } from '../shared/icons';
import { FeedbackToggles } from '../shared/Toggles';
import { ToolButton } from '../shared/ToolButton';
import { parseMove, piecesAfter, positionAt, solverColor, type Level } from './game';
import { clean, hint, hintStage, level, mate, next, openingMove, ply, puzzle, solved, solvedCount, streak, tryMove, wrong } from './store';

const LEVELS: { id: Level; name: string; blurb: string }[] = [
  { id: 'easy', name: 'Easy', blurb: 'under 1100' },
  { id: 'medium', name: 'Medium', blurb: '1100–1500' },
  { id: 'hard', name: 'Hard', blurb: '1500–1900' },
  { id: 'expert', name: 'Expert', blurb: '1900+' },
];
// Solid glyphs for both sides (CSS colours them); \uFE0E stops emoji rendering.
const GLYPHS = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' } as const;
const NAMES = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' } as const;

function Board() {
  const p = puzzle.value!;
  const chess = positionAt(p, ply.value);
  if (mate.value) chess.move(parseMove(mate.value));
  const me = solverColor(p);
  const myTurn = !solved.value && !wrong.value && chess.turn() === me && ply.value % 2 === 1;
  const selected = useSignal<Square | null>(null);
  const promoting = useSignal<{ from: Square; to: Square } | null>(null);
  /** The piece under the finger: where it is, in squares, and what it's over. */
  const held = useSignal<{ from: Square; x: number; y: number; over: Square | null } | null>(null);
  const drag = useRef<{ id: number; from: Square; rect: DOMRect; x: number; y: number; moved: boolean; wasSelected: boolean } | null>(null);

  const played = p[2].split(' ').slice(0, ply.value);
  if (mate.value) played.push(mate.value);
  const last = played.at(-1);
  const lastMove = last ? parseMove(last) : null;
  const answer = hintStage.value && myTurn ? parseMove(p[2].split(' ')[ply.value]) : null;
  const sel = myTurn ? selected.value : null;
  const targets = sel ? chess.moves({ square: sel, verbose: true }).map((m) => m.to) : [];

  // Your side is at the bottom.
  const files = me === 'w' ? 'abcdefgh' : 'hgfedcba';
  const ranks = me === 'w' ? '87654321' : '12345678';
  const squares = [...ranks].flatMap((r) => [...files].map((f) => `${f}${r}` as Square));
  const spot = (sq: Square) => ({ x: files.indexOf(sq[0]), y: ranks.indexOf(sq[1]) });

  const move = (from: Square, to: Square) => {
    selected.value = null;
    const piece = chess.get(from);
    if (piece?.type === 'p' && (to[1] === '8' || to[1] === '1')) promoting.value = { from, to };
    else tryMove(from + to);
  };
  /** The finger's position in squares from the board's top left. */
  const point = (rect: DOMRect, e: PointerEvent) => {
    const x = ((e.clientX - rect.left) / rect.width) * 8;
    const y = ((e.clientY - rect.top) / rect.height) * 8;
    const over = x < 0 || y < 0 || x >= 8 || y >= 8 ? null : squares[Math.floor(y) * 8 + Math.floor(x)];
    return { x, y, over };
  };

  const onDown = (e: PointerEvent) => {
    if (drag.current || !myTurn || promoting.value) return;
    const el = e.currentTarget as HTMLElement;
    const rect = el.getBoundingClientRect();
    const { x, y, over: at } = point(rect, e);
    if (!at) return;
    haptic.tap();
    if (sel && targets.includes(at)) return move(sel, at);
    if (chess.get(at)?.color !== me) return void (selected.value = null);
    el.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, from: at, rect, x, y, moved: false, wasSelected: sel === at };
    selected.value = at;
  };
  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const at = point(d.rect, e);
    // A few pixels of wobble is still a tap.
    if (!d.moved && Math.hypot(at.x - d.x, at.y - d.y) < 0.12) return;
    d.moved = true;
    held.value = { from: d.from, ...at };
  };
  const onUp = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    held.value = null;
    const { over } = point(d.rect, e);
    if (e.type !== 'pointerup') return;
    if (!d.moved) {
      // Tapping the chosen piece again puts it down.
      if (d.wasSelected) selected.value = null;
      return;
    }
    if (over && over !== d.from && chess.moves({ square: d.from, verbose: true }).some((m) => m.to === over)) move(d.from, over);
  };

  const h = held.value;
  const waiting = promoting.value;
  return (
    <>
      <div
        class="board chess"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onContextMenu={(e) => e.preventDefault()}
        role="grid"
        aria-label="Chess board"
      >
        {squares.map((sq, i) => {
          const dark = (Math.floor(i / 8) + i) % 2 === 1;
          const cls = [
            'cell chess__square',
            dark ? 'chess__square--dark' : '',
            lastMove && (sq === lastMove.from || sq === lastMove.to) ? 'chess__square--last' : '',
            sq === sel || sq === answer?.from || (hintStage.value === 2 && sq === answer?.to) ? 'chess__square--sel' : '',
            targets.includes(sq) ? (chess.get(sq) ? 'chess__square--capture' : 'chess__square--target') : '',
            h && h.over === sq && targets.includes(sq) ? 'chess__square--over' : '',
          ];
          return <div key={sq} data-square={sq} class={cls.filter(Boolean).join(' ')} />;
        })}
        <div class="chess__pieces">
          {piecesAfter(p[1], played).map((piece) => {
            const dragged = h?.from === piece.square;
            // A pawn waits on its new square while you choose what it becomes.
            const { x, y } = dragged ? { x: h.x - 0.5, y: h.y - 0.85 } : spot(waiting?.from === piece.square ? waiting.to : piece.square);
            return (
              <span
                key={piece.id}
                data-at={piece.square}
                class={`chess__piece chess__piece--${piece.color}${dragged ? ' chess__piece--held' : ''}`}
                style={{ transform: `translate(${x * 100}%, ${y * 100}%)` }}
                aria-label={`${piece.color === 'w' ? 'white' : 'black'} ${NAMES[piece.type]} on ${piece.square}`}
              >
                <i>{GLYPHS[piece.type] + '\uFE0E'}</i>
              </span>
            );
          })}
        </div>
      </div>
      {waiting && (
        <div class="chess__promo" role="dialog" aria-label="Promote to">
          {(['q', 'r', 'b', 'n'] as const).map((piece) => (
            <button
              key={piece}
              class="btn btn--primary"
              aria-label={NAMES[piece]}
              onClick={() => {
                promoting.value = null;
                tryMove(waiting.from + waiting.to + piece);
              }}
            >
              {GLYPHS[piece] + '\uFE0E'}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

export function ChessGame() {
  const menu = useSignal(false);
  useEffect(() => {
    if (!puzzle.value) void next();
    else openingMove();
  }, []);
  const p = puzzle.value;
  const side = p && solverColor(p) === 'w' ? 'White' : 'Black';
  const status = wrong.value
    ? 'Not that one. Try again.'
    : solved.value
      ? clean.value
        ? 'Solved!'
        : 'Solved'
      : ply.value === 0
        ? 'Watch the last move…'
        : `${side} to move${p?.[4] ? ' and mate' : ''}`;
  return (
    <div class="app">
      <header class="top">
        <div class="top__left">
          <BackButton />
          <HowTo game="chess" />
        </div>
        <button class="chip" onPointerDown={() => haptic.tap()} onClick={() => (menu.value = true)} aria-label="Menu">
          Chess · {LEVELS.find((l) => l.id === level.value)!.name} <ChevronDown />
        </button>
        <div class="timer">
          {streak.value}
          <small>streak</small>
        </div>
      </header>
      <main class="stage stage--puzzle">
        {p ? (
          <div class="chess-wrap">
            <div class={`chess__status${wrong.value ? ' chess__status--wrong' : ''}`} role="status">
              {status}
            </div>
            <Board key={p[0]} />
            <div class="chess__meta">
              Rating {p[3]} · {solvedCount.value} solved
            </div>
          </div>
        ) : (
          <div class="board board--loading" />
        )}
      </main>
      <nav class="toolbar" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
        <ToolButton label="Hint" onPress={hint} disabled={solved.value || hintStage.value === 2}>
          <HintIcon />
        </ToolButton>
        <ToolButton label={solved.value ? 'Next' : 'Skip'} onPress={() => void next()}>
          <NewIcon />
        </ToolButton>
      </nav>
      {menu.value && (
        <div class="sheet-backdrop" onClick={() => (menu.value = false)}>
          <div class="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Menu">
            <div class="sheet__grip" />
            <h2>Difficulty</h2>
            <div class="presets">
              {LEVELS.map((l) => (
                <button
                  key={l.id}
                  class={`size${l.id === level.value ? ' size--on' : ''}`}
                  onPointerDown={() => haptic.tap()}
                  onClick={() => {
                    void next(l.id);
                    menu.value = false;
                  }}
                >
                  <b>{l.name}</b>
                  <small>{l.blurb}</small>
                </button>
              ))}
            </div>
            <h2>Settings</h2>
            <FeedbackToggles />
          </div>
        </div>
      )}
    </div>
  );
}
