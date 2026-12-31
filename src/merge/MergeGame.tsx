import { effect, signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { BackButton } from '../shared/BackButton';
import { haptic } from '../shared/haptics';
import { HowTo } from '../shared/HowTo';
import { NewIcon, UndoIcon } from '../shared/icons';
import { sound } from '../shared/sound';
import { load, save } from '../shared/storage';
import { ToolButton } from '../shared/ToolButton';
import { slide, spawn, stuck, type Direction, type Merge } from './game';

const KEY = 'merge:game:v1';
const fresh = (): Merge => ({ tiles: spawn(spawn([], 1), 2), score: 0, nextId: 3 });
const saved = load<{ game: Merge | null; previous: Merge | null; best: number }>(KEY, { game: null, previous: null, best: 0 });

const game = signal(saved.game ?? fresh());
const previous = signal(saved.previous);
const best = signal(saved.best);
effect(() => save(KEY, { game: game.value, previous: previous.value, best: best.value }));

function move(dir: Direction) {
  const next = slide(game.value, dir);
  if (!next) return;
  if (next.tiles.some((t) => t.merged)) haptic.tap();
  sound.mark();
  previous.value = game.value;
  game.value = next;
  best.value = Math.max(best.value, next.score);
}

const KEYS: Record<string, Direction> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };

export function MergeGame() {
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const dir = KEYS[e.key];
      if (!dir) return;
      e.preventDefault();
      move(dir);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const g = game.value;
  const over = stuck(g);
  // The move happens as soon as the swipe is clear, not when the finger lifts.
  const onMove = (e: PointerEvent) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    start.current = null;
    move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
  };
  return (
    <div class="app">
      <header class="top">
        <div class="top__left">
          <BackButton />
          <HowTo game="merge" />
        </div>
        <div class="chip">2048</div>
        <div class="timer">
          {g.score}
          <small>best {best.value}</small>
        </div>
      </header>
      <main
        class="stage"
        onPointerDown={(e) => {
          start.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
          (e.currentTarget as Element).setPointerCapture(e.pointerId);
        }}
        onPointerMove={onMove}
        onPointerUp={() => (start.current = null)}
      >
        <div class="board merge" role="application" aria-label="2048 board">
          {Array.from({ length: 16 }, (_, i) => (
            <div key={`s${i}`} class="merge__slot" style={{ transform: `translate(${(i % 4) * 100}%, ${Math.floor(i / 4) * 100}%)` }} />
          ))}
          {g.tiles
            .slice()
            .sort((a, b) => a.id - b.id)
            .map((t) => (
              <div
                key={t.id}
                class={`merge__tile${t.gone ? ' merge__tile--gone' : ''}`}
                style={{ transform: `translate(${(t.cell % 4) * 100}%, ${Math.floor(t.cell / 4) * 100}%)` }}
              >
                {/* Keyed by value so a merge replays the pop. */}
                <b key={t.value} class={`merge__v merge__v${Math.min(t.value, 4096)}${t.fresh ? ' merge__v--fresh' : t.merged ? ' merge__v--merged' : ''}`}>
                  {t.value}
                </b>
              </div>
            ))}
          {over && (
            <div class="merge__over" role="alert">
              <b>No moves left</b>
              <span>Score {g.score}</span>
            </div>
          )}
        </div>
      </main>
      <nav class="toolbar" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
        <ToolButton
          label="Undo"
          onPress={() => {
            if (previous.value) game.value = previous.value;
            previous.value = null;
          }}
          disabled={!previous.value}
        >
          <UndoIcon />
        </ToolButton>
        <ToolButton
          label="New"
          onPress={() => {
            // Undo brings the old game back after a slip.
            previous.value = game.value;
            game.value = fresh();
          }}
        >
          <NewIcon />
        </ToolButton>
      </nav>
    </div>
  );
}
