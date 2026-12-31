import { generateDuo } from './games/duo';
import { generateMines, type MinesLevel } from './games/mines';
import { generateNonogram } from './games/nonogram';
import { generateSudoku, type SudokuLevel } from './games/sudoku';
import { generateTrail } from './games/trail';

export type GameId = 'duo' | 'trail' | 'sudoku' | 'nonogram' | 'mines';

export function generate(game: GameId, variant: string, seed: number): unknown {
  if (game === 'duo') return generateDuo(Number(variant), seed);
  if (game === 'trail') return generateTrail(Number(variant), seed);
  if (game === 'nonogram') return generateNonogram(Number(variant), seed);
  if (game === 'mines') return generateMines(variant as MinesLevel, seed);
  return generateSudoku(variant as SudokuLevel, seed);
}
