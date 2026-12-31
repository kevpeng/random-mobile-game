import { HowTo } from '../../shared/HowTo';
import { useSignal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { BackButton } from '../../shared/BackButton';
import { Confetti } from '../../shared/Confetti';
import { formatTime } from '../../shared/format';
import { GoBackButton } from '../../shared/GoBackButton';
import { haptic } from '../../shared/haptics';
import { ChevronDown, HintIcon, NewIcon, UndoIcon } from '../../shared/icons';
import { TimerView } from '../../shared/TimerView';
import { FeedbackToggles } from '../../shared/Toggles';
import { ToolButton } from '../../shared/ToolButton';
import type { Store } from '../store';

export interface Variant {
  id: string;
  /** Big label in the menu. */
  label: string;
  /** Shown in the header: "Duo · 6×6". */
  title: string;
}

/** Header, board, toolbar, win card and menu shared by the grid puzzles. */
export function Screen<P, S>(props: {
  store: Store<P, S>;
  name: string;
  variants: Variant[];
  onHint: () => void;
  /** Toolbar buttons between Undo and Hint. */
  tools: ComponentChildren;
  toolCount?: number;
  children: ComponentChildren;
}) {
  const { store, name, variants } = props;
  store.restoreOrStart();
  const menu = useSignal(false);
  const current = store.puzzle.value ? store.def.variantOf(store.puzzle.value) : store.variant.value;
  const title = variants.find((v) => v.id === current)?.title ?? '';
  const isWon = store.won.value;
  const best = store.bests.value[current];
  const hints = store.hintsUsed.value;
  return (
    <div class="app">
      <header class="top">
        <div class="top__left">
          <BackButton />
          <HowTo game={store.def.id} />
        </div>
        <button class="chip" onPointerDown={() => haptic.tap()} onClick={() => (menu.value = true)} aria-label="Menu">
          {name} · {title} <ChevronDown />
        </button>
        {store.previous.value ? <GoBackButton onPress={store.goBack} /> : <TimerView timer={store.timer} />}
      </header>
      <main class="stage stage--puzzle">
        {store.puzzle.value ? props.children : <div class="board board--loading" />}
      </main>
      <nav class="toolbar" style={{ gridTemplateColumns: `repeat(${props.toolCount ?? 4}, 1fr)` }}>
        <ToolButton label="Undo" onPress={store.undo} disabled={isWon || !store.history.value.length}>
          <UndoIcon />
        </ToolButton>
        {props.tools}
        <ToolButton label="Hint" onPress={props.onHint} disabled={isWon}>
          <HintIcon />
        </ToolButton>
        <ToolButton label="New" onPress={() => void store.newGame()}>
          <NewIcon />
        </ToolButton>
      </nav>
      {isWon && (
        <>
          <Confetti />
          <div class="win" role="dialog" aria-label="Solved">
            <div class="win__card">
              <div class="win__stats">
                <div class="win__title">Solved</div>
                <div class="win__time">{formatTime(store.timer.elapsed())}</div>
                <div class="win__meta">
                  {store.newBest.value ? '★ New best' : best !== undefined ? `Best ${formatTime(best)}` : ''}
                  {hints ? ` · ${hints} hint${hints > 1 ? 's' : ''}` : ''}
                </div>
              </div>
              <button class="btn btn--primary" onPointerDown={() => haptic.tap()} onClick={() => void store.newGame()}>
                Next puzzle
              </button>
            </div>
          </div>
        </>
      )}
      {menu.value && (
        <div class="sheet-backdrop" onClick={() => (menu.value = false)}>
          <div class="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Menu">
            <div class="sheet__grip" />
            <h2>New puzzle</h2>
            <div class="sizes" style={{ gridTemplateColumns: `repeat(${variants.length}, 1fr)` }}>
              {variants.map((v) => (
                <button
                  key={v.id}
                  class={`size${v.id === current ? ' size--on' : ''}`}
                  onPointerDown={() => haptic.tap()}
                  onClick={() => {
                    void store.newGame(v.id);
                    menu.value = false;
                  }}
                >
                  <b>{v.label}</b>
                  <small>{store.bests.value[v.id] !== undefined ? formatTime(store.bests.value[v.id]) : '—'}</small>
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
