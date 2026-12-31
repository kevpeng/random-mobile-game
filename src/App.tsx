import { ChessGame } from './chess/ChessGame';
import { MergeGame } from './merge/MergeGame';
import { BridgesGame } from './puzzle/ui/BridgesGame';
import { LoopGame } from './puzzle/ui/LoopGame';
import { CalcGame } from './puzzle/ui/CalcGame';
import { LinkGame } from './puzzle/ui/LinkGame';
import { FreecellGame } from './puzzle/ui/FreecellGame';
import { WordsGame } from './words/WordsGame';
import { Home } from './Home';
import { QueensGame } from './queens/ui/QueensGame';
import { route } from './shared/settings';
import { SortGame } from './sort/ui/SortGame';
import { MobGame } from './mob/ui/MobGame';
import { MinesGame } from './puzzle/ui/MinesGame';
import { NonogramGame } from './puzzle/ui/NonogramGame';
import { DuoGame } from './puzzle/ui/DuoGame';
import { SudokuGame } from './puzzle/ui/SudokuGame';
import { TrailGame } from './puzzle/ui/TrailGame';

// Esc returns to the home screen from any game (handy on desktop).
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && route.value !== 'home' && !document.querySelector('[role="dialog"].sheet')) {
      route.value = 'home';
    }
  });
}

export function App() {
  switch (route.value) {
    case 'queens':
      return <QueensGame />;
    case 'sort':
      return <SortGame />;
    case 'mob':
      return <MobGame />;
    case 'duo':
      return <DuoGame />;
    case 'trail':
      return <TrailGame />;
    case 'sudoku':
      return <SudokuGame />;
    case 'nonogram':
      return <NonogramGame />;
    case 'mines':
      return <MinesGame />;
    case 'chess':
      return <ChessGame />;
    case 'bridges':
      return <BridgesGame />;
    case 'loop':
      return <LoopGame />;
    case 'calc':
      return <CalcGame />;
    case 'link':
      return <LinkGame />;
    case 'freecell':
      return <FreecellGame />;
    case 'merge':
      return <MergeGame />;
    case 'words':
      return <WordsGame />;
    default:
      return <Home />;
  }
}
