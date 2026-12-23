import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BellPlus,
  Calendar,
  Clock,
  Coins,
  Crown,
  ExternalLink,
  Info,
  MessageSquare,
  Play,
  Send,
  Shield,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { CountryFlag } from '../components/CountryFlag';
import { LeagueInfoPanel } from '../components/LeagueInfoContent';
import {
  computeCoinLeagueFinalPayout,
  getCoinLeagueRoundStake,
  getFixtureWaitState,
  hasCoinLeaguePayoutBeenClaimed,
  isCoinSurvivalLeague,
} from '../data/coinLeagueEngine';
import {
  calculateDynamicLeagueMetrics,
  findLinkedQualifier,
  findLinkedWorldCup,
  hasSponsorExtras,
} from '../data/dynamicLeagueCalculator';
import { isPlaceholderUserId, phaseLabelPt } from '../data/leagueScheduler';
import { UserEntitlements } from '../data/entitlements';
import {
  ClubSubscription,
  Competition,
  CompetitionEntry,
  CompetitionFixture,
  CompetitionMessage,
  PlayerProfile,
} from '../data/models';
import {
  observeCompetitionEntries,
  observeCompetitionFixtures,
  observeCompetitionMessages,
} from '../data/repository';
import { formatAmountForUser } from '../payment/localCurrency';
import {
  buildGoogleCalendarUrl,
  downloadMatchCalendarIcs,
  formatMatchDateTimeLocal,
  getNameInitials,
  getUserTimeZoneLabel,
} from '../utils/matchCalendar';

export function CompetitionDetailScreen({
  competition,
  allCompetitions = [],
  currentPlayer,
  subscription,
  entitlements,
  isAdmin,
  onBack,
  onOpenCompetition,
  onJoinFree,
  onOpenPaidCheckout,
  onStartFixtureMatch,
  onCheckInFixture,
  onResolveFixtureWO,
  onClaimCoinLeaguePayout,
  onOpenMatch,
  onSendMessage,
  onDeleteMessage,
  onInspectPlayer,
  allPlayers,
}: {
  competition: Competition;
  allCompetitions?: Competition[];
  currentPlayer: PlayerProfile;
  subscription: ClubSubscription | null;
  entitlements?: UserEntitlements;
  isAdmin: boolean;
  onBack: () => void;
  onOpenCompetition?: (compId: string) => void;
  onJoinFree: (comp: Competition) => void;
  onOpenPaidCheckout: (comp: Competition, slotType: 'ATIVO' | 'RESERVA') => void;
  onStartFixtureMatch: (comp: Competition, fixture: CompetitionFixture) => void;
  onCheckInFixture?: (comp: Competition, fixture: CompetitionFixture) => Promise<void>;
  onResolveFixtureWO?: (comp: Competition, fixture: CompetitionFixture) => Promise<void>;
  onClaimCoinLeaguePayout?: (comp: Competition) => Promise<void>;
  onOpenMatch: (matchId: string) => void;
  onSendMessage: (compId: string, text: string) => void;
  onDeleteMessage: (compId: string, msgId: string) => void;
  onInspectPlayer: (player: PlayerProfile) => void;
  allPlayers: PlayerProfile[];
}) {
  const [tab, setTab] = useState<'STANDINGS' | 'FIXTURES' | 'INFO' | 'DYNAMIC' | 'CHAT'>('STANDINGS');
  const [entries, setEntries] = useState<CompetitionEntry[]>([]);
  const [fixtures, setFixtures] = useState<CompetitionFixture[]>([]);
  const [messages, setMessages] = useState<CompetitionMessage[]>([]);
  const [chatText, setChatText] = useState('');
  const [pendingJoin, setPendingJoin] = useState<'FREE' | 'PAID' | null>(null);
  const [countryFilter, setCountryFilter] = useState<string>('ALL');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const isCoinLeague = isCoinSurvivalLeague(competition);

  useEffect(() => {
    if (!isCoinLeague || tab !== 'FIXTURES') return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isCoinLeague, tab]);

  useEffect(() => {
    const u1 = observeCompetitionEntries(competition.id, setEntries);
    const u2 = observeCompetitionFixtures(competition.id, setFixtures);
    const u3 = observeCompetitionMessages(competition.id, setMessages);
    return () => {
      u1();
      u2();
      u3();
    };
  }, [competition.id]);

  const fmtLocal = (amount: number, currency: string) =>
    formatAmountForUser(amount, currency, currentPlayer.countryCode);
  const userTzLabel = useMemo(() => getUserTimeZoneLabel(), []);

  function inspectFixturePlayer(uid: string, name: string, countryCode: string) {
    if (isPlaceholderUserId(uid)) return;
    const found = allPlayers.find((p) => p.userId === uid);
    if (found) {
      onInspectPlayer(found);
      return;
    }
    const entry = entries.find((e) => e.userId === uid);
    onInspectPlayer({
      userId: uid,
      displayName: entry?.displayName || name,
      countryCode: entry?.countryCode || countryCode || 'AO',
      countryName: entry?.countryName || countryCode || 'Global',
      locality: entry?.locality || 'Arena Oficial',
      elo: entry?.elo ?? 1200,
      bestElo: entry?.elo ?? 1200,
      rankingMonth: '',
      monthlyFirstPlaces: 0,
      monthlySecondPlaces: 0,
      monthlyThirdPlaces: 0,
      awardedTitleMonths: [],
      worldCupPoints: entry?.points ?? 0,
      wins: entry?.wins ?? 0,
      draws: entry?.draws ?? 0,
      losses: entry?.losses ?? 0,
      matchesPlayed: entry?.played ?? 0,
      qualifiedGlobal: Boolean(entry?.qualified),
      nationalChampion: false,
      visibility: 'public',
    });
  }

  const myEntry = entries.find((e) => e.userId === currentPlayer.userId);
  const sortedEntries = useMemo(() => {
    return [...entries].sort((a, b) => {
      if (isCoinLeague) {
        if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
        if (b.leagueBalance !== a.leagueBalance) return b.leagueBalance - a.leagueBalance;
      }
      if (b.points !== a.points) return b.points - a.points;
      if (b.wins !== a.wins) return b.wins - a.wins;
      return b.elo - a.elo;
    });
  }, [entries, isCoinLeague]);

  const linkedQual = useMemo(
    () => findLinkedQualifier(competition, allCompetitions),
    [competition, allCompetitions]
  );
  const linkedWc = useMemo(
    () => findLinkedWorldCup(competition, allCompetitions),
    [competition, allCompetitions]
  );

  const paidCount = entries.filter(
    (e) => e.entryPaymentStatus === 'PAID' || e.entryPaymentStatus === 'CREDIT_APPLIED'
  ).length;
  const dynMetrics = useMemo(
    () =>
      calculateDynamicLeagueMetrics(
        competition,
        linkedQual ? linkedQual.activeParticipantCount : Math.max(paidCount, entries.length),
        Date.now(),
        linkedQual
      ),
    [competition, linkedQual, paidCount, entries.length]
  );
  const showPrizeTab =
    competition.compType === 'WORLD_CUP' ||
    competition.compType === 'DYNAMIC_30D' ||
    (competition.entryType === 'FIXED_TICKET' && competition.entryFeeAmount > 0) ||
    hasSponsorExtras(competition);

  const isCountryQualifier =
    Boolean(linkedWc) ||
    (competition.compType === 'LOCAL_QUALIFIER' &&
      competition.scope === 'GLOBAL' &&
      competition.worldAutoFillFromCountries);

  const isPaid =
    isCoinLeague || (competition.entryType === 'FIXED_TICKET' && competition.entryFeeAmount > 0);
  const isFull =
    !isCountryQualifier &&
    competition.expectedParticipants > 0 &&
    competition.activeParticipantCount >= competition.expectedParticipants;

  const groupedByCountry = useMemo(() => {
    const map = new Map<string, { code: string; name: string; entries: CompetitionEntry[] }>();
    for (const e of sortedEntries) {
      const code = (e.countryCode || 'XX').toUpperCase();
      const existing = map.get(code) ?? {
        code,
        name: e.countryName || code,
        entries: [],
      };
      existing.entries.push(e);
      map.set(code, existing);
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [sortedEntries]);

  const topNQualify = Math.max(1, competition.topCountryRankLimit || 1);

  const planTierMap = { NONE: 0, BRONZE: 1, PRATA: 2, OURO: 3 };
  const myPlanTier =
    subscription?.status === 'ACTIVE' ? planTierMap[subscription.planId] ?? 0 : 0;
  const reqPlanTier = planTierMap[competition.requiredSubscriptionPlan] ?? 0;
  const meetsSubscription = Boolean(entitlements?.isPremium) || myPlanTier >= reqPlanTier;

  function handleSendChat(e: React.FormEvent) {
    e.preventDefault();
    if (!chatText.trim()) return;
    onSendMessage(competition.id, chatText);
    setChatText('');
  }

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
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
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[var(--gold-accent)]">
              {competition.title}
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              {phaseLabelPt(competition.phase)} • {competition.timeControlLabel} •{' '}
              {isCountryQualifier
                ? `${competition.activeParticipantCount} inscritos • Aberta a todos`
                : `${competition.activeParticipantCount}/${competition.expectedParticipants} inscritos`}
            </p>
          </div>
        </div>

        {!myEntry && competition.status !== 'FINISHED' && (
          <div>
            {linkedQual && competition.eligibilityMode === 'TOP_COUNTRY' ? (
              <button
                type="button"
                onClick={() => onOpenCompetition?.(linkedQual.id)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--gold-accent)] text-[#111318] text-xs font-bold hover:opacity-90 cursor-pointer"
              >
                <Trophy className="w-4 h-4" />
                <span>Inscrever-se pela Qualificação</span>
              </button>
            ) : !meetsSubscription ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--danger-accent)]/15 border border-[var(--danger-accent)]/40 text-xs font-bold text-[var(--danger-accent)]">
                <Shield className="w-4 h-4" />
                <span>Requer Clube {competition.requiredSubscriptionPlan}</span>
              </span>
            ) : isPaid ? (
              <button
                type="button"
                onClick={() => setPendingJoin('PAID')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--gold-accent)] text-[#111318] text-xs font-bold hover:opacity-90 cursor-pointer"
              >
                <Coins className="w-4 h-4" />
                <span>
                  {isFull ? 'Entrar na Reserva' : 'Inscrever-se'} (
                  {isCoinLeague
                    ? `${competition.startingBalance.toLocaleString('pt-PT')} Moedas`
                    : fmtLocal(competition.entryFeeAmount, competition.entryFeeCurrency)}
                  )
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setPendingJoin('FREE')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--emerald-accent)] text-[#0F1419] text-xs font-bold hover:opacity-90 cursor-pointer"
              >
                <Trophy className="w-4 h-4" />
                <span>{isFull ? 'Entrar na Lista de Reserva' : 'Inscrever-se Grátis'}</span>
              </button>
            )}
          </div>
        )}

        {myEntry && (
          <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--emerald-soft)] border border-[var(--emerald-accent)]/40 text-xs font-bold text-[var(--emerald-accent)]">
            <Users className="w-4 h-4" />
            <span>Inscrito ({myEntry.participantStatus})</span>
          </span>
        )}
      </div>

      {/* Coin Survival League Live Status Banner */}
      {isCoinLeague && (
        <div className="rounded-2xl border border-[var(--gold-accent)]/40 bg-[var(--gold-soft)]/45 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-[var(--gold-accent)] inline-flex items-center gap-1.5">
              <Coins className="w-4 h-4" />
              <span>
                Liga de Moedas • Sobrevivência 30D • Início:{' '}
                {competition.startingBalance.toLocaleString('pt-PT')} moedas
              </span>
            </div>
            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
              Sobreviventes:{' '}
              <strong className="text-[var(--emerald-accent)]">
                {entries.filter((e) => !e.eliminated).length}
              </strong>
              /{entries.length} • Taxa final: <strong>{competition.retentionFeePercent}%</strong>
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            <strong>Apostas por rodada:</strong> R1 ={' '}
            <strong>{getCoinLeagueRoundStake(competition, 1)}m (25%)</strong> • R2 ={' '}
            <strong>{getCoinLeagueRoundStake(competition, 2)}m (75%)</strong> • R3 ={' '}
            <strong>{getCoinLeagueRoundStake(competition, 3)}m</strong> • R4 ={' '}
            <strong>{getCoinLeagueRoundStake(competition, 4)}m</strong>... Espera de{' '}
            <strong>10 min</strong> por partida (presente vence W.O.; ausência dupla = ambos perdem
            as moedas).
          </p>
          {competition.status === 'FINISHED' &&
            myEntry &&
            !myEntry.eliminated &&
            myEntry.leagueBalance > 0 &&
            !hasCoinLeaguePayoutBeenClaimed(myEntry) &&
            onClaimCoinLeaguePayout && (
              <div className="pt-1 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--emerald-soft)] border border-[var(--emerald-accent)]/40 px-3.5 py-2.5">
                <span className="text-xs font-bold text-[var(--emerald-accent)]">
                  Você terminou com {myEntry.leagueBalance.toLocaleString('pt-PT')} moedas! Líquido
                  para sua carteira:{' '}
                  {computeCoinLeagueFinalPayout(
                    myEntry.leagueBalance,
                    competition.retentionFeePercent
                  ).netWalletCoins.toLocaleString('pt-PT')}{' '}
                  moedas.
                </span>
                <button
                  type="button"
                  onClick={() => onClaimCoinLeaguePayout(competition)}
                  className="px-3.5 py-1.5 rounded-xl bg-[var(--emerald-accent)] text-[#0F1419] text-xs font-bold cursor-pointer"
                >
                  Creditar na Carteira
                </button>
              </div>
            )}
        </div>
      )}

      {/* Linked Qualifier / World Cup Banner */}
      {linkedQual && (
        <div className="rounded-2xl border border-[var(--gold-accent)]/40 bg-[var(--gold-soft)]/50 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-bold text-[var(--gold-accent)]">
              Classificação Obrigatória • Top {competition.topCountryRankLimit || 1} por país
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Os <strong>{competition.topCountryRankLimit || 1} primeiros de cada país</strong> na
              qualificação avançam para este Mundial. O valor dos 3 primeiros lugares é calculado
              pelo número real de inscritos ({dynMetrics.paidRegistrations}) menos a taxa do app (
              {competition.retentionFeePercent}%).
            </p>
          </div>
          {onOpenCompetition && (
            <button
              type="button"
              onClick={() => onOpenCompetition(linkedQual.id)}
              className="px-4 py-2 rounded-xl bg-[var(--gold-accent)] text-[#111318] text-xs font-bold shrink-0 cursor-pointer"
            >
              Ir para a Qualificação
            </button>
          )}
        </div>
      )}

      {linkedWc && (
        <div className="rounded-2xl border border-[var(--emerald-accent)]/40 bg-[var(--emerald-soft)]/40 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-bold text-[var(--emerald-accent)]">
              Qualificação Oficial por País → {linkedWc.title}
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              O pagamento da inscrição é feito aqui na Qualificação. Todos podem se inscrever e
              jogar contra os outros inscritos do seu país — os{' '}
              <strong>{topNQualify} primeiros de cada país</strong> avançam para o Mundial!
            </p>
          </div>
          {onOpenCompetition && (
            <button
              type="button"
              onClick={() => onOpenCompetition(linkedWc.id)}
              className="px-4 py-2 rounded-xl border border-[var(--emerald-accent)]/50 text-[var(--emerald-accent)] text-xs font-bold shrink-0 cursor-pointer"
            >
              Ver Mundial
            </button>
          )}
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-3">
        {[
          { id: 'STANDINGS', label: `Classificação (${entries.length})`, icon: Trophy },
          { id: 'FIXTURES', label: `Jogos (${fixtures.length})`, icon: Calendar },
          { id: 'INFO', label: 'Informações', icon: Info },
          ...(showPrizeTab
            ? [{ id: 'DYNAMIC', label: 'Premiação & Pote Real', icon: Crown }]
            : []),
          { id: 'CHAT', label: `Chat (${messages.length})`, icon: MessageSquare },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                active
                  ? 'bg-[var(--gold-accent)] text-[#111318]'
                  : 'bg-[var(--surface-charcoal)] border border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {tab === 'STANDINGS' && (
        isCountryQualifier ? (
          <div className="space-y-4">
            {groupedByCountry.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setCountryFilter('ALL')}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                    countryFilter === 'ALL'
                      ? 'border-[var(--gold-accent)] bg-[var(--gold-soft)] text-[var(--gold-accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-charcoal)] text-[var(--text-secondary)]'
                  }`}
                >
                  Todos os Países ({groupedByCountry.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCountryFilter(currentPlayer.countryCode.toUpperCase())}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                    countryFilter === currentPlayer.countryCode.toUpperCase()
                      ? 'border-[var(--gold-accent)] bg-[var(--gold-soft)] text-[var(--gold-accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-charcoal)] text-[var(--text-secondary)]'
                  }`}
                >
                  <CountryFlag code={currentPlayer.countryCode} size="xs" />
                  <span>Meu País</span>
                </button>
              </div>
            )}

            {groupedByCountry.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-8 text-center text-sm text-[var(--text-secondary)]">
                Nenhum atleta inscrito ainda. Seja o primeiro do seu país!
              </div>
            ) : (
              groupedByCountry
                .filter((g) => countryFilter === 'ALL' || g.code === countryFilter)
                .map((group) => (
                  <div
                    key={group.code}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] overflow-x-auto"
                  >
                    <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 bg-[var(--surface-variant)]/50">
                      <div className="flex items-center gap-2 text-sm font-bold">
                        <CountryFlag code={group.code} size="md" />
                        <span>{group.name}</span>
                        <span className="text-xs font-normal text-[var(--text-secondary)]">
                          ({group.entries.length} inscrito{group.entries.length === 1 ? '' : 's'})
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded-md bg-[var(--emerald-soft)] text-[var(--emerald-accent)] text-[10px] font-bold">
                        Top {topNQualify} → Mundial
                      </span>
                    </div>
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)] uppercase text-[10px]">
                        <tr>
                          <th className="py-2.5 px-4">#</th>
                          <th className="py-2.5 px-4">Jogador</th>
                          <th className="py-2.5 px-4 text-center">J</th>
                          <th className="py-2.5 px-4 text-center">V/E/D</th>
                          <th className="py-2.5 px-4 text-right">Pts</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]/50">
                        {group.entries.map((e, idx) => {
                          const fullProfile = allPlayers.find((p) => p.userId === e.userId);
                          const inQualZone = idx < topNQualify;
                          return (
                            <tr
                              key={e.userId}
                              onClick={() => fullProfile && onInspectPlayer(fullProfile)}
                              className={`hover:bg-[var(--surface-variant)] cursor-pointer ${
                                inQualZone ? 'bg-[var(--emerald-soft)]/20' : ''
                              }`}
                            >
                              <td className="py-3 px-4 font-mono-clock font-bold">{idx + 1}</td>
                              <td className="py-3 px-4 font-semibold">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span>{e.displayName}</span>
                                  {e.qualified ? (
                                    <span className="px-1.5 py-0.5 rounded bg-[var(--gold-soft)] text-[var(--gold-accent)] text-[10px] font-bold">
                                      Classificado
                                    </span>
                                  ) : inQualZone ? (
                                    <span className="px-1.5 py-0.5 rounded bg-[var(--emerald-soft)] text-[var(--emerald-accent)] text-[10px] font-bold">
                                      Zona Mundial
                                    </span>
                                  ) : null}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-center">{e.played}</td>
                              <td className="py-3 px-4 text-center">
                                {e.wins}/{e.draws}/{e.losses}
                              </td>
                              <td className="py-3 px-4 text-right font-mono-clock font-bold text-[var(--emerald-accent)]">
                                {e.points}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ))
            )}
          </div>
        ) : (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] overflow-x-auto">
          {sortedEntries.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--text-secondary)]">
              Nenhum atleta inscrito ainda. Seja o primeiro!
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)] uppercase text-[10px]">
                <tr>
                  <th className="py-3 px-4">#</th>
                  <th className="py-3 px-4">Jogador</th>
                  <th className="py-3 px-4">{isCoinLeague ? 'Status' : 'Grupo'}</th>
                  <th className="py-3 px-4 text-center">J</th>
                  <th className="py-3 px-4 text-center">V/E/D</th>
                  <th className="py-3 px-4 text-right">{isCoinLeague ? 'Moedas' : 'Pts'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]/50">
                {sortedEntries.map((e, i) => {
                  const fullProfile = allPlayers.find((p) => p.userId === e.userId);
                  return (
                    <tr
                      key={e.userId}
                      onClick={() => fullProfile && onInspectPlayer(fullProfile)}
                      className={`hover:bg-[var(--surface-variant)] cursor-pointer ${
                        e.eliminated ? 'opacity-55' : ''
                      }`}
                    >
                      <td className="py-3 px-4 font-mono-clock font-bold">{i + 1}</td>
                      <td className="py-3 px-4 font-semibold">
                        <div className="flex items-center gap-2 flex-wrap">
                          <CountryFlag code={e.countryCode} size="sm" />
                          <span>{e.displayName}</span>
                          {e.eliminated && (
                            <span className="px-1.5 py-0.5 rounded bg-[var(--danger-accent)]/20 text-[var(--danger-accent)] text-[10px] font-bold">
                              Desclassificado
                            </span>
                          )}
                          {!e.eliminated && e.participantStatus === 'RESERVA' && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 text-[10px]">
                              Reserva #{e.reserveOrder}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[var(--text-secondary)]">
                        {isCoinLeague
                          ? e.eliminated
                            ? e.eliminatedReason || 'Sem moedas'
                            : 'Sobrevivente'
                          : e.groupName}
                      </td>
                      <td className="py-3 px-4 text-center">{e.played}</td>
                      <td className="py-3 px-4 text-center">
                        {e.wins}/{e.draws}/{e.losses}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-clock font-bold text-[var(--emerald-accent)]">
                        {isCoinLeague ? `${e.leagueBalance.toLocaleString('pt-PT')} m` : e.points}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        )
      )}

      {tab === 'FIXTURES' && (
        <div className="space-y-3">
          <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-sky-300">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>Horários no seu fuso horário: {userTzLabel}</span>
            </span>
            <span className="text-[11px] text-[var(--text-secondary)]">
              Clique em um jogador para ver seus dados ou salve o confronto na agenda com alarme.
            </span>
          </div>

          {fixtures.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-8 text-center text-sm text-[var(--text-secondary)]">
              {isCountryQualifier
                ? 'O calendário de jogos por país (de 2 em 2 dias) será gerado automaticamente na data de início da Qualificação.'
                : 'Os grupos aleatórios e o calendário completo até a Final serão gerados pelo administrador ao iniciar a competição.'}
            </div>
          ) : (
            fixtures.map((f) => {
              const isTbd =
                isPlaceholderUserId(f.whiteUserId) || isPlaceholderUserId(f.blackUserId);
              const amParticipant =
                !isTbd &&
                (f.whiteUserId === currentPlayer.userId || f.blackUserId === currentPlayer.userId);
              const dateLabel =
                f.scheduledAtMs > 0 ? formatMatchDateTimeLocal(f.scheduledAtMs) : '';
              const dueLabel = f.dueAtMs > 0 ? formatMatchDateTimeLocal(f.dueAtMs) : '';
              const waitState = isCoinLeague ? getFixtureWaitState(f, nowMs) : null;
              const waitMins = waitState ? Math.floor(waitState.msRemainingWait / 60000) : 0;
              const waitSecs = waitState
                ? Math.floor((waitState.msRemainingWait % 60000) / 1000)
                : 0;
              const waitCountdown = `${String(waitMins).padStart(2, '0')}:${String(waitSecs).padStart(2, '0')}`;
              const amAlreadyPresent =
                (f.resultLabel === 'PRESENT_W' && f.whiteUserId === currentPlayer.userId) ||
                (f.resultLabel === 'PRESENT_B' && f.blackUserId === currentPlayer.userId);
              const oppAlreadyPresent =
                (f.resultLabel === 'PRESENT_W' && f.blackUserId === currentPlayer.userId) ||
                (f.resultLabel === 'PRESENT_B' && f.whiteUserId === currentPlayer.userId);
              const roundStake = isCoinLeague
                ? getCoinLeagueRoundStake(competition, f.roundNumber)
                : 0;
              const calEvent = {
                id: `${competition.id}_${f.id}`,
                title: `Xadrez Mundial: ${f.whiteName} vs ${f.blackName}`,
                description: `${competition.title} • Rodada ${f.roundNumber}${
                  isCoinLeague ? ` • Em jogo: ${roundStake} moedas • Espera máx. 10 min` : ''
                }${f.resultLabel ? ` (${f.resultLabel})` : ''} • Ritmo ${competition.timeControlLabel}`,
                startAtMs: f.scheduledAtMs,
              };
              return (
                <div
                  key={f.id}
                  className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isTbd
                      ? 'border-dashed border-[var(--gold-accent)]/35 bg-[var(--surface-charcoal)]/80'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-charcoal)]'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-bold uppercase text-[var(--gold-accent)]">
                        Rodada {f.roundNumber}
                      </span>
                      {f.status !== 'COMPLETED' && f.resultLabel && (
                        <span className="px-2 py-0.5 rounded bg-[var(--surface-variant)] text-[10px] font-semibold text-[var(--text-secondary)]">
                          {f.resultLabel}
                        </span>
                      )}
                      {dateLabel && (
                        <span className="text-[11px] text-[var(--text-secondary)]">
                          {dateLabel}
                          {dueLabel ? ` • prazo até ${dueLabel}` : ''}
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-bold flex items-center gap-2.5 flex-wrap">
                      <button
                        type="button"
                        disabled={isPlaceholderUserId(f.whiteUserId)}
                        onClick={() =>
                          inspectFixturePlayer(f.whiteUserId, f.whiteName, f.whiteCountry)
                        }
                        className="inline-flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-[var(--surface-variant)] transition cursor-pointer disabled:cursor-default disabled:hover:bg-transparent"
                        title={isTbd ? f.whiteName : `Ver perfil de ${f.whiteName}`}
                      >
                        {f.whiteCountry && (
                          <span className="flex flex-col items-center leading-none gap-0.5">
                            <CountryFlag code={f.whiteCountry} size="sm" />
                            <span className="text-[9px] font-extrabold text-[var(--gold-accent)]">
                              {getNameInitials(f.whiteName)}
                            </span>
                          </span>
                        )}
                        <span className={isTbd ? 'text-[var(--text-secondary)]' : ''}>
                          {f.whiteName}
                        </span>
                      </button>
                      <span className="text-[var(--text-secondary)] text-xs">vs</span>
                      <button
                        type="button"
                        disabled={isPlaceholderUserId(f.blackUserId)}
                        onClick={() =>
                          inspectFixturePlayer(f.blackUserId, f.blackName, f.blackCountry)
                        }
                        className="inline-flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-[var(--surface-variant)] transition cursor-pointer disabled:cursor-default disabled:hover:bg-transparent"
                        title={isTbd ? f.blackName : `Ver perfil de ${f.blackName}`}
                      >
                        {f.blackCountry && (
                          <span className="flex flex-col items-center leading-none gap-0.5">
                            <CountryFlag code={f.blackCountry} size="sm" />
                            <span className="text-[9px] font-extrabold text-[var(--gold-accent)]">
                              {getNameInitials(f.blackName)}
                            </span>
                          </span>
                        )}
                        <span className={isTbd ? 'text-[var(--text-secondary)]' : ''}>
                          {f.blackName}
                        </span>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {f.status !== 'COMPLETED' && f.scheduledAtMs > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => downloadMatchCalendarIcs(calEvent)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[var(--gold-accent)]/45 bg-[var(--gold-soft)] text-[var(--gold-accent)] text-[11px] font-bold hover:opacity-90 cursor-pointer"
                          title="Salvar na agenda (.ics) com alarme de 30 min e 10 min antes"
                        >
                          <BellPlus className="w-3.5 h-3.5" />
                          <span>Agenda + Alarme</span>
                        </button>
                        <a
                          href={buildGoogleCalendarUrl(calEvent)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--gold-accent)]"
                          title="Abrir evento no Google Agenda"
                        >
                          <Calendar className="w-3.5 h-3.5 text-[var(--gold-accent)]" />
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </>
                    )}
                    {f.status === 'COMPLETED' ? (
                      <span className="px-3 py-1.5 rounded-lg bg-[var(--surface-variant)] text-xs font-bold">
                        {f.resultLabel || 'Concluído'}
                      </span>
                    ) : isTbd ? (
                      <span className="px-3 py-1.5 rounded-lg border border-[var(--gold-accent)]/35 text-[11px] font-semibold text-[var(--gold-accent)]">
                        A definir
                      </span>
                    ) : isCoinLeague && waitState ? (
                      waitState.isWaitExpired && f.resultLabel !== 'Em jogo' ? (
                        (amParticipant || isAdmin) && onResolveFixtureWO ? (
                          <button
                            type="button"
                            onClick={() => onResolveFixtureWO(competition, f)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--danger-accent)] text-white text-xs font-bold cursor-pointer"
                          >
                            <span>
                              {waitState.presentSide === 'WHITE' || waitState.presentSide === 'BLACK'
                                ? 'Confirmar Vitória W.O. (10 min)'
                                : 'Aplicar W.O. Duplo (-moedas)'}
                            </span>
                          </button>
                        ) : (
                          <span className="text-xs text-[var(--danger-accent)] font-semibold">
                            Prazo de 10 min encerrado
                          </span>
                        )
                      ) : f.matchId && f.resultLabel === 'Em jogo' ? (
                        <button
                          type="button"
                          onClick={() => onOpenMatch(f.matchId)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--gold-accent)] text-[#111318] text-xs font-bold cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>{amParticipant ? 'Entrar na Mesa' : 'Assistir'}</span>
                        </button>
                      ) : amAlreadyPresent ? (
                        <span className="px-3 py-1.5 rounded-xl bg-[var(--gold-soft)] border border-[var(--gold-accent)]/40 text-xs font-bold text-[var(--gold-accent)]">
                          Presente! Aguardando adversário ({waitCountdown})
                        </span>
                      ) : oppAlreadyPresent && onCheckInFixture ? (
                        <button
                          type="button"
                          onClick={() => onCheckInFixture(competition, f)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--emerald-accent)] text-[#0F1419] text-xs font-bold cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Adversário na sala! Entrar ({waitCountdown})</span>
                        </button>
                      ) : amParticipant && onCheckInFixture ? (
                        <button
                          type="button"
                          onClick={() => onCheckInFixture(competition, f)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--emerald-accent)] text-[#0F1419] text-xs font-bold cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Confirmar Presença ({roundStake}m)</span>
                        </button>
                      ) : (
                        <span className="text-xs text-[var(--text-secondary)]">
                          Agendado • {roundStake}m
                        </span>
                      )
                    ) : f.matchId ? (
                      <button
                        type="button"
                        onClick={() => onOpenMatch(f.matchId)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--gold-accent)] text-[#111318] text-xs font-bold cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>{amParticipant ? 'Entrar na Mesa' : 'Assistir'}</span>
                      </button>
                    ) : amParticipant ? (
                      <button
                        type="button"
                        onClick={() => onStartFixtureMatch(competition, f)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--emerald-accent)] text-[#0F1419] text-xs font-bold cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Iniciar Jogo</span>
                      </button>
                    ) : (
                      <span className="text-xs text-[var(--text-secondary)]">Agendado</span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'INFO' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-5">
          <LeagueInfoPanel
            competition={competition}
            allCompetitions={allCompetitions}
            userCountryCode={currentPlayer.countryCode}
            onOpenLinkedCompetition={(compId) => onOpenCompetition?.(compId)}
          />
        </div>
      )}

      {tab === 'DYNAMIC' && (
        <div className="rounded-2xl border border-[var(--gold-accent)]/30 bg-[var(--surface-charcoal)] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-[var(--gold-accent)]">
              Premiação Real dos {competition.winnerPlaces} Primeiros
            </h2>
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              {dynMetrics.isExpired ? 'Prazo expirado' : `${dynMetrics.daysRemaining} dias restantes`}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="rounded-xl bg-[var(--surface-variant)] p-3">
              <div className="text-[10px] text-[var(--text-secondary)] uppercase">Inscritos Reais</div>
              <div className="font-mono-clock text-sm font-bold mt-0.5">
                {dynMetrics.paidRegistrations}
              </div>
            </div>
            <div className="rounded-xl bg-[var(--surface-variant)] p-3">
              <div className="text-[10px] text-[var(--text-secondary)] uppercase">Arrecadação Bruta</div>
              <div className="font-mono-clock text-sm font-bold mt-0.5">
                {fmtLocal(dynMetrics.grossPool, competition.prizeCurrency)}
              </div>
            </div>
            <div className="rounded-xl bg-[var(--surface-variant)] p-3">
              <div className="text-[10px] text-[var(--text-secondary)] uppercase">
                Taxa App ({competition.retentionFeePercent}%)
              </div>
              <div className="font-mono-clock text-sm font-bold text-[var(--text-secondary)] mt-0.5">
                -{fmtLocal(dynMetrics.retentionAmount, competition.prizeCurrency)}
              </div>
            </div>
            <div className="rounded-xl bg-[var(--surface-variant)] p-3">
              <div className="text-[10px] text-[var(--text-secondary)] uppercase">Pote Líquido Total</div>
              <div className="font-mono-clock text-sm font-bold text-[var(--emerald-accent)] mt-0.5">
                {fmtLocal(dynMetrics.netPrizePool, competition.prizeCurrency)}
              </div>
            </div>
          </div>

          {dynMetrics.sponsorCashBonus > 0 && (
            <div className="rounded-xl border border-[var(--gold-accent)]/30 bg-[var(--gold-soft)]/40 px-3.5 py-2 text-xs text-[var(--gold-accent)] font-semibold">
              Inclui bônus de patrocinador: +
              {fmtLocal(dynMetrics.sponsorCashBonus, competition.prizeCurrency)} somado ao pote real.
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span>
                Progresso de Vagas ({dynMetrics.paidRegistrations}/
                {(linkedQual ?? competition).expectedParticipants})
              </span>
              <span className="font-bold text-[var(--gold-accent)]">{dynMetrics.quotaPercent}%</span>
            </div>
            <div className="h-2.5 rounded-full bg-[var(--surface-variant)] overflow-hidden">
              <div
                className="h-full bg-[var(--gold-accent)] transition-all"
                style={{ width: `${dynMetrics.quotaPercent}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-[var(--surface-variant)] p-3.5 space-y-1">
              <div className="text-[11px] text-[var(--text-secondary)]">1º Lugar (55%)</div>
              <div className="font-mono-clock text-lg font-bold text-[var(--gold-accent)]">
                {fmtLocal(dynMetrics.firstPlacePrize, competition.prizeCurrency)}
              </div>
              {competition.prize1st && !linkedWc && (
                <div className="text-[11px] text-[var(--gold-accent)] font-semibold">
                  + Patrocinador: {competition.prize1st}
                </div>
              )}
            </div>
            {competition.winnerPlaces >= 2 && (
              <div className="rounded-xl bg-[var(--surface-variant)] p-3.5 space-y-1">
                <div className="text-[11px] text-[var(--text-secondary)]">2º Lugar (30%)</div>
                <div className="font-mono-clock text-lg font-bold text-[var(--text-primary)]">
                  {fmtLocal(dynMetrics.secondPlacePrize, competition.prizeCurrency)}
                </div>
                {competition.prize2nd && !linkedWc && (
                  <div className="text-[11px] text-[var(--gold-accent)] font-semibold">
                    + Patrocinador: {competition.prize2nd}
                  </div>
                )}
              </div>
            )}
            {competition.winnerPlaces >= 3 && (
              <div className="rounded-xl bg-[var(--surface-variant)] p-3.5 space-y-1">
                <div className="text-[11px] text-[var(--text-secondary)]">3º Lugar (15%)</div>
                <div className="font-mono-clock text-lg font-bold text-[var(--emerald-accent)]">
                  {fmtLocal(dynMetrics.thirdPlacePrize, competition.prizeCurrency)}
                </div>
                {competition.prize3rd && !linkedWc && (
                  <div className="text-[11px] text-[var(--gold-accent)] font-semibold">
                    + Patrocinador: {competition.prize3rd}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'CHAT' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-4 flex flex-col gap-3">
          <div className="h-72 overflow-y-auto space-y-2 pr-1">
            {messages.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] text-center py-10">
                Nenhuma mensagem ainda. Cumprimente os competidores!
              </p>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl bg-[var(--surface-variant)] px-3.5 py-2.5 flex items-start justify-between gap-2"
                >
                  <div>
                    <div className="text-xs font-bold text-[var(--gold-accent)] flex items-center gap-1.5">
                      <CountryFlag code={m.countryCode} size="xs" />
                      <span>{m.senderName}</span>
                    </div>
                    <p className="text-xs text-[var(--text-primary)] mt-0.5">{m.text}</p>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => onDeleteMessage(competition.id, m.id)}
                      className="p-1 text-[var(--danger-accent)] hover:opacity-75 cursor-pointer"
                      title="Apagar mensagem"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleSendChat} className="flex items-center gap-2">
            <input
              type="text"
              value={chatText}
              maxLength={500}
              onChange={(e) => setChatText(e.target.value)}
              placeholder="Escreva no chat da competição..."
              className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--gold-accent)]"
            />
            <button
              type="submit"
              className="p-2.5 rounded-xl bg-[var(--gold-accent)] text-[#111318] cursor-pointer"
              aria-label="Enviar mensagem"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingJoin)}
        title="Confirmar inscrição na liga?"
        message={
          pendingJoin === 'PAID'
            ? isCoinLeague
              ? `Deseja entrar na Liga de Moedas "${competition.title}" usando ${competition.startingBalance.toLocaleString('pt-PT')} Moedas da Arena? Na Rodada 1 você joga 25%, na Rodada 2 joga 75%, e o valor sobe a cada fase durante 30 dias.`
              : isFull
              ? `Deseja prosseguir para a Lista de Reserva da liga "${competition.title}"? Taxa de entrada: ${fmtLocal(
                  competition.entryFeeAmount,
                  competition.entryFeeCurrency
                )} (com crédito garantido caso não haja vaga ativa).`
              : `Deseja prosseguir para a inscrição na liga "${competition.title}" (${competition.timeControlLabel})? Taxa de entrada: ${fmtLocal(
                  competition.entryFeeAmount,
                  competition.entryFeeCurrency
                )}.`
            : isFull
            ? `A liga "${competition.title}" atingiu o limite de vagas ativas. Deseja entrar na Lista de Reserva gratuita (${competition.timeControlLabel})?`
            : `Deseja confirmar sua inscrição gratuita na liga "${competition.title}" (${phaseLabelPt(
                competition.phase
              )} • ${competition.timeControlLabel})?`
        }
        confirmLabel={pendingJoin === 'PAID' ? 'Continuar inscrição' : 'Confirmar inscrição'}
        cancelLabel="Cancelar"
        onCancel={() => setPendingJoin(null)}
        onConfirm={() => {
          const mode = pendingJoin;
          setPendingJoin(null);
          if (mode === 'PAID') {
            onOpenPaidCheckout(competition, isFull ? 'RESERVA' : 'ATIVO');
          } else if (mode === 'FREE') {
            onJoinFree(competition);
          }
        }}
      />
    </div>
  );
}
