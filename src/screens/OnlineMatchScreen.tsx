import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Flag,
  Handshake,
  RefreshCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  applyMove,
  evaluateStatus,
  fromFen,
  isInCheck,
  toFen,
} from '../chess/engine';
import {
  ChessMove,
  PieceColor,
  isGameTerminal,
  moveToUci,
} from '../chess/models';
import { playChessSound } from '../chess/sound';
import { ChessBoard } from '../components/ChessBoard';
import { ConfirmModal } from '../components/ConfirmModal';
import { CountryFlag } from '../components/CountryFlag';
import { getSoundMuted, setSoundMuted } from '../data/localStore';
import { OnlineMatch, PlayerProfile } from '../data/models';

function formatClock(ms: number): string {
  const clamped = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function OnlineMatchScreen({
  match,
  currentPlayer,
  onBack,
  onSubmitMove,
  onOfferDraw,
  onRespondDraw,
  onResign,
  onTimeout,
}: {
  match: OnlineMatch | null;
  currentPlayer: PlayerProfile;
  onBack: () => void;
  onSubmitMove: (params: {
    matchId: string;
    fen: string;
    moves: string[];
    nextTurn: PieceColor;
    whiteTimeMs: number;
    blackTimeMs: number;
    status: 'ACTIVE' | 'FINISHED';
    winnerId?: string;
    resultReason?: string;
  }) => void;
  onOfferDraw: (matchId: string) => void;
  onRespondDraw: (match: OnlineMatch, accept: boolean) => void;
  onResign: (match: OnlineMatch) => void;
  onTimeout: (match: OnlineMatch, loserColor: PieceColor) => void;
}) {
  const [flipped, setFlipped] = useState(false);
  const [muted, setMuted] = useState(() => getSoundMuted());
  const [confirmResign, setConfirmResign] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());

  const matchStatus = match?.status;
  const matchId = match?.id;

  useEffect(() => {
    if (matchStatus !== 'ACTIVE') return;
    const id = setInterval(() => setNowTick(Date.now()), 250);
    return () => clearInterval(id);
  }, [matchStatus, matchId]);

  const gameState = useMemo(() => {
    if (!match) return fromFen();
    const parsed = fromFen(match.fen);
    parsed.moveHistory = match.moves;
    return parsed;
  }, [match]);

  const myColor: PieceColor = useMemo(() => {
    if (!match) return 'WHITE';
    return match.blackId === currentPlayer.userId ? 'BLACK' : 'WHITE';
  }, [match, currentPlayer.userId]);

  const isParticipant = Boolean(
    match && (match.whiteId === currentPlayer.userId || match.blackId === currentPlayer.userId)
  );

  const orientation: PieceColor = flipped
    ? myColor === 'WHITE'
      ? 'BLACK'
      : 'WHITE'
    : myColor;

  // Live clock interpolation
  const { liveWhiteMs, liveBlackMs } = useMemo(() => {
    if (!match) return { liveWhiteMs: 0, liveBlackMs: 0 };
    if (match.status !== 'ACTIVE' || match.moves.length === 0 || match.lastMoveAtMs <= 0) {
      return { liveWhiteMs: match.whiteTimeMs, liveBlackMs: match.blackTimeMs };
    }
    const elapsed = Math.max(0, nowTick - match.lastMoveAtMs);
    if (match.turn === 'WHITE') {
      return {
        liveWhiteMs: Math.max(0, match.whiteTimeMs - elapsed),
        liveBlackMs: match.blackTimeMs,
      };
    }
    return {
      liveWhiteMs: match.whiteTimeMs,
      liveBlackMs: Math.max(0, match.blackTimeMs - elapsed),
    };
  }, [match, nowTick]);

  // Automatic timeout check for active participant
  useEffect(() => {
    if (!match || match.status !== 'ACTIVE' || !isParticipant || match.moves.length === 0) return;
    if (match.turn === 'WHITE' && liveWhiteMs <= 0) {
      onTimeout(match, 'WHITE');
    } else if (match.turn === 'BLACK' && liveBlackMs <= 0) {
      onTimeout(match, 'BLACK');
    }
  }, [match, isParticipant, liveWhiteMs, liveBlackMs, onTimeout]);

  const resultHeadline = useMemo(() => {
    if (!match || match.status !== 'FINISHED') return '';
    if (match.winnerId === 'DRAW' || !match.winnerId) return 'Empate!';
    return match.winnerId === currentPlayer.userId ? 'Você Venceu!' : 'Derrota';
  }, [match, currentPlayer.userId]);

  if (!match) {
    return (
      <div className="max-w-4xl mx-auto p-6 text-center space-y-4">
        <p className="text-sm text-[var(--text-secondary)]">Carregando partida...</p>
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-sm cursor-pointer"
        >
          Voltar
        </button>
      </div>
    );
  }

  function handleMove(move: ChessMove) {
    if (!match || match.status !== 'ACTIVE' || !isParticipant || match.turn !== myColor) return;
    const nextState = applyMove(gameState, move);
    const nextFen = toFen(nextState);
    const nextStatus = evaluateStatus(nextState);
    const incMs = match.incrementSeconds * 1000;

    const updatedWhiteMs =
      myColor === 'WHITE' ? Math.max(0, liveWhiteMs + incMs) : match.whiteTimeMs;
    const updatedBlackMs =
      myColor === 'BLACK' ? Math.max(0, liveBlackMs + incMs) : match.blackTimeMs;

    let status: 'ACTIVE' | 'FINISHED' = 'ACTIVE';
    let winnerId = '';
    let resultReason = '';

    if (isGameTerminal(nextStatus)) {
      status = 'FINISHED';
      playChessSound('end');
      if (nextStatus === 'CHECKMATE_WHITE_WINS') {
        winnerId = match.whiteId;
        resultReason = 'Xeque-mate';
      } else if (nextStatus === 'CHECKMATE_BLACK_WINS') {
        winnerId = match.blackId;
        resultReason = 'Xeque-mate';
      } else {
        winnerId = 'DRAW';
        resultReason =
          nextStatus === 'STALEMATE'
            ? 'Rei Afogado'
            : nextStatus === 'DRAW_FIFTY_MOVES'
            ? 'Regra dos 50 lances'
            : 'Material insuficiente';
      }
    } else {
      if (isInCheck(nextState, nextState.turn)) playChessSound('check');
      else if (move.capturedPiece) playChessSound('capture');
      else playChessSound('move');
    }

    onSubmitMove({
      matchId: match.id,
      fen: nextFen,
      moves: [...match.moves, moveToUci(move)],
      nextTurn: nextState.turn,
      whiteTimeMs: updatedWhiteMs,
      blackTimeMs: updatedBlackMs,
      status,
      winnerId,
      resultReason,
    });
  }

  const topIsWhite = orientation === 'BLACK';
  const topPlayer = topIsWhite
    ? { name: match.whiteName, country: match.whiteCountry, time: liveWhiteMs, active: match.turn === 'WHITE' }
    : { name: match.blackName || 'Aguardando...', country: match.blackCountry, time: liveBlackMs, active: match.turn === 'BLACK' };
  const bottomPlayer = topIsWhite
    ? { name: match.blackName || 'Aguardando...', country: match.blackCountry, time: liveBlackMs, active: match.turn === 'BLACK' }
    : { name: match.whiteName, country: match.whiteCountry, time: liveWhiteMs, active: match.turn === 'WHITE' };

  const incomingDrawOffer =
    match.status === 'ACTIVE' &&
    Boolean(match.drawOfferBy) &&
    match.drawOfferBy !== currentPlayer.userId &&
    isParticipant;

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] hover:border-[var(--gold-accent)] cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="font-display text-lg sm:text-xl font-bold text-[var(--gold-accent)]">
              Partida Online • {Math.round(match.baseSeconds / 60)}+{match.incrementSeconds}
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              {match.groupName || (match.matchType === 'CHAMPIONSHIP' ? 'Campeonato' : 'Arena Ao Vivo')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const next = !muted;
              setMuted(next);
              setSoundMuted(next);
            }}
            className="p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] cursor-pointer"
            title={muted ? 'Ativar som' : 'Silenciar som'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-[var(--gold-accent)]" />}
          </button>
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Inverter</span>
          </button>
        </div>
      </div>

      {incomingDrawOffer && (
        <div className="rounded-2xl border border-[var(--gold-accent)]/50 bg-[var(--gold-soft)] p-3.5 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs sm:text-sm font-semibold">
            O adversário propôs empate nesta partida.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onRespondDraw(match, false)}
              className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] text-xs font-semibold cursor-pointer"
            >
              Recusar
            </button>
            <button
              type="button"
              onClick={() => onRespondDraw(match, true)}
              className="px-4 py-1.5 rounded-lg bg-[var(--emerald-accent)] text-[#0F1419] text-xs font-bold cursor-pointer"
            >
              Aceitar Empate
            </button>
          </div>
        </div>
      )}

      {match.status === 'FINISHED' && (
        <div className="rounded-2xl border border-[var(--gold-accent)]/50 bg-[var(--surface-charcoal)] p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--gold-accent)]">
              {resultHeadline}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Motivo: {match.resultReason || 'Partida encerrada'}
            </p>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="px-4 py-2 rounded-xl bg-[var(--gold-accent)] text-[#111318] text-xs font-bold cursor-pointer"
          >
            Voltar para a Arena
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-3">
          {/* Top Player Clock Bar */}
          <div
            className={`rounded-xl border px-4 py-2.5 flex items-center justify-between ${
              topPlayer.active && match.status === 'ACTIVE'
                ? 'border-[var(--gold-accent)] bg-[var(--gold-soft)]'
                : 'border-[var(--border-subtle)] bg-[var(--surface-charcoal)]'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold text-sm">
              {topPlayer.country ? <CountryFlag code={topPlayer.country} size="sm" /> : <span>⏳</span>}
              <span>{topPlayer.name}</span>
            </div>
            <div className="font-mono-clock text-lg font-bold">{formatClock(topPlayer.time)}</div>
          </div>

          <ChessBoard
            gameState={gameState}
            orientation={orientation}
            canInteract={match.status === 'ACTIVE' && isParticipant}
            allowedColor={myColor}
            highlightLegalMoves
            onMove={handleMove}
          />

          {/* Bottom Player Clock Bar */}
          <div
            className={`rounded-xl border px-4 py-2.5 flex items-center justify-between ${
              bottomPlayer.active && match.status === 'ACTIVE'
                ? 'border-[var(--gold-accent)] bg-[var(--gold-soft)]'
                : 'border-[var(--border-subtle)] bg-[var(--surface-charcoal)]'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold text-sm">
              {bottomPlayer.country ? <CountryFlag code={bottomPlayer.country} size="sm" /> : <span>⏳</span>}
              <span>{bottomPlayer.name}</span>
            </div>
            <div className="font-mono-clock text-lg font-bold">{formatClock(bottomPlayer.time)}</div>
          </div>

          {match.status === 'ACTIVE' && isParticipant && (
            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                type="button"
                disabled={match.drawOfferBy === currentPlayer.userId}
                onClick={() => onOfferDraw(match.id)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] text-xs font-semibold hover:border-[var(--gold-accent)] disabled:opacity-50 cursor-pointer"
              >
                <Handshake className="w-4 h-4 text-[var(--gold-accent)]" />
                <span>
                  {match.drawOfferBy === currentPlayer.userId ? 'Empate Proposto' : 'Propor Empate'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmResign(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--danger-accent)]/40 bg-[var(--danger-accent)]/10 text-xs font-semibold text-[var(--danger-accent)] cursor-pointer"
              >
                <Flag className="w-4 h-4" />
                <span>Abandonar</span>
              </button>
            </div>
          )}
        </div>

        <aside className="lg:col-span-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-4 space-y-3">
          <h2 className="font-display text-sm font-bold text-[var(--gold-accent)]">
            Lances da Partida ({match.moves.length})
          </h2>
          <div className="max-h-[420px] overflow-y-auto rounded-xl bg-[var(--surface-variant)] p-3 font-mono-clock text-xs space-y-1">
            {match.moves.length === 0 ? (
              <p className="font-sans text-[var(--text-secondary)]">
                {match.status === 'WAITING'
                  ? 'Aguardando oponente aceitar a partida.'
                  : 'Aguardando primeiro lance das Brancas.'}
              </p>
            ) : (
              Array.from({ length: Math.ceil(match.moves.length / 2) }).map((_, idx) => (
                <div key={idx} className="flex items-center gap-3">
                  <span className="text-[var(--text-secondary)] w-6">{idx + 1}.</span>
                  <span className="w-16">{match.moves[idx * 2]}</span>
                  <span>{match.moves[idx * 2 + 1] ?? ''}</span>
                </div>
              ))
            )}
          </div>
        </aside>
      </div>

      <ConfirmModal
        open={confirmResign}
        title="Abandonar Partida?"
        message="Você perderá esta partida por abandono e os pontos serão contabilizados para o adversário."
        confirmLabel="Sim, Abandonar"
        danger
        onConfirm={() => {
          setConfirmResign(false);
          onResign(match);
        }}
        onCancel={() => setConfirmResign(false)}
      />
    </div>
  );
}
