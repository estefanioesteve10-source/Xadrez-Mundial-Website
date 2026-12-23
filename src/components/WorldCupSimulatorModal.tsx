import { useMemo, useState } from 'react';
import {
  BellPlus,
  Calendar,
  Check,
  Clock,
  Crown,
  ExternalLink,
  GitBranch,
  Layers,
  Shuffle,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  computeProportionalTopN,
  normalizeWorldCupSlots,
} from '../data/leagueScheduler';
import { CompetitionType, PlayerProfile } from '../data/models';
import {
  SimBracketNode,
  SimParticipant,
  simulateTournament,
} from '../data/tournamentSimulator';
import {
  buildGoogleCalendarUrl,
  downloadMatchCalendarIcs,
  formatMatchDateTimeLocal,
  formatMatchShortDateTimeLocal,
  formatMatchTimeOnlyLocal,
  getUserTimeZoneLabel,
} from '../utils/matchCalendar';
import { CountryFlag } from './CountryFlag';

function formatShortDate(ms: number): string {
  if (!ms || ms <= 0) return '—';
  return new Date(ms).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
  });
}

function formatFullDate(ms: number): string {
  if (!ms || ms <= 0) return '—';
  return new Date(ms).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/**
 * Recursive symmetrical World Cup bracket subtree.
 * - `side="left"` grows Left -> Center (opening flag matchups on the left edge, golden fork on the right).
 * - `side="right"` grows Right -> Center (opening flag matchups on the right edge, golden fork on the left).
 */
function BracketSubtree({
  node,
  side,
  compact,
  onSelectParticipant,
}: {
  node: SimBracketNode;
  side: 'left' | 'right';
  compact: boolean;
  onSelectParticipant: (p: SimParticipant) => void;
}) {
  const isLeft = side === 'left';

  // Leaf node = opening knockout matchup with real drawn country flags + first/last name initials
  if (!node.children) {
    const flagSize = compact ? 'md' : 'lg';
    return (
      <div
        className={`group relative flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/45 bg-[#0E131B]/95 px-2 py-1.5 shadow-[0_0_12px_rgba(212,175,55,0.08)] hover:border-[#F5D061] transition ${
          compact ? 'min-w-[152px]' : 'min-w-[178px]'
        }`}
        title={`${node.matchLabel} (${formatMatchDateTimeLocal(node.scheduledAtMs)}): ${node.white.name} × ${node.black.name}`}
      >
        <button
          type="button"
          onClick={() => node.white.participant && onSelectParticipant(node.white.participant)}
          className="flex flex-col items-center min-w-[48px] flex-1 rounded-lg py-0.5 hover:bg-[#D4AF37]/15 transition cursor-pointer"
          title={`Ver dados de ${node.white.name}`}
        >
          <div className="rounded-[5px] p-[2px] bg-white/90 shadow-sm">
            <CountryFlag code={node.white.countryCode} size={flagSize} />
          </div>
          <span className="mt-1 text-[10px] font-extrabold tracking-wider text-[#F3E5AB] leading-none">
            {node.white.initials}
          </span>
          {node.white.seedLabel && (
            <span className="text-[8px] text-[var(--text-secondary)] leading-tight">
              {node.white.seedLabel}
            </span>
          )}
        </button>

        <div className="flex flex-col items-center justify-center px-0.5 shrink-0">
          <span className="text-[10px] font-extrabold text-[#D4AF37]">×</span>
          <span className="text-[8px] font-mono text-[var(--text-secondary)] leading-none mt-0.5">
            {formatShortDate(node.scheduledAtMs)}
          </span>
          <span className="text-[8px] font-mono text-[#F5D061]/85 leading-none mt-0.5">
            {formatMatchTimeOnlyLocal(node.scheduledAtMs)}
          </span>
        </div>

        <button
          type="button"
          onClick={() => node.black.participant && onSelectParticipant(node.black.participant)}
          className="flex flex-col items-center min-w-[48px] flex-1 rounded-lg py-0.5 hover:bg-[#D4AF37]/15 transition cursor-pointer"
          title={`Ver dados de ${node.black.name}`}
        >
          <div className="rounded-[5px] p-[2px] bg-white/90 shadow-sm">
            <CountryFlag code={node.black.countryCode} size={flagSize} />
          </div>
          <span className="mt-1 text-[10px] font-extrabold tracking-wider text-[#F3E5AB] leading-none">
            {node.black.initials}
          </span>
          {node.black.seedLabel && (
            <span className="text-[8px] text-[var(--text-secondary)] leading-tight">
              {node.black.seedLabel}
            </span>
          )}
        </button>
      </div>
    );
  }

  // Internal node (Quartas / Semifinal): renders its 2 child subtrees + exact golden bracket fork
  return (
    <div
      className={`flex items-stretch ${isLeft ? 'flex-row' : 'flex-row-reverse'}`}
    >
      {/* Two stacked child subtrees */}
      <div className={`flex flex-col justify-between ${compact ? 'gap-2' : 'gap-3'}`}>
        <div className="flex-1 flex items-center">
          <BracketSubtree
            node={node.children[0]}
            side={side}
            compact={compact}
            onSelectParticipant={onSelectParticipant}
          />
        </div>
        <div className="flex-1 flex items-center">
          <BracketSubtree
            node={node.children[1]}
            side={side}
            compact={compact}
            onSelectParticipant={onSelectParticipant}
          />
        </div>
      </div>

      {/* Golden Bracket Fork Connector connecting 25% & 75% to 50% */}
      <div className="relative w-7 shrink-0">
        {/* Top arm + upper half of vertical spine (from 25% to 50%) */}
        <div
          className={`absolute top-[25%] h-[25%] w-3.5 border-[#D4AF37]/80 ${
            isLeft
              ? 'left-0 border-t-2 border-r-2 rounded-tr-md'
              : 'right-0 border-t-2 border-l-2 rounded-tl-md'
          }`}
        />
        {/* Bottom arm + lower half of vertical spine (from 50% to 75%) */}
        <div
          className={`absolute top-[50%] h-[25%] w-3.5 border-[#D4AF37]/80 ${
            isLeft
              ? 'left-0 border-b-2 border-r-2 rounded-br-md'
              : 'right-0 border-b-2 border-l-2 rounded-bl-md'
          }`}
        />
        {/* Center outgoing stem from 50% to next node */}
        <div
          className={`absolute top-1/2 -translate-y-1/2 h-[2px] w-3.5 bg-[#D4AF37]/80 ${
            isLeft ? 'right-0' : 'left-0'
          }`}
        />
      </div>

      {/* Current Stage Pill (Quartas / Semifinal) */}
      <div className="flex items-center">
        <div
          className="rounded-xl border border-[#D4AF37]/45 bg-[#121824] px-2.5 py-1.5 text-center min-w-[82px] shadow-sm"
          title={`${node.matchLabel} • ${formatMatchDateTimeLocal(node.scheduledAtMs)}`}
        >
          <div className="text-[9px] font-bold uppercase tracking-wider text-[#F5D061] leading-tight">
            {node.stageLabel}
          </div>
          <div className="text-[9px] font-mono text-[var(--text-secondary)] mt-0.5">
            {formatMatchShortDateTimeLocal(node.scheduledAtMs)}
          </div>
        </div>
      </div>
    </div>
  );
}

type SimViewTab = 'BRACKET' | 'GROUPS' | 'CALENDAR';

export function WorldCupSimulatorModal({
  open,
  initialParticipants,
  initialRoundIntervalDays,
  initialStartAtMs,
  title,
  compType,
  scope,
  countryCode,
  topCountryRankLimit,
  realPlayers = [],
  onClose,
  onApplyToForm,
}: {
  open: boolean;
  initialParticipants: number;
  initialRoundIntervalDays: number;
  initialStartAtMs: number;
  title: string;
  compType: CompetitionType;
  scope: 'GLOBAL' | 'LOCAL';
  countryCode: string;
  topCountryRankLimit: number;
  realPlayers?: PlayerProfile[];
  onClose: () => void;
  onApplyToForm?: (participants: number, roundIntervalDays: number) => void;
}) {
  const [simParticipants, setSimParticipants] = useState(
    Math.min(256, normalizeWorldCupSlots(initialParticipants || 32))
  );
  const [simIntervalDays, setSimIntervalDays] = useState(
    Math.max(1, Math.min(14, initialRoundIntervalDays || 2))
  );
  const [seed, setSeed] = useState(1);
  const [viewTab, setViewTab] = useState<SimViewTab>('BRACKET');
  const [lastInitialKey, setLastInitialKey] = useState('');
  const [selectedParticipant, setSelectedParticipant] = useState<SimParticipant | null>(null);
  const userTzLabel = useMemo(() => getUserTimeZoneLabel(), []);

  // Sync defaults whenever the modal is freshly opened with updated form values
  const openKey = open ? `${initialParticipants}_${initialRoundIntervalDays}` : '';
  if (open && openKey !== lastInitialKey) {
    setLastInitialKey(openKey);
    setSimParticipants(Math.min(256, normalizeWorldCupSlots(initialParticipants || 32)));
    setSimIntervalDays(Math.max(1, Math.min(14, initialRoundIntervalDays || 2)));
  }

  const sim = useMemo(
    () =>
      simulateTournament({
        participantCount: simParticipants,
        roundIntervalDays: simIntervalDays,
        startAtMs: initialStartAtMs > 0 ? initialStartAtMs : Date.now(),
        seed,
        scope,
        countryCode,
        compType,
        realPlayers,
      }),
    [simParticipants, simIntervalDays, initialStartAtMs, seed, scope, countryCode, compType, realPlayers]
  );

  if (!open) return null;

  const isCompactBracket = sim.bracketSize >= 32;
  const proportionalTopN = computeProportionalTopN(simParticipants);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm">
      <div className="w-full max-w-[1260px] max-h-[94vh] flex flex-col rounded-3xl border border-[#D4AF37]/45 bg-[#0A0E14] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-[var(--border-subtle)] bg-[#0F141D] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#F5D061] flex items-center justify-center shrink-0">
              <Trophy className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-widest text-[#F5D061]">
                Simulador de Grupos, Calendário & Chaveamento
              </div>
              <h2 className="font-display text-base sm:text-lg font-bold text-[var(--text-primary)] truncate">
                {title || 'Copa do Mundo • Simulação'}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onApplyToForm && (
              <button
                type="button"
                onClick={() => {
                  onApplyToForm(simParticipants, simIntervalDays);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--emerald-accent)] text-[#0F1419] text-xs font-bold hover:opacity-90 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Aplicar ({simParticipants} atletas)</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              aria-label="Fechar simulador"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Interactive Controls Bar */}
        <div className="px-4 sm:px-6 py-3 border-b border-[var(--border-subtle)] bg-[#0C1018] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-[var(--text-secondary)]">
                Vagas (×2):
              </label>
              <button
                type="button"
                disabled={simParticipants <= 32}
                onClick={() => setSimParticipants((v) => Math.max(32, v / 2))}
                className="px-2 py-1 rounded-lg border border-[var(--border-subtle)] bg-[#141A24] text-xs font-bold text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
                title="Dividir por 2"
              >
                ÷2
              </button>
              <span className="min-w-[44px] text-center px-2 py-1 rounded-lg border border-[#D4AF37]/50 bg-[#141A24] text-xs font-bold text-[#F5D061]">
                {simParticipants}
              </span>
              <button
                type="button"
                disabled={simParticipants >= 256}
                onClick={() => setSimParticipants((v) => Math.min(256, v * 2))}
                className="px-2 py-1 rounded-lg border border-[var(--border-subtle)] bg-[#141A24] text-xs font-bold text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
                title="Multiplicar por 2"
              >
                ×2
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {[32, 64, 128, 256].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setSimParticipants(preset)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    simParticipants === preset
                      ? 'bg-[#D4AF37] text-[#111318]'
                      : 'bg-[#141A24] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <label className="text-[11px] text-[var(--text-secondary)]">Rodadas:</label>
              <input
                type="number"
                min={1}
                max={14}
                value={simIntervalDays}
                onChange={(e) =>
                  setSimIntervalDays(Math.max(1, Math.min(14, Number(e.target.value) || 1)))
                }
                className="w-14 rounded-xl border border-[var(--border-subtle)] bg-[#141A24] px-2 py-1.5 text-xs font-bold text-center"
              />
              <span className="text-[11px] text-[var(--text-secondary)]">dia(s)</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSeed((s) => s + 1)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-[#D4AF37]/50 bg-[#D4AF37]/10 text-[#F5D061] text-xs font-bold hover:bg-[#D4AF37]/20 cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Sortear Novamente</span>
          </button>
        </div>

        {/* Summary KPI Strip */}
        <div className="px-4 sm:px-6 py-2.5 border-b border-[var(--border-subtle)] bg-[#0A0E14] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs shrink-0">
          <div className="rounded-xl bg-[#111621] border border-[var(--border-subtle)] px-3 py-2">
            <div className="text-[10px] text-[var(--text-secondary)]">8 Grupos (A–H)</div>
            <div className="font-bold text-[#F5D061]">
              {sim.playersPerGroup}/grupo • Passam {sim.advancesPerGroup} (50%)
            </div>
          </div>
          <div className="rounded-xl bg-[#111621] border border-[var(--border-subtle)] px-3 py-2">
            <div className="text-[10px] text-[var(--text-secondary)]">Mata-Mata</div>
            <div className="font-bold text-[var(--emerald-accent)]">
              Chave de {sim.bracketSize} ({sim.stageHeaders[0]?.label})
            </div>
          </div>
          <div className="rounded-xl bg-[#111621] border border-[var(--border-subtle)] px-3 py-2">
            <div className="text-[10px] text-[var(--text-secondary)]">Total de Jogos</div>
            <div className="font-bold text-[var(--text-primary)]">
              {sim.summary.totalMatches} ({sim.summary.groupMatches} gr. + {sim.summary.knockoutMatches} ko)
            </div>
          </div>
          <div className="rounded-xl bg-[#111621] border border-[var(--border-subtle)] px-3 py-2">
            <div className="text-[10px] text-[var(--text-secondary)]">Rodadas / Duração</div>
            <div className="font-bold text-[var(--text-primary)]">
              {sim.summary.totalRounds} rodadas • ~{sim.summary.totalDays} dias
            </div>
          </div>
          <div className="rounded-xl bg-[#111621] border border-[var(--border-subtle)] px-3 py-2">
            <div className="text-[10px] text-[var(--text-secondary)]">Início Simulado</div>
            <div className="font-bold text-[var(--text-primary)]">
              {formatFullDate(sim.startAtMs)}
            </div>
          </div>
          <div className="rounded-xl bg-[#111621] border border-[#D4AF37]/35 px-3 py-2">
            <div className="text-[10px] text-[#F5D061]">Grande Final</div>
            <div className="font-bold text-[#F5D061]">
              {formatFullDate(sim.finalMatch.scheduledAtMs)}
            </div>
          </div>
        </div>

        {/* Sub-view Switcher */}
        <div className="px-4 sm:px-6 pt-3 pb-2 bg-[#0A0E14] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[#111621] p-1 gap-1">
            {[
              { id: 'BRACKET' as const, label: 'Chaveamento até a Final', icon: GitBranch },
              { id: 'GROUPS' as const, label: `Grupos (${sim.groupCount})`, icon: Layers },
              {
                id: 'CALENDAR' as const,
                label: `Calendário (${sim.summary.totalRounds} Rodadas)`,
                icon: Calendar,
              },
            ].map((t) => {
              const Icon = t.icon;
              const active = viewTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setViewTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    active
                      ? 'bg-[#D4AF37] text-[#111318]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5 text-sky-400 font-semibold">
              <Clock className="w-3.5 h-3.5" />
              <span>Fuso local: {userTzLabel}</span>
            </span>
            {compType === 'WORLD_CUP' && (
              <span className="inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#F5D061]" />
                <span>
                  Proporção p/ {simParticipants} vagas:{' '}
                  <strong className="text-[#F5D061]">Top {proportionalTopN}</strong>/país (base{' '}
                  {topCountryRankLimit}) • 8 grupos de {sim.playersPerGroup} → metade (
                  {sim.qualifiersCount}) avança.
                </span>
              </span>
            )}
          </div>
        </div>

        {/* Main Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 pb-6 pt-2">
          {/* VIEW 1: SYMMETRICAL WORLD CUP BRACKET (INSPIRED BY REFERENCE IMAGE) */}
          {viewTab === 'BRACKET' && (
            <div
              className="rounded-3xl border border-[#D4AF37]/35 p-4 sm:p-6 overflow-x-auto"
              style={{
                background:
                  'radial-gradient(circle at 50% 0%, rgba(212,175,55,0.16) 0%, rgba(8,10,15,0.98) 38%, rgba(6,8,12,1) 100%)',
              }}
            >
              {/* Stage Timeline Header */}
              <div className="flex flex-wrap items-center justify-center gap-2 mb-5">
                <span className="px-2.5 py-1 rounded-full bg-[#151B26] border border-[var(--border-subtle)] text-[10px] font-bold text-[var(--text-secondary)]">
                  Grupos ({sim.groupStageRounds} rodadas): {formatShortDate(sim.startAtMs)} →{' '}
                  {formatShortDate(
                    sim.startAtMs + sim.groupStageRounds * sim.roundIntervalDays * 86400000
                  )}
                </span>
                {sim.stageHeaders.map((st) => (
                  <span
                    key={st.key}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                      st.key === 'FINAL'
                        ? 'bg-[#D4AF37] text-[#111318]'
                        : 'bg-[#D4AF37]/12 border border-[#D4AF37]/40 text-[#F5D061]'
                    }`}
                  >
                    {st.label} • {formatShortDate(st.scheduledAtMs)}
                  </span>
                ))}
              </div>

              {sim.bracketSize === 2 || !sim.leftRoot || !sim.rightRoot ? (
                /* Direct Final (2-3 participants) */
                <div className="py-10 flex flex-col items-center justify-center gap-4">
                  <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/50 text-[#F5D061] text-xs font-bold uppercase tracking-wider">
                    <Crown className="w-4 h-4" />
                    <span>Grande Final Direta • {formatFullDate(sim.finalMatch.scheduledAtMs)}</span>
                  </div>
                  <div className="flex items-center gap-5 rounded-2xl border-2 border-[#D4AF37] bg-[#101520] px-6 py-5 shadow-[0_0_30px_rgba(212,175,55,0.2)]">
                    <div className="flex flex-col items-center gap-1.5">
                      <div className="rounded-md p-1 bg-white">
                        <CountryFlag code={sim.finalMatch.white.countryCode} size="xl" />
                      </div>
                      <span className="text-xs font-bold text-[#F5D061]">
                        {sim.finalMatch.white.name}
                      </span>
                    </div>
                    <span className="font-display text-xl font-black text-[#D4AF37]">×</span>
                    <div className="flex flex-col items-center gap-1.5">
                      <div className="rounded-md p-1 bg-white">
                        <CountryFlag code={sim.finalMatch.black.countryCode} size="xl" />
                      </div>
                      <span className="text-xs font-bold text-[#F5D061]">
                        {sim.finalMatch.black.name}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                /* Symmetrical World Cup Tree: Left Side -> Golden Center Final <- Right Side */
                <div className="min-w-max mx-auto flex items-center justify-center py-2">
                  {/* LEFT HALF */}
                  <BracketSubtree
                    node={sim.leftRoot}
                    side="left"
                    compact={isCompactBracket}
                    onSelectParticipant={setSelectedParticipant}
                  />

                  {/* Golden Horizontal Bridge Left -> Center */}
                  <div className="w-5 sm:w-8 h-[2px] bg-[#D4AF37]/85 shrink-0" />

                  {/* CENTER GRAND FINAL */}
                  <div className="flex flex-col items-center justify-center gap-2.5 shrink-0 px-1">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#F5D061] to-[#B8860B] text-[#111318] flex items-center justify-center shadow-[0_0_24px_rgba(212,175,55,0.45)]">
                      <Trophy className="w-6 h-6" />
                    </div>
                    <div className="rounded-2xl border-2 border-[#D4AF37] bg-[#101520] px-4 py-3 text-center shadow-[0_0_24px_rgba(212,175,55,0.22)] min-w-[144px]">
                      <div className="text-[10px] font-black uppercase tracking-widest text-[#F5D061]">
                        Grande Final
                      </div>
                      <div className="text-xs font-mono font-bold text-[var(--text-primary)] mt-1">
                        {formatMatchShortDateTimeLocal(sim.finalMatch.scheduledAtMs)}
                      </div>
                      <div className="text-[9px] text-[var(--text-secondary)] mt-1">
                        Campeão Mundial
                      </div>
                    </div>
                    {sim.thirdPlaceMatch && (
                      <div className="rounded-xl border border-[#D4AF37]/35 bg-[#111621]/90 px-3 py-1.5 text-center">
                        <div className="text-[9px] font-bold text-[var(--emerald-accent)]">
                          3º Lugar • {formatMatchShortDateTimeLocal(sim.thirdPlaceMatch.scheduledAtMs)}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Golden Horizontal Bridge Center -> Right */}
                  <div className="w-5 sm:w-8 h-[2px] bg-[#D4AF37]/85 shrink-0" />

                  {/* RIGHT HALF */}
                  <BracketSubtree
                    node={sim.rightRoot}
                    side="right"
                    compact={isCompactBracket}
                    onSelectParticipant={setSelectedParticipant}
                  />
                </div>
              )}

              <p className="text-center text-[10px] text-[var(--text-secondary)] mt-4">
                Clique em qualquer participante para ver seus dados. As iniciais sob cada bandeira
                representam o primeiro e último nome. Nenhum dado é gravado no banco.
              </p>
            </div>
          )}

          {/* VIEW 2: DRAWN GROUPS DISTRIBUTION */}
          {viewTab === 'GROUPS' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {sim.groups.map((g) => (
                <div
                  key={g.name}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[#101520] p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between border-b border-[var(--border-subtle)]/70 pb-2">
                    <span className="font-display text-sm font-bold text-[#F5D061]">{g.name}</span>
                    <span className="text-[10px] text-[var(--text-secondary)]">
                      {g.members.length} atletas • {g.rounds.length} rod.
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {g.members.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedParticipant(m)}
                        className={`w-full text-left flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-xs hover:border-[#D4AF37]/60 transition cursor-pointer ${
                          m.advances
                            ? 'bg-[var(--emerald-soft)]/60 border border-[var(--emerald-accent)]/30'
                            : 'bg-[#161D2B]/70 border border-transparent'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[10px] font-bold text-[var(--text-secondary)] w-4">
                            {m.seedInGroup}º
                          </span>
                          <CountryFlag code={m.countryCode} size="sm" />
                          <span className="text-[10px] font-extrabold text-[#F5D061] shrink-0">
                            {m.initials}
                          </span>
                          <span className="font-semibold truncate">{m.name}</span>
                        </div>
                        {m.advances && (
                          <span className="text-[9px] font-bold text-[var(--emerald-accent)] shrink-0">
                            Avança
                          </span>
                        )}
                      </button>
                    ))}
                  </div>

                  {g.rounds.length > 0 && (
                    <div className="pt-1 border-t border-[var(--border-subtle)]/50 text-[10px] text-[var(--text-secondary)] flex flex-wrap gap-x-2 gap-y-0.5">
                      {g.rounds.map((r) => (
                        <span key={r.roundNumber}>
                          R{r.roundNumber}: {formatShortDate(r.scheduledAtMs)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* VIEW 3: FULL CHRONOLOGICAL CALENDAR TO FINAL */}
          {viewTab === 'CALENDAR' && (
            <div className="space-y-3">
              {sim.calendarRounds.map((round) => (
                <div
                  key={round.roundNumber}
                  className={`rounded-2xl border p-4 space-y-3 ${
                    round.isKnockout
                      ? 'border-[#D4AF37]/45 bg-[#121622]'
                      : 'border-[var(--border-subtle)] bg-[#0F141E]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold ${
                          round.isKnockout
                            ? 'bg-[#D4AF37] text-[#111318]'
                            : 'bg-[var(--surface-variant)] text-[#F5D061]'
                        }`}
                      >
                        Rodada {round.roundNumber}
                      </span>
                      <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                        {round.phaseLabel}
                      </h3>
                    </div>
                    <div className="text-[11px] font-mono text-[var(--text-secondary)]">
                      {formatMatchDateTimeLocal(round.scheduledAtMs)} →{' '}
                      {formatMatchDateTimeLocal(round.dueAtMs)} •{' '}
                      <strong className="text-[var(--text-primary)]">
                        {round.matches.length}{' '}
                        {round.matches.length === 1 ? 'jogo' : 'jogos'}
                      </strong>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                    {round.matches.map((m) => {
                      const calEvent = {
                        id: `${title}_${m.id}`,
                        title: `Xadrez Mundial: ${m.white.name} vs ${m.black.name}`,
                        description: `${title} • ${round.phaseLabel}${m.groupName ? ` (${m.groupName})` : ''}`,
                        startAtMs: m.scheduledAtMs,
                      };
                      return (
                        <div
                          key={m.id}
                          className="rounded-xl border border-[var(--border-subtle)]/70 bg-[#0A0E14] px-3 py-2 space-y-1.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                m.white.participant && setSelectedParticipant(m.white.participant)
                              }
                              className="flex items-center gap-1.5 min-w-0 flex-1 text-left hover:text-[#F5D061] cursor-pointer"
                            >
                              {m.white.countryCode && (
                                <CountryFlag code={m.white.countryCode} size="xs" />
                              )}
                              <span className="text-[10px] font-extrabold text-[#F5D061]">
                                {m.white.initials}
                              </span>
                              <span className="font-semibold truncate">{m.white.name}</span>
                            </button>
                            <span className="text-[10px] font-black text-[#D4AF37] px-1 shrink-0">
                              ×
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                m.black.participant && setSelectedParticipant(m.black.participant)
                              }
                              className="flex items-center justify-end gap-1.5 min-w-0 flex-1 text-right hover:text-[#F5D061] cursor-pointer"
                            >
                              <span className="font-semibold truncate text-right">
                                {m.black.name}
                              </span>
                              <span className="text-[10px] font-extrabold text-[#F5D061]">
                                {m.black.initials}
                              </span>
                              {m.black.countryCode && (
                                <CountryFlag code={m.black.countryCode} size="xs" />
                              )}
                            </button>
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--border-subtle)]/40 text-[10px] text-[var(--text-secondary)]">
                            <span>{formatMatchShortDateTimeLocal(m.scheduledAtMs)}</span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => downloadMatchCalendarIcs(calEvent)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#D4AF37]/15 text-[#F5D061] font-bold hover:bg-[#D4AF37]/25 cursor-pointer"
                                title="Baixar arquivo .ics com alarme de 30 min e 10 min"
                              >
                                <BellPlus className="w-3 h-3" />
                                <span>Agenda + Alarme</span>
                              </button>
                              <a
                                href={buildGoogleCalendarUrl(calEvent)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                                title="Abrir no Google Agenda"
                              >
                                <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Participant Details Modal on Click */}
        {selectedParticipant && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
            <div className="w-full max-w-sm rounded-2xl border border-[#D4AF37]/50 bg-[#101520] p-5 shadow-2xl space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex flex-col items-center justify-center w-14 h-14 rounded-2xl border border-[#D4AF37]/40 bg-[#0A0E14] gap-1 shrink-0">
                    <CountryFlag code={selectedParticipant.countryCode} size="md" />
                    <span className="text-[11px] font-extrabold text-[#F5D061] leading-none">
                      {selectedParticipant.initials}
                    </span>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#F5D061]">
                      {selectedParticipant.groupName} • {selectedParticipant.seedInGroup}º
                    </div>
                    <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                      {selectedParticipant.name}
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {selectedParticipant.countryName}
                      {selectedParticipant.locality &&
                      selectedParticipant.locality !== selectedParticipant.countryName
                        ? ` • ${selectedParticipant.locality}`
                        : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedParticipant(null)}
                  className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-[#161D2B] p-2.5">
                  <div className="text-[10px] text-[var(--text-secondary)]">ELO</div>
                  <div className="font-mono-clock text-sm font-bold text-[#F5D061] mt-0.5">
                    {selectedParticipant.elo}
                  </div>
                </div>
                <div className="rounded-xl bg-[#161D2B] p-2.5">
                  <div className="text-[10px] text-[var(--text-secondary)]">Pontos</div>
                  <div className="font-mono-clock text-sm font-bold text-[var(--emerald-accent)] mt-0.5">
                    {selectedParticipant.points}
                  </div>
                </div>
                <div className="rounded-xl bg-[#161D2B] p-2.5">
                  <div className="text-[10px] text-[var(--text-secondary)]">V / E / D</div>
                  <div className="font-mono-clock text-sm font-bold text-[var(--text-primary)] mt-0.5">
                    {selectedParticipant.wins}/{selectedParticipant.draws}/{selectedParticipant.losses}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs pt-1 border-t border-[var(--border-subtle)]/60">
                <span className="text-[var(--text-secondary)]">Status no Grupo:</span>
                <span
                  className={`font-bold ${
                    selectedParticipant.advances
                      ? 'text-[var(--emerald-accent)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {selectedParticipant.advances
                    ? 'Classificado ao Mata-Mata (Top 50%)'
                    : 'Fase de Grupos'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setSelectedParticipant(null)}
                className="w-full py-2 rounded-xl bg-[#D4AF37] text-[#111318] text-xs font-bold cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
