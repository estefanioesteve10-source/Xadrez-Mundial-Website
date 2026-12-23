import {
  CastlingRights,
  ChessGameState,
  ChessMove,
  ChessPiece,
  GameStatus,
  PieceColor,
  PieceType,
  Square,
  moveToUci,
  oppositeColor,
  pieceFenChar,
  sameSquare,
  squareAlgebraic,
  squareFromAlgebraic,
  squareIndex,
} from './models';

export const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function createEmptyBoard(): (ChessPiece | null)[] {
  return new Array<ChessPiece | null>(64).fill(null);
}

export function fromFen(fen: string = INITIAL_FEN): ChessGameState {
  const parts = fen.trim().split(/\s+/);
  const board = createEmptyBoard();

  const ranks = (parts[0] ?? '8/8/8/8/8/8/8/8').split('/');
  for (let fenRankIdx = 0; fenRankIdx < Math.min(8, ranks.length); fenRankIdx++) {
    const rankStr = ranks[fenRankIdx];
    const rank = 7 - fenRankIdx;
    let file = 0;
    for (let i = 0; i < rankStr.length; i++) {
      const ch = rankStr[i];
      if (ch >= '1' && ch <= '8') {
        file += parseInt(ch, 10);
      } else {
        const piece = charToPiece(ch);
        if (piece && file >= 0 && file <= 7) {
          board[rank * 8 + file] = piece;
        }
        file++;
      }
    }
  }

  const turn: PieceColor = parts[1] === 'b' ? 'BLACK' : 'WHITE';
  const castlingStr = parts[2] ?? '-';
  const castling: CastlingRights = {
    whiteKingside: castlingStr.includes('K'),
    whiteQueenside: castlingStr.includes('Q'),
    blackKingside: castlingStr.includes('k'),
    blackQueenside: castlingStr.includes('q'),
  };
  const enPassantTarget = parts[3] && parts[3] !== '-' ? squareFromAlgebraic(parts[3]) : null;
  const halfMoveClock = parts[4] ? parseInt(parts[4], 10) || 0 : 0;
  const fullMoveNumber = parts[5] ? parseInt(parts[5], 10) || 1 : 1;

  return {
    board,
    turn,
    castling,
    enPassantTarget,
    halfMoveClock,
    fullMoveNumber,
    moveHistory: [],
    sanHistory: [],
  };
}

export function toFen(state: ChessGameState): string {
  const rows: string[] = [];
  for (let rank = 7; rank >= 0; rank--) {
    let empty = 0;
    let row = '';
    for (let file = 0; file < 8; file++) {
      const piece = state.board[rank * 8 + file];
      if (!piece) {
        empty++;
      } else {
        if (empty > 0) {
          row += String(empty);
          empty = 0;
        }
        row += pieceFenChar(piece);
      }
    }
    if (empty > 0) row += String(empty);
    rows.push(row);
  }

  let castling = '';
  if (state.castling.whiteKingside) castling += 'K';
  if (state.castling.whiteQueenside) castling += 'Q';
  if (state.castling.blackKingside) castling += 'k';
  if (state.castling.blackQueenside) castling += 'q';
  if (!castling) castling = '-';

  const ep = state.enPassantTarget ? squareAlgebraic(state.enPassantTarget) : '-';
  const turnChar = state.turn === 'WHITE' ? 'w' : 'b';
  return `${rows.join('/')} ${turnChar} ${castling} ${ep} ${state.halfMoveClock} ${state.fullMoveNumber}`;
}

export function pieceAt(state: ChessGameState, sq: Square): ChessPiece | null {
  return state.board[squareIndex(sq)];
}

export function findKing(state: ChessGameState, color: PieceColor): Square | null {
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = state.board[r * 8 + f];
      if (p && p.color === color && p.type === 'KING') {
        return { rank: r, file: f };
      }
    }
  }
  return null;
}

export function isSquareAttacked(state: ChessGameState, square: Square, byColor: PieceColor): boolean {
  // Pawn attacks
  const pawnAttackRank = byColor === 'WHITE' ? square.rank - 1 : square.rank + 1;
  if (pawnAttackRank >= 0 && pawnAttackRank <= 7) {
    for (const df of [-1, 1]) {
      const f = square.file + df;
      if (f >= 0 && f <= 7) {
        const p = state.board[pawnAttackRank * 8 + f];
        if (p && p.color === byColor && p.type === 'PAWN') return true;
      }
    }
  }

  // Knight attacks
  const knightOffsets = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  for (const [dr, df] of knightOffsets) {
    const r = square.rank + dr;
    const f = square.file + df;
    if (r >= 0 && r <= 7 && f >= 0 && f <= 7) {
      const p = state.board[r * 8 + f];
      if (p && p.color === byColor && p.type === 'KNIGHT') return true;
    }
  }

  // King attacks
  for (let dr = -1; dr <= 1; dr++) {
    for (let df = -1; df <= 1; df++) {
      if (dr === 0 && df === 0) continue;
      const r = square.rank + dr;
      const f = square.file + df;
      if (r >= 0 && r <= 7 && f >= 0 && f <= 7) {
        const p = state.board[r * 8 + f];
        if (p && p.color === byColor && p.type === 'KING') return true;
      }
    }
  }

  // Orthogonal rays (Rook / Queen)
  const orthoDirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const [dr, df] of orthoDirs) {
    let r = square.rank + dr;
    let f = square.file + df;
    while (r >= 0 && r <= 7 && f >= 0 && f <= 7) {
      const p = state.board[r * 8 + f];
      if (p) {
        if (p.color === byColor && (p.type === 'ROOK' || p.type === 'QUEEN')) return true;
        break;
      }
      r += dr;
      f += df;
    }
  }

  // Diagonal rays (Bishop / Queen)
  const diagDirs = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  for (const [dr, df] of diagDirs) {
    let r = square.rank + dr;
    let f = square.file + df;
    while (r >= 0 && r <= 7 && f >= 0 && f <= 7) {
      const p = state.board[r * 8 + f];
      if (p) {
        if (p.color === byColor && (p.type === 'BISHOP' || p.type === 'QUEEN')) return true;
        break;
      }
      r += dr;
      f += df;
    }
  }

  return false;
}

export function isInCheck(state: ChessGameState, color: PieceColor): boolean {
  const kingSq = findKing(state, color);
  if (!kingSq) return false;
  return isSquareAttacked(state, kingSq, oppositeColor(color));
}

export function legalMoves(state: ChessGameState): ChessMove[] {
  const pseudoMoves: ChessMove[] = [];
  const color = state.turn;

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = state.board[r * 8 + f];
      if (!p || p.color !== color) continue;
      const from: Square = { rank: r, file: f };
      generatePseudoMoves(state, from, p, pseudoMoves);
    }
  }

  return pseudoMoves.filter((move) => {
    const next = applyMoveRaw(state, move, false);
    return !isInCheck(next, color);
  });
}

export function legalMovesFrom(state: ChessGameState, from: Square): ChessMove[] {
  const p = pieceAt(state, from);
  if (!p || p.color !== state.turn) return [];
  const pseudoMoves: ChessMove[] = [];
  generatePseudoMoves(state, from, p, pseudoMoves);
  return pseudoMoves.filter((move) => {
    const next = applyMoveRaw(state, move, false);
    return !isInCheck(next, state.turn);
  });
}

export function applyMove(state: ChessGameState, move: ChessMove): ChessGameState {
  const san = formatSan(state, move);
  const next = applyMoveRaw(state, move, true);
  return {
    ...next,
    moveHistory: [...state.moveHistory, moveToUci(move)],
    sanHistory: [...state.sanHistory, san],
  };
}

export function evaluateStatus(state: ChessGameState): GameStatus {
  const moves = legalMoves(state);
  const inCheck = isInCheck(state, state.turn);

  if (moves.length === 0) {
    if (inCheck) {
      return state.turn === 'WHITE' ? 'CHECKMATE_BLACK_WINS' : 'CHECKMATE_WHITE_WINS';
    }
    return 'STALEMATE';
  }
  if (state.halfMoveClock >= 100) return 'DRAW_FIFTY_MOVES';
  if (hasInsufficientMaterial(state)) return 'DRAW_INSUFFICIENT_MATERIAL';
  return inCheck ? 'CHECK' : 'IN_PROGRESS';
}

export function formatSan(state: ChessGameState, move: ChessMove): string {
  const piece = pieceAt(state, move.from);
  if (!piece) return moveToUci(move);
  if (move.isCastleKingside) return 'O-O';
  if (move.isCastleQueenside) return 'O-O-O';

  const next = applyMoveRaw(state, move, false);
  const nextMoves = legalMoves(next);
  const oppCheck = isInCheck(next, next.turn);
  const suffix = oppCheck ? (nextMoves.length === 0 ? '#' : '+') : '';

  const isCapture = move.capturedPiece != null || move.isEnPassant;
  const promoStr = move.promotion ? `=${pieceLetterForSan(move.promotion)}` : '';

  if (piece.type === 'PAWN') {
    const prefix = isCapture ? `${String.fromCharCode(97 + move.from.file)}x` : '';
    return `${prefix}${squareAlgebraic(move.to)}${promoStr}${suffix}`;
  }

  const pieceChar = pieceLetterForSan(piece.type);
  const captureStr = isCapture ? 'x' : '';
  return `${pieceChar}${captureStr}${squareAlgebraic(move.to)}${promoStr}${suffix}`;
}

export function findMoveFromUci(state: ChessGameState, uci: string): ChessMove | null {
  if (!uci || uci.length < 4) return null;
  const from = squareFromAlgebraic(uci.slice(0, 2));
  const to = squareFromAlgebraic(uci.slice(2, 4));
  if (!from || !to) return null;
  const promoChar = uci.length >= 5 ? uci[4].toLowerCase() : null;
  const promoType: PieceType | undefined =
    promoChar === 'q'
      ? 'QUEEN'
      : promoChar === 'r'
      ? 'ROOK'
      : promoChar === 'b'
      ? 'BISHOP'
      : promoChar === 'n'
      ? 'KNIGHT'
      : undefined;

  const moves = legalMovesFrom(state, from);
  return (
    moves.find(
      (m) => sameSquare(m.to, to) && (promoType ? m.promotion === promoType : !m.promotion)
    ) ?? null
  );
}

// --- Internal helpers ---

function applyMoveRaw(state: ChessGameState, move: ChessMove, updateMeta: boolean): ChessGameState {
  const board = state.board.slice();
  const movingPiece = board[squareIndex(move.from)];
  if (!movingPiece) return state;

  const targetBefore = board[squareIndex(move.to)];
  board[squareIndex(move.from)] = null;

  if (move.isEnPassant) {
    const capturedPawnRank = movingPiece.color === 'WHITE' ? move.to.rank - 1 : move.to.rank + 1;
    board[capturedPawnRank * 8 + move.to.file] = null;
  }

  if (move.isCastleKingside) {
    const rank = move.from.rank;
    const rook = board[rank * 8 + 7];
    board[rank * 8 + 7] = null;
    board[rank * 8 + 5] = rook;
  } else if (move.isCastleQueenside) {
    const rank = move.from.rank;
    const rook = board[rank * 8 + 0];
    board[rank * 8 + 0] = null;
    board[rank * 8 + 3] = rook;
  }

  const placedPiece: ChessPiece = move.promotion
    ? { color: movingPiece.color, type: move.promotion }
    : movingPiece;
  board[squareIndex(move.to)] = placedPiece;

  let newEnPassant: Square | null = null;
  if (movingPiece.type === 'PAWN' && Math.abs(move.to.rank - move.from.rank) === 2) {
    newEnPassant = {
      rank: Math.floor((move.from.rank + move.to.rank) / 2),
      file: move.from.file,
    };
  }

  let { whiteKingside, whiteQueenside, blackKingside, blackQueenside } = state.castling;
  if (movingPiece.type === 'KING') {
    if (movingPiece.color === 'WHITE') {
      whiteKingside = false;
      whiteQueenside = false;
    } else {
      blackKingside = false;
      blackQueenside = false;
    }
  }
  if (movingPiece.type === 'ROOK') {
    if (move.from.rank === 0 && move.from.file === 0) whiteQueenside = false;
    if (move.from.rank === 0 && move.from.file === 7) whiteKingside = false;
    if (move.from.rank === 7 && move.from.file === 0) blackQueenside = false;
    if (move.from.rank === 7 && move.from.file === 7) blackKingside = false;
  }
  if (move.to.rank === 0 && move.to.file === 0) whiteQueenside = false;
  if (move.to.rank === 0 && move.to.file === 7) whiteKingside = false;
  if (move.to.rank === 7 && move.to.file === 0) blackQueenside = false;
  if (move.to.rank === 7 && move.to.file === 7) blackKingside = false;

  const newHalfMove =
    !updateMeta
      ? state.halfMoveClock
      : movingPiece.type === 'PAWN' || targetBefore != null || move.isEnPassant
      ? 0
      : state.halfMoveClock + 1;

  const newFullMove =
    !updateMeta
      ? state.fullMoveNumber
      : state.turn === 'BLACK'
      ? state.fullMoveNumber + 1
      : state.fullMoveNumber;

  return {
    board,
    turn: oppositeColor(state.turn),
    castling: { whiteKingside, whiteQueenside, blackKingside, blackQueenside },
    enPassantTarget: newEnPassant,
    halfMoveClock: newHalfMove,
    fullMoveNumber: newFullMove,
    moveHistory: state.moveHistory,
    sanHistory: state.sanHistory,
  };
}

function generatePseudoMoves(
  state: ChessGameState,
  from: Square,
  piece: ChessPiece,
  out: ChessMove[]
): void {
  switch (piece.type) {
    case 'PAWN':
      generatePawnMoves(state, from, piece.color, out);
      break;
    case 'KNIGHT':
      generateStepMoves(
        state,
        from,
        piece.color,
        [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]],
        out
      );
      break;
    case 'BISHOP':
      generateSlideMoves(state, from, piece.color, [[1, 1], [1, -1], [-1, 1], [-1, -1]], out);
      break;
    case 'ROOK':
      generateSlideMoves(state, from, piece.color, [[1, 0], [-1, 0], [0, 1], [0, -1]], out);
      break;
    case 'QUEEN':
      generateSlideMoves(
        state,
        from,
        piece.color,
        [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]],
        out
      );
      break;
    case 'KING':
      generateStepMoves(
        state,
        from,
        piece.color,
        [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]],
        out
      );
      generateCastlingMoves(state, from, piece.color, out);
      break;
  }
}

function generatePawnMoves(
  state: ChessGameState,
  from: Square,
  color: PieceColor,
  out: ChessMove[]
): void {
  const dir = color === 'WHITE' ? 1 : -1;
  const startRank = color === 'WHITE' ? 1 : 6;
  const promoRank = color === 'WHITE' ? 7 : 0;
  const promoPieces: PieceType[] = ['QUEEN', 'ROOK', 'BISHOP', 'KNIGHT'];

  const oneStepRank = from.rank + dir;
  if (oneStepRank >= 0 && oneStepRank <= 7) {
    const oneStep: Square = { rank: oneStepRank, file: from.file };
    if (!pieceAt(state, oneStep)) {
      if (oneStepRank === promoRank) {
        for (const p of promoPieces) {
          out.push({ from, to: oneStep, promotion: p });
        }
      } else {
        out.push({ from, to: oneStep });
        if (from.rank === startRank) {
          const twoStep: Square = { rank: from.rank + 2 * dir, file: from.file };
          if (!pieceAt(state, twoStep)) {
            out.push({ from, to: twoStep });
          }
        }
      }
    }

    for (const df of [-1, 1]) {
      const cf = from.file + df;
      if (cf < 0 || cf > 7) continue;
      const capSq: Square = { rank: oneStepRank, file: cf };
      const target = pieceAt(state, capSq);
      if (target && target.color !== color) {
        if (oneStepRank === promoRank) {
          for (const p of promoPieces) {
            out.push({ from, to: capSq, promotion: p, capturedPiece: target });
          }
        } else {
          out.push({ from, to: capSq, capturedPiece: target });
        }
      } else if (state.enPassantTarget && sameSquare(state.enPassantTarget, capSq)) {
        const epCaptured = pieceAt(state, { rank: from.rank, file: cf });
        out.push({
          from,
          to: capSq,
          isEnPassant: true,
          capturedPiece: epCaptured,
        });
      }
    }
  }
}

function generateStepMoves(
  state: ChessGameState,
  from: Square,
  color: PieceColor,
  offsets: number[][],
  out: ChessMove[]
): void {
  for (const [dr, df] of offsets) {
    const r = from.rank + dr;
    const f = from.file + df;
    if (r < 0 || r > 7 || f < 0 || f > 7) continue;
    const to: Square = { rank: r, file: f };
    const target = pieceAt(state, to);
    if (!target || target.color !== color) {
      out.push({ from, to, capturedPiece: target });
    }
  }
}

function generateSlideMoves(
  state: ChessGameState,
  from: Square,
  color: PieceColor,
  dirs: number[][],
  out: ChessMove[]
): void {
  for (const [dr, df] of dirs) {
    let r = from.rank + dr;
    let f = from.file + df;
    while (r >= 0 && r <= 7 && f >= 0 && f <= 7) {
      const to: Square = { rank: r, file: f };
      const target = pieceAt(state, to);
      if (!target) {
        out.push({ from, to });
      } else {
        if (target.color !== color) {
          out.push({ from, to, capturedPiece: target });
        }
        break;
      }
      r += dr;
      f += df;
    }
  }
}

function generateCastlingMoves(
  state: ChessGameState,
  from: Square,
  color: PieceColor,
  out: ChessMove[]
): void {
  const rank = color === 'WHITE' ? 0 : 7;
  if (from.rank !== rank || from.file !== 4) return;
  const enemy = oppositeColor(color);
  if (isSquareAttacked(state, from, enemy)) return;

  const canKingside = color === 'WHITE' ? state.castling.whiteKingside : state.castling.blackKingside;
  if (canKingside) {
    const rook = pieceAt(state, { rank, file: 7 });
    if (
      rook &&
      rook.color === color &&
      rook.type === 'ROOK' &&
      !pieceAt(state, { rank, file: 5 }) &&
      !pieceAt(state, { rank, file: 6 }) &&
      !isSquareAttacked(state, { rank, file: 5 }, enemy) &&
      !isSquareAttacked(state, { rank, file: 6 }, enemy)
    ) {
      out.push({ from, to: { rank, file: 6 }, isCastleKingside: true });
    }
  }

  const canQueenside = color === 'WHITE' ? state.castling.whiteQueenside : state.castling.blackQueenside;
  if (canQueenside) {
    const rook = pieceAt(state, { rank, file: 0 });
    if (
      rook &&
      rook.color === color &&
      rook.type === 'ROOK' &&
      !pieceAt(state, { rank, file: 1 }) &&
      !pieceAt(state, { rank, file: 2 }) &&
      !pieceAt(state, { rank, file: 3 }) &&
      !isSquareAttacked(state, { rank, file: 3 }, enemy) &&
      !isSquareAttacked(state, { rank, file: 2 }, enemy)
    ) {
      out.push({ from, to: { rank, file: 2 }, isCastleQueenside: true });
    }
  }
}

function hasInsufficientMaterial(state: ChessGameState): boolean {
  const pieces: { piece: ChessPiece; rank: number; file: number }[] = [];
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = state.board[r * 8 + f];
      if (p && p.type !== 'KING') {
        pieces.push({ piece: p, rank: r, file: f });
      }
    }
  }
  if (pieces.length === 0) return true;
  if (pieces.length === 1) {
    const t = pieces[0].piece.type;
    return t === 'BISHOP' || t === 'KNIGHT';
  }
  if (pieces.length === 2) {
    const [a, b] = pieces;
    if (
      a.piece.type === 'BISHOP' &&
      b.piece.type === 'BISHOP' &&
      a.piece.color !== b.piece.color
    ) {
      const aColor = (a.rank + a.file) % 2;
      const bColor = (b.rank + b.file) % 2;
      return aColor === bColor;
    }
  }
  return false;
}

function charToPiece(ch: string): ChessPiece | null {
  const color: PieceColor = ch === ch.toUpperCase() ? 'WHITE' : 'BLACK';
  const lower = ch.toLowerCase();
  const map: Record<string, PieceType> = {
    k: 'KING',
    q: 'QUEEN',
    r: 'ROOK',
    b: 'BISHOP',
    n: 'KNIGHT',
    p: 'PAWN',
  };
  const type = map[lower];
  return type ? { color, type } : null;
}

function pieceLetterForSan(type: PieceType): string {
  switch (type) {
    case 'KING':
      return 'K';
    case 'QUEEN':
      return 'Q';
    case 'ROOK':
      return 'R';
    case 'BISHOP':
      return 'B';
    case 'KNIGHT':
      return 'N';
    case 'PAWN':
      return '';
  }
}
