import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Cpu,
  HelpCircle,
  Lock,
  Puzzle,
  RefreshCw,
  RotateCcw,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AI_DIFFICULTIES,
  AiDifficulty,
  ChessGameState,
  ChessMove,
  PieceColor,
  isGameTerminal,
  moveToUci,
} from '../chess/models';
import {
  INITIAL_FEN,
  applyMove,
  evaluateStatus,
  findMoveFromUci,
  fromFen,
  isInCheck,
  toFen,
} from '../chess/engine';
import { computeAiMoveAsync } from '../chess/aiWorker';
import { TACTICAL_PUZZLES, TacticalPuzzle, maxUnlockedPuzzleLevel } from '../chess/puzzles';
import { playChessSound } from '../chess/sound';
import { ChessBoard } from '../components/ChessBoard';
import {
  getSolvedPuzzles,
  getSoundMuted,
  loadOfflineGame,
  markPuzzleSolved,
  saveOfflineGame,
  setSoundMuted,
} from '../data/localStore';
import { useI18n } from '../i18n';

export function OfflineTrainingScreen({
  showBackButton = false,
  onBack,
}: {
  showBackButton?: boolean;
  onBack?: () => void;
}) {
  const { t } = useI18n();
  const [mode, setMode] = useState<'AI' | 'PUZZLES'>('AI');
  const [muted, setMuted] = useState<boolean>(() => getSoundMuted());

  // --- AI Mode State ---
  const saved = useMemo(() => loadOfflineGame(), []);
  const [difficulty, setDifficulty] = useState<AiDifficulty>(
    () => AI_DIFFICULTIES.find((d) => d.id === saved?.difficultyId) ?? AI_DIFFICULTIES[1]
  );
  const [playerColor, setPlayerColor] = useState<PieceColor>(saved?.playerColor ?? 'WHITE');
  const [orientation, setOrientation] = useState<PieceColor>(saved?.playerColor ?? 'WHITE');
  const [gameState, setGameState] = useState<ChessGameState>(() => {
    if (saved?.fen) {
      const parsed = fromFen(saved.fen);
      parsed.moveHistory = saved.moveHistory || [];
      parsed.sanHistory = saved.sanHistory || [];
      return parsed;
    }
    return fromFen(INITIAL_FEN);
  });
  const [undoStack, setUndoStack] = useState<ChessGameState[]>([]);
  const [aiThinking, setAiThinking] = useState(false);

  // --- Puzzle Mode State ---
  const [solvedSet, setSolvedSet] = useState<Set<string>>(() => getSolvedPuzzles());
  const [activePuzzle, setActivePuzzle] = useState<TacticalPuzzle>(TACTICAL_PUZZLES[0]);
  const [puzzleState, setPuzzleState] = useState<ChessGameState>(() =>
    fromFen(TACTICAL_PUZZLES[0].fen)
  );
  const [puzzleStep, setPuzzleStep] = useState(0);
  const [puzzleFeedback, setPuzzleFeedback] = useState<'IDLE' | 'CORRECT' | 'WRONG' | 'SOLVED'>(
    'IDLE'
  );
  const [showHint, setShowHint] = useState(false);

  const aiAbortRef = useRef(0);
  const status = useMemo(() => evaluateStatus(gameState), [gameState]);
  const terminal = isGameTerminal(status);
  const maxLevel = useMemo(() => maxUnlockedPuzzleLevel(solvedSet), [solvedSet]);

  useEffect(() => {
    saveOfflineGame({
      fen: toFen(gameState),
      difficultyId: difficulty.id,
      playerColor,
      moveHistory: gameState.moveHistory,
      sanHistory: gameState.sanHistory,
    });
  }, [gameState, difficulty.id, playerColor]);

  // Trigger AI turn automatically when it's AI's turn
  useEffect(() => {
    if (mode !== 'AI' || terminal || gameState.turn === playerColor) return;
    const reqToken = ++aiAbortRef.current;
    setAiThinking(true);
    computeAiMoveAsync(gameState, difficulty).then((aiMove) => {
      if (aiAbortRef.current !== reqToken) return;
      setAiThinking(false);
      if (!aiMove) return;
      const next = applyMove(gameState, aiMove);
      const nextStatus = evaluateStatus(next);
      if (isGameTerminal(nextStatus)) playChessSound('end');
      else if (isInCheck(next, next.turn)) playChessSound('check');
      else if (aiMove.capturedPiece) playChessSound('capture');
      else playChessSound('move');
      setGameState(next);
    });
  }, [mode, gameState, playerColor, difficulty, terminal]);

  function handleToggleMute() {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
  }

  function handlePlayerMoveAi(move: ChessMove) {
    if (terminal || aiThinking || gameState.turn !== playerColor) return;
    setUndoStack((prev) => [...prev.slice(-25), gameState]);
    const next = applyMove(gameState, move);
    const nextStatus = evaluateStatus(next);
    if (isGameTerminal(nextStatus)) playChessSound('end');
    else if (isInCheck(next, next.turn)) playChessSound('check');
    else if (move.capturedPiece) playChessSound('capture');
    else playChessSound('move');
    setGameState(next);
  }

  function handleStartNewAiGame(newColor: PieceColor = playerColor, newDiff: AiDifficulty = difficulty) {
    aiAbortRef.current++;
    setAiThinking(false);
    setPlayerColor(newColor);
    setOrientation(newColor);
    setDifficulty(newDiff);
    setUndoStack([]);
    setGameState(fromFen(INITIAL_FEN));
  }

  function handleUndo() {
    if (aiThinking || undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setGameState(prev);
  }

  function selectPuzzle(p: TacticalPuzzle) {
    setActivePuzzle(p);
    setPuzzleState(fromFen(p.fen));
    setPuzzleStep(0);
    setPuzzleFeedback('IDLE');
    setShowHint(false);
  }

  function handlePuzzleMove(move: ChessMove) {
    if (puzzleFeedback === 'SOLVED') return;
    const expectedUci = activePuzzle.solutionUci[puzzleStep];
    const playedUci = moveToUci(move);

    if (playedUci !== expectedUci) {
      playChessSound('check');
      setPuzzleFeedback('WRONG');
      return;
    }

    let nextState = applyMove(puzzleState, move);
    const nextIdx = puzzleStep + 1;

    if (nextIdx >= activePuzzle.solutionUci.length) {
      playChessSound('end');
      setPuzzleState(nextState);
      setPuzzleStep(nextIdx);
      setPuzzleFeedback('SOLVED');
      const updated = markPuzzleSolved(activePuzzle.id);
      setSolvedSet(new Set(updated));
      return;
    }

    // Play opponent forced reply automatically
    const replyUci = activePuzzle.solutionUci[nextIdx];
    const replyMove = findMoveFromUci(nextState, replyUci);
    if (replyMove) {
      playChessSound('move');
      setPuzzleState(nextState);
      setPuzzleFeedback('CORRECT');
      setTimeout(() => {
        nextState = applyMove(nextState, replyMove);
        setPuzzleState(nextState);
        setPuzzleStep(nextIdx + 1);
      }, 360);
    }
  }

  const aiStatusText = useMemo(() => {
    switch (status) {
      case 'CHECKMATE_WHITE_WINS':
        return 'Xeque-mate! Brancas venceram.';
      case 'CHECKMATE_BLACK_WINS':
        return 'Xeque-mate! Pretas venceram.';
      case 'STALEMATE':
        return 'Empate por Rei Afogado.';
      case 'DRAW_FIFTY_MOVES':
        return 'Empate pela regra dos 50 lances.';
      case 'DRAW_INSUFFICIENT_MATERIAL':
        return 'Empate por material insuficiente.';
      case 'CHECK':
        return 'Xeque!';
      default:
        return aiThinking
          ? `IA (${difficulty.label}) pensando...`
          : gameState.turn === playerColor
          ? 'Sua vez de jogar'
          : 'Turno da IA';
    }
  }, [status, aiThinking, difficulty.label, gameState.turn, playerColor]);

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {showBackButton && onBack && (
            <button
              type="button"
              onClick={onBack}
              className="p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] hover:border-[var(--gold-accent)] cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div>
            <h1 className="font-display text-2xl font-bold text-[var(--gold-accent)]">
              {t('offlineTitle')}
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              {t('offlineSubtitle')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleMute}
            className="p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] text-[var(--text-primary)] cursor-pointer"
            title={muted ? 'Ativar sons' : 'Silenciar sons'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-[var(--gold-accent)]" />}
          </button>
          <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-1">
            <button
              type="button"
              onClick={() => setMode('AI')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                mode === 'AI'
                  ? 'bg-[var(--gold-accent)] text-[#111318]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>{t('vsAi')}</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('PUZZLES')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                mode === 'PUZZLES'
                  ? 'bg-[var(--gold-accent)] text-[#111318]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <Puzzle className="w-3.5 h-3.5" />
              <span>
                {t('puzzles')} ({solvedSet.size}/15)
              </span>
            </button>
          </div>
        </div>
      </div>

      {mode === 'AI' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-3">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] px-4 py-2.5 flex items-center justify-between text-xs font-semibold">
              <span className="text-[var(--gold-accent)]">{aiStatusText}</span>
              <span className="text-[var(--text-secondary)]">
                Lance {gameState.fullMoveNumber}
              </span>
            </div>

            <ChessBoard
              gameState={gameState}
              orientation={orientation}
              canInteract={!terminal && !aiThinking}
              allowedColor={playerColor}
              highlightLegalMoves={difficulty.id === 'INICIANTE'}
              onMove={handlePlayerMoveAi}
            />

            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                disabled={undoStack.length === 0 || aiThinking}
                onClick={handleUndo}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                <Undo2 className="w-4 h-4" />
                <span>{t('undo')}</span>
              </button>
              <button
                type="button"
                onClick={() => setOrientation((o) => (o === 'WHITE' ? 'BLACK' : 'WHITE'))}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] text-xs font-semibold cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>{t('flipBoard')}</span>
              </button>
              <button
                type="button"
                onClick={() => handleStartNewAiGame()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--gold-accent)] text-[#111318] text-xs font-bold cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{t('restart')}</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-4 space-y-3">
              <h2 className="font-display text-sm font-bold text-[var(--gold-accent)]">
                Força da Inteligência Artificial
              </h2>
              <div className="grid grid-cols-2 gap-2">
                {AI_DIFFICULTIES.map((d) => {
                  const active = difficulty.id === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => handleStartNewAiGame(playerColor, d)}
                      className={`text-left rounded-xl border p-3 transition cursor-pointer ${
                        active
                          ? 'border-[var(--gold-accent)] bg-[var(--gold-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--surface-variant)]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold">{d.label}</span>
                        <span className="font-mono-clock text-[11px] text-[var(--gold-accent)]">
                          {d.eloLabel}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-1 leading-snug">
                        {d.description}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <span className="text-xs text-[var(--text-secondary)]">Jogar de:</span>
                {(['WHITE', 'BLACK'] as PieceColor[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => handleStartNewAiGame(c, difficulty)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                      playerColor === c
                        ? 'border-[var(--gold-accent)] bg-[var(--gold-soft)] text-[var(--gold-accent)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-variant)]'
                    }`}
                  >
                    {c === 'WHITE' ? 'Brancas' : 'Pretas'}
                  </button>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-4 space-y-2">
              <h2 className="font-display text-sm font-bold">Histórico de Lances</h2>
              <div className="max-h-56 overflow-y-auto grid grid-cols-2 gap-x-4 gap-y-1 text-xs font-mono-clock bg-[var(--surface-variant)] rounded-xl p-3">
                {gameState.sanHistory.length === 0 ? (
                  <span className="col-span-2 text-[var(--text-secondary)] font-sans">
                    Faça o primeiro lance no tabuleiro.
                  </span>
                ) : (
                  Array.from({ length: Math.ceil(gameState.sanHistory.length / 2) }).map((_, i) => (
                    <div key={i} className="col-span-2 flex items-center gap-3">
                      <span className="text-[var(--text-secondary)] w-6">{i + 1}.</span>
                      <span className="w-16">{gameState.sanHistory[i * 2]}</span>
                      <span>{gameState.sanHistory[i * 2 + 1] ?? ''}</span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-3">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold uppercase text-[var(--gold-accent)]">
                  Nível {activePuzzle.level} • {activePuzzle.levelName}
                </span>
                <h2 className="font-display text-base font-bold">{activePuzzle.title}</h2>
                <p className="text-xs text-[var(--text-secondary)]">{activePuzzle.objective}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowHint((v) => !v)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-semibold cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5 text-[var(--gold-accent)]" />
                  <span>Dica</span>
                </button>
                <button
                  type="button"
                  onClick={() => selectPuzzle(activePuzzle)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reiniciar</span>
                </button>
              </div>
            </div>

            {showHint && (
              <div className="rounded-xl border border-[var(--gold-accent)]/40 bg-[var(--gold-soft)] px-4 py-2.5 text-xs text-[var(--text-primary)]">
                <strong>Dica:</strong> {activePuzzle.hint}
              </div>
            )}

            {puzzleFeedback === 'WRONG' && (
              <div className="rounded-xl border border-[var(--danger-accent)]/50 bg-[var(--danger-accent)]/15 px-4 py-2.5 text-xs text-[var(--danger-accent)] font-semibold">
                Lance incorreto! Tente outra continuação mais forçada.
              </div>
            )}
            {puzzleFeedback === 'SOLVED' && (
              <div className="rounded-xl border border-[var(--emerald-accent)]/50 bg-[var(--emerald-soft)] px-4 py-2.5 text-xs text-[var(--emerald-accent)] font-bold">
                Excelente! Quebra-cabeça resolvido!
              </div>
            )}

            <ChessBoard
              gameState={puzzleState}
              orientation={activePuzzle.playerColor}
              canInteract={puzzleFeedback !== 'SOLVED'}
              allowedColor={activePuzzle.playerColor}
              highlightLegalMoves
              onMove={handlePuzzleMove}
            />
          </div>

          <div className="lg:col-span-5 space-y-3">
            {[1, 2, 3, 4, 5].map((lvl) => {
              const locked = lvl > maxLevel;
              const items = TACTICAL_PUZZLES.filter((p) => p.level === lvl);
              return (
                <div
                  key={lvl}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--gold-accent)]">
                      Nível {lvl} — {items[0]?.levelName}
                    </span>
                    {locked && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                        <Lock className="w-3 h-3" />
                        <span>Resolva 2 do nível anterior</span>
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {items.map((p) => {
                      const solved = solvedSet.has(p.id);
                      const isCurrent = activePuzzle.id === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          disabled={locked}
                          onClick={() => selectPuzzle(p)}
                          className={`px-3 py-2 rounded-xl border text-left text-xs flex items-center justify-between transition cursor-pointer disabled:opacity-45 ${
                            isCurrent
                              ? 'border-[var(--gold-accent)] bg-[var(--gold-soft)] font-bold'
                              : 'border-[var(--border-subtle)] bg-[var(--surface-variant)]'
                          }`}
                        >
                          <span>{p.title}</span>
                          {solved && <CheckCircle2 className="w-4 h-4 text-[var(--emerald-accent)]" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
