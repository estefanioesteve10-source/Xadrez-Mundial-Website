import {
  applyMove,
  isInCheck,
  legalMoves,
  pieceAt,
} from './engine';
import {
  AiDifficulty,
  ChessGameState,
  ChessMove,
  PIECE_MATERIAL_VALUE,
  PieceColor,
  PieceType,
} from './models';

const CHECKMATE_SCORE = 100000;

const PAWN_TABLE = [
  0,  0,  0,  0,  0,  0,  0,  0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5,  5, 10, 27, 27, 10,  5,  5,
  0,  0,  0, 24, 24,  0,  0,  0,
  5, -5,-10,  0,  0,-10, -5,  5,
  5, 10, 10,-22,-22, 10, 10,  5,
  0,  0,  0,  0,  0,  0,  0,  0,
];

const KNIGHT_TABLE = [
  -50,-40,-30,-30,-30,-30,-40,-50,
  -40,-20,  0,  0,  0,  0,-20,-40,
  -30,  0, 10, 15, 15, 10,  0,-30,
  -30,  5, 15, 20, 20, 15,  5,-30,
  -30,  0, 15, 20, 20, 15,  0,-30,
  -30,  5, 10, 15, 15, 10,  5,-30,
  -40,-20,  0,  5,  5,  0,-20,-40,
  -50,-40,-30,-30,-30,-30,-40,-50,
];

const BISHOP_TABLE = [
  -20,-10,-10,-10,-10,-10,-10,-20,
  -10,  0,  0,  0,  0,  0,  0,-10,
  -10,  0, 10, 12, 12, 10,  0,-10,
  -10,  5,  5, 12, 12,  5,  5,-10,
  -10,  0, 10, 12, 12, 10,  0,-10,
  -10, 10, 10, 10, 10, 10, 10,-10,
  -10,  5,  0,  0,  0,  0,  5,-10,
  -20,-10,-10,-10,-10,-10,-10,-20,
];

const ROOK_TABLE = [
   0,  0,  0,  0,  0,  0,  0,  0,
   5, 10, 10, 10, 10, 10, 10,  5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
   0,  0,  0,  5,  5,  0,  0,  0,
];

const QUEEN_TABLE = [
  -20,-10,-10, -5, -5,-10,-10,-20,
  -10,  0,  0,  0,  0,  0,  0,-10,
  -10,  0,  5,  5,  5,  5,  0,-10,
   -5,  0,  5,  5,  5,  5,  0, -5,
    0,  0,  5,  5,  5,  5,  0, -5,
  -10,  5,  5,  5,  5,  5,  0,-10,
  -10,  0,  5,  0,  0,  0,  0,-10,
  -20,-10,-10, -5, -5,-10,-10,-20,
];

const KING_TABLE = [
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -20,-30,-30,-40,-40,-30,-30,-20,
  -10,-20,-20,-20,-20,-20,-20,-10,
   20, 20,  0,  0,  0,  0, 20, 20,
   20, 30, 10,  0,  0, 10, 30, 20,
];

function pstValue(type: PieceType, color: PieceColor, rank: number, file: number): number {
  const row = color === 'WHITE' ? 7 - rank : rank;
  const idx = row * 8 + file;
  switch (type) {
    case 'PAWN':
      return PAWN_TABLE[idx];
    case 'KNIGHT':
      return KNIGHT_TABLE[idx];
    case 'BISHOP':
      return BISHOP_TABLE[idx];
    case 'ROOK':
      return ROOK_TABLE[idx];
    case 'QUEEN':
      return QUEEN_TABLE[idx];
    case 'KING':
      return KING_TABLE[idx];
  }
}

export function chooseBestMove(state: ChessGameState, difficulty: AiDifficulty): ChessMove | null {
  const moves = legalMoves(state);
  if (moves.length === 0) return null;

  const ordered = orderMoves(state, moves);
  const useQuiescence = difficulty.id === 'GRANDE_MESTRE';
  const scoredMoves: { move: ChessMove; score: number }[] = [];

  for (const move of ordered) {
    const next = applyMove(state, move);
    const score = -negamax(
      next,
      difficulty.searchDepth - 1,
      -CHECKMATE_SCORE - 1000,
      CHECKMATE_SCORE + 1000,
      useQuiescence
    );
    scoredMoves.push({ move, score });
  }

  scoredMoves.sort((a, b) => b.score - a.score);

  if (difficulty.id === 'INICIANTE' && scoredMoves.length > 1) {
    const poolSize = Math.min(4, scoredMoves.length);
    if (Math.random() < 0.3) {
      return scoredMoves[Math.floor(Math.random() * poolSize)].move;
    }
  }

  return scoredMoves[0]?.move ?? null;
}

function negamax(
  state: ChessGameState,
  depth: number,
  alphaInit: number,
  beta: number,
  useQuiescence: boolean
): number {
  const moves = legalMoves(state);
  if (moves.length === 0) {
    return isInCheck(state, state.turn) ? -(CHECKMATE_SCORE + depth) : 0;
  }
  if (depth <= 0) {
    return useQuiescence ? quiescence(state, alphaInit, beta, 2) : evaluate(state);
  }

  let alpha = alphaInit;
  let best = -Infinity;
  const ordered = orderMoves(state, moves);

  for (const move of ordered) {
    const next = applyMove(state, move);
    const score = -negamax(next, depth - 1, -beta, -alpha, useQuiescence);
    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  return best;
}

function quiescence(
  state: ChessGameState,
  alphaInit: number,
  beta: number,
  depthLeft: number
): number {
  let alpha = alphaInit;
  const standPat = evaluate(state);
  if (standPat >= beta) return beta;
  if (alpha < standPat) alpha = standPat;
  if (depthLeft <= 0) return alpha;

  const captures = orderMoves(
    state,
    legalMoves(state).filter((m) => m.capturedPiece != null || m.promotion != null)
  );

  for (const move of captures) {
    const next = applyMove(state, move);
    const score = -quiescence(next, -beta, -alpha, depthLeft - 1);
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function orderMoves(state: ChessGameState, moves: ChessMove[]): ChessMove[] {
  return [...moves].sort((a, b) => moveScoreHint(state, b) - moveScoreHint(state, a));
}

function moveScoreHint(state: ChessGameState, move: ChessMove): number {
  let score = 0;
  if (move.capturedPiece) {
    const attacker = pieceAt(state, move.from);
    const attackerVal = attacker ? PIECE_MATERIAL_VALUE[attacker.type] : 100;
    score += 10 * PIECE_MATERIAL_VALUE[move.capturedPiece.type] - attackerVal;
  }
  if (move.promotion) {
    score += PIECE_MATERIAL_VALUE[move.promotion];
  }
  if (move.to.rank >= 3 && move.to.rank <= 4 && move.to.file >= 3 && move.to.file <= 4) {
    score += 15;
  }
  return score;
}

function evaluate(state: ChessGameState): number {
  let whiteScore = 0;
  let blackScore = 0;
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const piece = state.board[r * 8 + f];
      if (!piece) continue;
      const value = PIECE_MATERIAL_VALUE[piece.type] + pstValue(piece.type, piece.color, r, f);
      if (piece.color === 'WHITE') {
        whiteScore += value;
      } else {
        blackScore += value;
      }
    }
  }
  const diff = whiteScore - blackScore;
  return state.turn === 'WHITE' ? diff : -diff;
}
