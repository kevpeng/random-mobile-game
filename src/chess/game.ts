import { Chess, type Square } from 'chess.js';

/** [id, FEN, moves in UCI, rating, is a mate puzzle] as in the Lichess database. */
export type ChessPuzzle = [string, string, string, number, number];
export type Level = 'easy' | 'medium' | 'hard' | 'expert';

export const parseMove = (uci: string) => ({
  from: uci.slice(0, 2) as Square,
  to: uci.slice(2, 4) as Square,
  promotion: uci[4] as 'q' | 'r' | 'b' | 'n' | undefined,
});

/** The position after the first `ply` moves of the puzzle. */
export function positionAt(p: ChessPuzzle, ply: number): Chess {
  const chess = new Chess(p[1]);
  for (const m of p[2].split(' ').slice(0, ply)) chess.move(parseMove(m));
  return chess;
}

/** The side that solves: the one to move after the opening move. */
export const solverColor = (p: ChessPuzzle) => (p[1].split(' ')[1] === 'w' ? 'b' : 'w');

/**
 * Is `uci` right at this point? Any checkmate counts in a mate puzzle, and ends
 * it, even when the database lists a different one.
 */
export function judge(p: ChessPuzzle, ply: number, uci: string): 'wrong' | 'right' | 'solved' {
  const moves = p[2].split(' ');
  const chess = positionAt(p, ply);
  chess.move(parseMove(uci));
  if (p[4] && chess.isCheckmate()) return 'solved';
  if (uci !== moves[ply]) return 'wrong';
  return ply === moves.length - 1 ? 'solved' : 'right';
}
