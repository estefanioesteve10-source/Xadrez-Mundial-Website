export type PieceColor = 'WHITE' | 'BLACK';

export function oppositeColor(color: PieceColor): PieceColor {
  return color === 'WHITE' ? 'BLACK' : 'WHITE';
}

export type PieceType = 'KING' | 'QUEEN' | 'ROOK' | 'BISHOP' | 'KNIGHT' | 'PAWN';

export const PIECE_MATERIAL_VALUE: Record<PieceType, number> = {
  KING: 20000,
  QUEEN: 900,
  ROOK: 500,
  BISHOP: 330,
  KNIGHT: 320,
  PAWN: 100,
};

export const PIECE_PT_NAME: Record<PieceType, string> = {
  KING: 'Rei',
  QUEEN: 'Dama',
  ROOK: 'Torre',
  BISHOP: 'Bispo',
  KNIGHT: 'Cavalo',
  PAWN: 'Peão',
};

export interface ChessPiece {
  color: PieceColor;
  type: PieceType;
}

export function pieceFenChar(piece: ChessPiece): string {
  const map: Record<PieceType, string> = {
    KING: 'k',
    QUEEN: 'q',
    ROOK: 'r',
    BISHOP: 'b',
    KNIGHT: 'n',
    PAWN: 'p',
  };
  const base = map[piece.type];
  return piece.color === 'WHITE' ? base.toUpperCase() : base;
}

export interface Square {
  rank: number; // 0..7 (0 = 1st rank White side, 7 = 8th rank Black side)
  file: number; // 0..7 (0 = a, 7 = h)
}

export function squareIndex(sq: Square): number {
  return sq.rank * 8 + sq.file;
}

export function squareFromIndex(index: number): Square {
  return { rank: Math.floor(index / 8), file: index % 8 };
}

export function squareAlgebraic(sq: Square): string {
  return `${String.fromCharCode(97 + sq.file)}${sq.rank + 1}`;
}

export function squareFromAlgebraic(str: string): Square | null {
  if (!str || str.length !== 2) return null;
  const file = str.charCodeAt(0) - 97;
  const rank = parseInt(str[1], 10) - 1;
  if (Number.isNaN(rank) || file < 0 || file > 7 || rank < 0 || rank > 7) return null;
  return { rank, file };
}

export function sameSquare(a: Square | null | undefined, b: Square | null | undefined): boolean {
  if (!a || !b) return false;
  return a.rank === b.rank && a.file === b.file;
}

export interface CastlingRights {
  whiteKingside: boolean;
  whiteQueenside: boolean;
  blackKingside: boolean;
  blackQueenside: boolean;
}

export interface ChessMove {
  from: Square;
  to: Square;
  promotion?: PieceType;
  isEnPassant?: boolean;
  isCastleKingside?: boolean;
  isCastleQueenside?: boolean;
  capturedPiece?: ChessPiece | null;
}

export function moveToUci(move: ChessMove): string {
  const promoMap: Partial<Record<PieceType, string>> = {
    QUEEN: 'q',
    ROOK: 'r',
    BISHOP: 'b',
    KNIGHT: 'n',
  };
  const promo = move.promotion ? promoMap[move.promotion] ?? '' : '';
  return `${squareAlgebraic(move.from)}${squareAlgebraic(move.to)}${promo}`;
}

export type GameStatus =
  | 'IN_PROGRESS'
  | 'CHECK'
  | 'CHECKMATE_WHITE_WINS'
  | 'CHECKMATE_BLACK_WINS'
  | 'STALEMATE'
  | 'DRAW_FIFTY_MOVES'
  | 'DRAW_INSUFFICIENT_MATERIAL';

export function isGameTerminal(status: GameStatus): boolean {
  return status !== 'IN_PROGRESS' && status !== 'CHECK';
}

export interface TimeControl {
  id: 'BLITZ_3_2' | 'BLITZ_5_0' | 'RAPID_10_0' | 'CLASSIC_15_10';
  label: string;
  baseSeconds: number;
  incrementSeconds: number;
}

export const TIME_CONTROLS: TimeControl[] = [
  { id: 'BLITZ_3_2', label: 'Blitz 3+2', baseSeconds: 180, incrementSeconds: 2 },
  { id: 'BLITZ_5_0', label: 'Blitz 5+0', baseSeconds: 300, incrementSeconds: 0 },
  { id: 'RAPID_10_0', label: 'Rápido 10+0', baseSeconds: 600, incrementSeconds: 0 },
  { id: 'CLASSIC_15_10', label: 'Clássico 15+10', baseSeconds: 900, incrementSeconds: 10 },
];

export type AiDifficultyId = 'INICIANTE' | 'CLUBE' | 'MESTRE' | 'GRANDE_MESTRE';

export interface AiDifficulty {
  id: AiDifficultyId;
  label: string;
  eloLabel: string;
  searchDepth: number;
  description: string;
}

export const AI_DIFFICULTIES: AiDifficulty[] = [
  {
    id: 'INICIANTE',
    label: 'Iniciante',
    eloLabel: '800',
    searchDepth: 1,
    description: 'Ideal para aprender regras e táticas básicas',
  },
  {
    id: 'CLUBE',
    label: 'Clube',
    eloLabel: '1250',
    searchDepth: 2,
    description: 'Desafia padrões intermediários e controle do centro',
  },
  {
    id: 'MESTRE',
    label: 'Mestre',
    eloLabel: '1650',
    searchDepth: 3,
    description: 'Cálculo tático avançado com poda alfa-beta',
  },
  {
    id: 'GRANDE_MESTRE',
    label: 'Grande Mestre',
    eloLabel: '2000+',
    searchDepth: 3,
    description: 'Busca profunda com quiescência de capturas',
  },
];

export interface ChessGameState {
  board: (ChessPiece | null)[]; // length 64, index = rank * 8 + file
  turn: PieceColor;
  castling: CastlingRights;
  enPassantTarget: Square | null;
  halfMoveClock: number;
  fullMoveNumber: number;
  moveHistory: string[];
  sanHistory: string[];
}
