import { generateBridges } from './games/bridges';
import { generateCalc } from './games/calc';
import { generateFreecell } from './games/freecell';
import { generateLink } from './games/link';
import { generateLoop } from './games/loop';
import { generateDuo } from './games/duo';
import { generateMines, type MinesLevel } from './games/mines';
import { generateNonogram } from './games/nonogram';
import { generateSudoku, type SudokuLevel } from './games/sudoku';
import { generateTrail } from './games/trail';

export type GameId = 'duo' | 'trail' | 'sudoku' | 'nonogram' | 'mines' | 'bridges' | 'loop' | 'calc' | 'link' | 'freecell';

export function generate(game: GameId, variant: string, seed: number): unknown {
  if (game === 'duo') return generateDuo(Number(variant), seed);
  if (game === 'trail') return generateTrail(Number(variant), seed);
  if (game === 'nonogram') return generateNonogram(Number(variant), seed);
  if (game === 'mines') return generateMines(variant as MinesLevel, seed);
  if (game === 'bridges') return generateBridges(Number(variant), seed);
  if (game === 'loop') return generateLoop(Number(variant), seed);
  if (game === 'calc') return generateCalc(Number(variant), seed);
  if (game === 'link') return generateLink(Number(variant), seed);
  if (game === 'freecell') return generateFreecell(Number(variant), seed);
  return generateSudoku(variant as SudokuLevel, seed);
}
