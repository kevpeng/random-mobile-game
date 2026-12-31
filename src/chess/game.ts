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

export interface Piece {
  /** Stays with the piece as it moves, so it can slide instead of jumping. */
  id: string;
  square: Square;
  type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
  color: 'w' | 'b';
}

/** The pieces after these moves, each keeping the id it started with. */
export function piecesAfter(fen: string, moves: string[]): Piece[] {
  const chess = new Chess(fen);
  const at = new Map<Square, Piece>();
  for (const row of chess.board()) {
    for (const p of row) if (p) at.set(p.square, { ...p, id: p.square });
  }
  const shift = (from: Square, to: Square) => {
    const p = at.get(from)!;
    at.delete(from);
    at.set(to, { ...p, square: to });
  };
  for (const uci of moves) {
    const m = chess.move(parseMove(uci));
    // En passant takes a pawn that isn't on the landing square.
    if (m.flags.includes('e')) at.delete(`${m.to[0]}${m.from[1]}` as Square);
    shift(m.from, m.to);
    if (m.promotion) at.set(m.to, { ...at.get(m.to)!, type: m.promotion });
    // Castling moves the rook too.
    if (m.flags.includes('k')) shift(`h${m.from[1]}` as Square, `f${m.from[1]}` as Square);
    if (m.flags.includes('q')) shift(`a${m.from[1]}` as Square, `d${m.from[1]}` as Square);
  }
  // A stable order, so the pieces' elements are never re-inserted mid-slide.
  return [...at.values()].sort((a, b) => a.id.localeCompare(b.id));
}
