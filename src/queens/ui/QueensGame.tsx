import { HowTo } from '../../shared/HowTo';
import { useSignal } from '@preact/signals';
import { goBack, previous, restoreOrStart, puzzle, settings, timer, won } from '../state/store';
import { GoBackButton } from '../../shared/GoBackButton';
import { Board } from './Board';
import { haptic } from '../../shared/haptics';
import { ChevronDown } from '../../shared/icons';
import { BackButton } from '../../shared/BackButton';
import { Menu } from './Menu';
import { TimerView } from '../../shared/TimerView';
import { Toolbar } from './Toolbar';
import { WinOverlay } from './WinOverlay';

export function QueensGame() {
  restoreOrStart();
  const menu = useSignal(false);
  const n = puzzle.value?.size ?? 8;
  return (
    <div class="app">
      <header class="top">
        <div class="top__left">
          <BackButton />
          <HowTo game="queens" />
        </div>
        <button
          class="chip"
          onPointerDown={() => haptic.tap()}
          onClick={() => (menu.value = true)}
          aria-label="Menu"
        >
          Queens · {n}×{n}{settings.value.hard ? ' · Hard' : ''} <ChevronDown />
        </button>
        {previous.value ? <GoBackButton onPress={goBack} /> : <TimerView timer={timer} />}
      </header>
      <main class="stage">
        <Board />
      </main>
      <Toolbar />
      {won.value && <WinOverlay />}
      {menu.value && <Menu onClose={() => (menu.value = false)} />}
    </div>
  );
}
