import React, { useMemo, useState } from 'react';
import {
  ChessGameState,
  ChessMove,
  ChessPiece,
  PieceColor,
  PieceType,
  Square,
  sameSquare,
  squareFromAlgebraic,
} from '../chess/models';
import { findKing, isInCheck, legalMovesFrom } from '../chess/engine';

interface ChessBoardProps {
  gameState: ChessGameState;
  orientation?: PieceColor;
  canInteract?: boolean;
  allowedColor?: PieceColor | 'BOTH';
  highlightLegalMoves?: boolean;
  onMove: (move: ChessMove) => void;
}

function PieceSvg({ piece }: { piece: ChessPiece }) {
  const isWhite = piece.color === 'WHITE';
  const fill = isWhite ? '#FFFDF5' : '#1E232D';
  const stroke = isWhite ? '#1C2029' : '#94A3B8';
  const detail = isWhite ? '#272C37' : '#CBD5E1';

  switch (piece.type) {
    case 'PAWN':
      return (
        <svg viewBox="0 0 45 45" className="w-[82%] h-[82%] drop-shadow-sm select-none pointer-events-none">
          <path
            d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
            fill={fill}
            stroke={stroke}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'ROOK':
      return (
        <svg viewBox="0 0 45 45" className="w-[82%] h-[82%] drop-shadow-sm select-none pointer-events-none">
          <g fill={fill} stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5" />
            <path d="M34 14l-3 3H14l-3-3" />
            <path d="M31 17v12.5H14V17" />
            <path d="M31 29.5l1.5 2.5h-20l1.5-2.5" />
            <path d="M11 14h23" fill="none" stroke={detail} strokeWidth="1.3" />
          </g>
        </svg>
      );
    case 'KNIGHT':
      return (
        <svg viewBox="0 0 45 45" className="w-[82%] h-[82%] drop-shadow-sm select-none pointer-events-none">
          <g fill={fill} stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M 22,10 C 32.5,11 38.5,18 38,39 L 15,39 C 15,30 25,32.5 23,18" />
            <path d="M 24,18 C 24.38,20.91 18.45,25.37 16,27 C 13,29 13.18,31.34 11,31 C 9.958,30.06 12.41,27.96 11,28 C 10,28 11.19,29.23 10,30 C 9,30 5.997,31 6,26 C 6,24 12,14 12,14 C 12,14 13.89,12.1 14,10.5 C 13.27,9.506 13.5,8.5 13.5,7.5 C 14.5,6.5 16.5,10 16.5,10 L 18.5,10 C 18.5,10 19.28,8.008 21,7 C 22,7 22,10 22,10" />
            <circle cx="15.5" cy="15" r="1.2" fill={detail} stroke="none" />
          </g>
        </svg>
      );
    case 'BISHOP':
      return (
        <svg viewBox="0 0 45 45" className="w-[82%] h-[82%] drop-shadow-sm select-none pointer-events-none">
          <g fill={fill} stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z" />
            <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" />
            <circle cx="22.5" cy="8" r="2.3" />
            <path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" fill="none" stroke={detail} strokeWidth="1.5" />
          </g>
        </svg>
      );
    case 'QUEEN':
      return (
        <svg viewBox="0 0 45 45" className="w-[84%] h-[84%] drop-shadow-sm select-none pointer-events-none">
          <g fill={fill} stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-3.5-14-5 12-5-12L14 25 6.5 13.5 9 26z" />
            <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" />
            <circle cx="6" cy="12" r="2" />
            <circle cx="14" cy="9" r="2" />
            <circle cx="22.5" cy="8" r="2" />
            <circle cx="31" cy="9" r="2" />
            <circle cx="39" cy="12" r="2" />
          </g>
        </svg>
      );
    case 'KING':
      return (
        <svg viewBox="0 0 45 45" className="w-[84%] h-[84%] drop-shadow-sm select-none pointer-events-none">
          <g fill={fill} stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22.5 11.63V6M20 8h5" fill="none" stroke={stroke} strokeWidth="2.2" />
            <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" />
            <path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z" />
            <path d="M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0" fill="none" stroke={detail} strokeWidth="1.4" />
          </g>
        </svg>
      );
  }
}

export function ChessBoard({
  gameState,
  orientation = 'WHITE',
  canInteract = true,
  allowedColor = 'BOTH',
  highlightLegalMoves = true,
  onMove,
}: ChessBoardProps) {
  const [selected, setSelected] = useState<Square | null>(null);
  const [promotionCandidates, setPromotionCandidates] = useState<ChessMove[] | null>(null);

  const canSelectTurn =
    canInteract && (allowedColor === 'BOTH' || allowedColor === gameState.turn);

  const legalMovesForSelected = useMemo(() => {
    if (!selected || !canSelectTurn) return [];
    return legalMovesFrom(gameState, selected);
  }, [gameState, selected, canSelectTurn]);

  const lastMoveSquares = useMemo(() => {
    const last = gameState.moveHistory[gameState.moveHistory.length - 1];
    if (!last || last.length < 4) return null;
    return {
      from: squareFromAlgebraic(last.slice(0, 2)),
      to: squareFromAlgebraic(last.slice(2, 4)),
    };
  }, [gameState.moveHistory]);

  const kingInCheckSq = useMemo(() => {
    if (!isInCheck(gameState, gameState.turn)) return null;
    return findKing(gameState, gameState.turn);
  }, [gameState]);

  const ranks = orientation === 'WHITE' ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const files = orientation === 'WHITE' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];

  function attemptMoveTo(targetSq: Square, fromSq: Square | null = selected) {
    if (!fromSq || !canSelectTurn) return false;
    const moves = legalMovesFrom(gameState, fromSq).filter((m) => sameSquare(m.to, targetSq));
    if (moves.length === 0) return false;

    if (moves.length > 1 && moves.some((m) => m.promotion)) {
      setPromotionCandidates(moves);
      return true;
    }

    setSelected(null);
    onMove(moves[0]);
    return true;
  }

  function handleSquareClick(sq: Square) {
    if (!canSelectTurn) return;

    if (selected && attemptMoveTo(sq, selected)) {
      return;
    }

    const piece = gameState.board[sq.rank * 8 + sq.file];
    if (piece && piece.color === gameState.turn) {
      setSelected(sameSquare(selected, sq) ? null : sq);
    } else {
      setSelected(null);
    }
  }

  function handleDragStart(e: React.DragEvent, sq: Square) {
    if (!canSelectTurn) return;
    const piece = gameState.board[sq.rank * 8 + sq.file];
    if (!piece || piece.color !== gameState.turn) {
      e.preventDefault();
      return;
    }
    setSelected(sq);
    e.dataTransfer.setData('text/plain', `${sq.rank},${sq.file}`);
    e.dataTransfer.effectAllowed = 'move';
  }

  function handleDrop(e: React.DragEvent, targetSq: Square) {
    e.preventDefault();
    if (!canSelectTurn) return;
    const raw = e.dataTransfer.getData('text/plain');
    if (raw) {
      const [r, f] = raw.split(',').map(Number);
      if (!Number.isNaN(r) && !Number.isNaN(f)) {
        attemptMoveTo(targetSq, { rank: r, file: f });
        return;
      }
    }
    attemptMoveTo(targetSq, selected);
  }

  return (
    <div className="relative w-full max-w-[540px] mx-auto select-none">
      <div className="grid grid-cols-8 grid-rows-8 aspect-square w-full rounded-xl overflow-hidden border-2 border-[var(--border-subtle)] shadow-2xl">
        {ranks.map((rank, rVisIdx) =>
          files.map((file, fVisIdx) => {
            const sq: Square = { rank, file };
            const piece = gameState.board[rank * 8 + file];
            const isLight = (rank + file) % 2 === 1;
            const isSelected = sameSquare(selected, sq);
            const isLastFrom = sameSquare(lastMoveSquares?.from, sq);
            const isLastTo = sameSquare(lastMoveSquares?.to, sq);
            const isKingCheck = sameSquare(kingInCheckSq, sq);
            const legalMatch = highlightLegalMoves
              ? legalMovesForSelected.find((m) => sameSquare(m.to, sq))
              : undefined;

            const showRankLabel = fVisIdx === 0;
            const showFileLabel = rVisIdx === 7;
            const coordColor = isLight ? 'text-[#5A4B35]' : 'text-[#E9DEC7]';

            return (
              <div
                key={`${rank}-${file}`}
                onClick={() => handleSquareClick(sq)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => handleDrop(e, sq)}
                style={{
                  backgroundColor: isLight ? 'var(--board-light)' : 'var(--board-dark)',
                }}
                className="relative w-full h-full min-w-0 min-h-0 overflow-hidden flex items-center justify-center cursor-pointer transition-colors"
              >
                {(isLastFrom || isLastTo) && (
                  <div className="absolute inset-0 bg-[var(--gold-accent)]/28 pointer-events-none" />
                )}
                {isSelected && (
                  <div className="absolute inset-0 bg-[var(--gold-accent)]/45 ring-2 ring-inset ring-[var(--gold-accent)] pointer-events-none" />
                )}
                {isKingCheck && (
                  <div className="absolute inset-0 bg-red-600/50 ring-2 ring-inset ring-red-400 animate-pulse pointer-events-none" />
                )}

                {showRankLabel && (
                  <span
                    className={`absolute top-0.5 left-1 text-[10px] font-bold leading-none pointer-events-none ${coordColor}`}
                  >
                    {rank + 1}
                  </span>
                )}
                {showFileLabel && (
                  <span
                    className={`absolute bottom-0.5 right-1 text-[10px] font-bold leading-none pointer-events-none ${coordColor}`}
                  >
                    {String.fromCharCode(97 + file)}
                  </span>
                )}

                {piece && (
                  <div
                    draggable={canSelectTurn && piece.color === gameState.turn}
                    onDragStart={(e) => handleDragStart(e, sq)}
                    className="w-full h-full flex items-center justify-center z-10"
                  >
                    <PieceSvg piece={piece} />
                  </div>
                )}

                {legalMatch && !piece && (
                  <div className="w-[28%] h-[28%] aspect-square rounded-full bg-black/30 z-20 pointer-events-none" />
                )}
                {legalMatch && piece && (
                  <div className="absolute inset-1 rounded-full border-[3.5px] border-black/35 z-20 pointer-events-none" />
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Promotion Picker Modal */}
      {promotionCandidates && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 rounded-xl backdrop-blur-[2px]">
          <div className="rounded-2xl border border-[var(--gold-accent)]/50 bg-[var(--surface-charcoal)] p-4 shadow-2xl space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-center text-[var(--gold-accent)]">
              Promover Peão
            </p>
            <div className="flex items-center gap-2.5">
              {(['QUEEN', 'ROOK', 'BISHOP', 'KNIGHT'] as PieceType[]).map((promoType) => {
                const move = promotionCandidates.find((m) => m.promotion === promoType);
                if (!move) return null;
                return (
                  <button
                    key={promoType}
                    type="button"
                    onClick={() => {
                      setPromotionCandidates(null);
                      setSelected(null);
                      onMove(move);
                    }}
                    className="w-14 h-14 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] hover:border-[var(--gold-accent)] flex items-center justify-center transition cursor-pointer"
                  >
                    <PieceSvg piece={{ color: gameState.turn, type: promoType }} />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
