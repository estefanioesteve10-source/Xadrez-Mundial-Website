import { useMemo, useState } from 'react';
import {
  Award,
  Bell,
  Coins,
  Cpu,
  Crown,
  Edit3,
  Info,
  LogOut,
  Play,
  Plus,
  Shield,
  Swords,
  Trophy,
  XCircle,
} from 'lucide-react';
import { TIME_CONTROLS, TimeControl } from '../chess/models';
import { ConfirmModal } from '../components/ConfirmModal';
import { CountryFlag } from '../components/CountryFlag';
import { LanguageSelector } from '../components/LanguageSelector';
import { findCountryByCode } from '../data/countries';
import { useI18n } from '../i18n';
import { UserEntitlements } from '../data/entitlements';
import {
  ClubSubscription,
  Competition,
  LeagueNotification,
  MatchWager,
  OnlineMatch,
  PartnerAd,
  PlayerProfile,
  ThemePreference,
  WalletAccount,
} from '../data/models';
import { formatPlayerTitles, sortMonthlyRanking } from '../data/monthlyRankingEngine';
import { PartnerAdCarousel } from '../components/PartnerAdCarousel';
import { ThemeToggle } from '../components/ThemeToggle';

export function ArenaHomeScreen({
  player,
  allPlayers,
  wallet,
  matches,
  wagers = [],
  competitions,
  notifications,
  partnerAds,
  subscription,
  entitlements,
  theme,
  onChangeTheme,
  onCreateOpenMatch,
  onJoinOpenMatch,
  onAcceptPrivateMatch,
  onAcceptDuel,
  onCancelMatch,
  onOpenMatch,
  onOpenWallet,
  onOpenSubscription,
  onOpenCompetitions,
  onOpenOfflineTraining,
  onRespondNotification,
  onEditProfile,
  onOpenPrivacy,
  onSignOut,
}: {
  player: PlayerProfile;
  allPlayers: PlayerProfile[];
  wallet: WalletAccount | null;
  matches: OnlineMatch[];
  wagers?: MatchWager[];
  competitions: Competition[];
  notifications: LeagueNotification[];
  partnerAds: PartnerAd[];
  subscription: ClubSubscription | null;
  entitlements?: UserEntitlements;
  theme: ThemePreference;
  onChangeTheme: (t: ThemePreference) => void;
  onCreateOpenMatch: (tc: TimeControl) => void;
  onJoinOpenMatch: (matchId: string) => void;
  onAcceptPrivateMatch: (matchId: string) => void;
  onAcceptDuel?: (wager: MatchWager) => void;
  onCancelMatch: (matchId: string) => void;
  onOpenMatch: (matchId: string) => void;
  onOpenWallet: () => void;
  onOpenSubscription?: () => void;
  onOpenCompetitions: () => void;
  onOpenOfflineTraining: () => void;
  onRespondNotification: (
    notifId: string,
    status: 'ACCEPTED_ACTIVE' | 'ACCEPTED_RESERVE' | 'DECLINED'
  ) => void;
  onEditProfile: () => void;
  onOpenPrivacy: () => void;
  onSignOut: () => void;
}) {
  const { t } = useI18n();
  const [selectedTc, setSelectedTc] = useState<TimeControl>(TIME_CONTROLS[1]); // 5+0 default
  const [pendingAcceptPrivate, setPendingAcceptPrivate] = useState<{
    matchId: string;
    oppName: string;
    timeLabel: string;
  } | null>(null);
  const [pendingJoinOpen, setPendingJoinOpen] = useState<{
    matchId: string;
    oppName: string;
    timeLabel: string;
  } | null>(null);
  const [pendingAcceptNotif, setPendingAcceptNotif] = useState<LeagueNotification | null>(null);
  const [pendingAcceptCoinDuel, setPendingAcceptCoinDuel] = useState<MatchWager | null>(null);

  const incomingCoinDuels = wagers.filter(
    (w) => w.status === 'OPEN' && w.opponentId === player.userId
  );

  const country = findCountryByCode(player.countryCode);
  const titles = formatPlayerTitles(player);

  const countryStats = useMemo(() => {
    const compatriots = sortMonthlyRanking(
      allPlayers.filter((p) => p.countryCode === player.countryCode)
    );
    const rank = compatriots.findIndex((p) => p.userId === player.userId) + 1;
    return {
      totalInCountry: compatriots.length,
      rank: rank > 0 ? rank : 1,
      isSoleRep: compatriots.length <= 1,
      isLeader: rank === 1,
    };
  }, [allPlayers, player.countryCode, player.userId]);

  const openRooms = matches.filter(
    (m) => m.visibility === 'OPEN' && m.status === 'WAITING' && m.whiteId !== player.userId
  );

  const myMatches = matches.filter(
    (m) =>
      m.participantUids.includes(player.userId) &&
      (m.status === 'WAITING' || m.status === 'ACTIVE')
  );

  const pendingNotifs = notifications.filter((n) => n.status === 'PENDING');
  const openCompsCount = competitions.filter((c) => c.status !== 'FINISHED').length;

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
      {/* Header Profile Card (No ELO rendered here per policy) */}
      <header className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-[var(--gold-soft)] border border-[var(--gold-accent)]/25 flex items-center justify-center shrink-0">
            <CountryFlag code={country.code} size="xl" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-display text-lg sm:text-xl font-bold truncate">
                {player.displayName}
              </h1>
              {titles && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--gold-soft)] text-[var(--gold-accent)] text-xs font-bold">
                  <Award className="w-3.5 h-3.5" />
                  {titles}
                </span>
              )}
              {subscription?.status === 'ACTIVE' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--emerald-soft)] text-[var(--emerald-accent)] text-[11px] font-bold">
                  <Shield className="w-3 h-3" />
                  Clube {subscription.planId}
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              {country.name} • {player.locality} •{' '}
              <strong className="text-[var(--emerald-accent)]">
                {player.worldCupPoints} {t('ptsMonth')}
              </strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenWallet}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[var(--gold-soft)] border border-[var(--gold-accent)]/35 text-xs font-bold text-[var(--gold-accent)] hover:opacity-90 transition cursor-pointer"
          >
            <Coins className="w-4 h-4" />
            <span>
              {(wallet?.arenaCoins ?? 0).toLocaleString('pt-BR')} {t('coins')}
            </span>
          </button>

          <LanguageSelector />
          <ThemeToggle theme={theme} onChange={onChangeTheme} compact />

          <button
            type="button"
            onClick={onEditProfile}
            title={t('editProfile')}
            className="p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] text-[var(--text-primary)] hover:border-[var(--gold-accent)] transition cursor-pointer"
          >
            <Edit3 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenPrivacy}
            title={t('privacyAndAbout')}
            className="p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] text-[var(--text-primary)] hover:border-[var(--gold-accent)] transition cursor-pointer"
          >
            <Info className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onSignOut}
            title={t('signOut')}
            className="p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] text-[var(--danger-accent)] hover:border-[var(--danger-accent)] transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Incoming Private Coin Duels */}
      {incomingCoinDuels.length > 0 && onAcceptDuel && (
        <section className="space-y-2.5">
          {incomingCoinDuels.map((w) => (
            <div
              key={w.id}
              className="rounded-2xl border border-[var(--emerald-accent)]/50 bg-[var(--emerald-soft)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <Coins className="w-5 h-5 text-[var(--gold-accent)] shrink-0" />
                <div>
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    Duelo com Moedas de {w.creatorName} • {w.stakeCoins} Moedas
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {w.targetLabel} • Pote: {w.stakeCoins * 2} moedas
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingAcceptCoinDuel(w)}
                className="px-4 py-2 rounded-xl bg-[var(--emerald-accent)] text-[#0F1419] text-xs font-bold shrink-0 cursor-pointer"
              >
                Aceitar Duelo ({w.stakeCoins}m)
              </button>
            </div>
          ))}
        </section>
      )}

      {/* Pending League Notifications */}
      {pendingNotifs.length > 0 && (
        <section className="space-y-3">
          {pendingNotifs.map((n) => (
            <div
              key={n.id}
              className="rounded-2xl border border-[var(--gold-accent)]/50 bg-[var(--gold-soft)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <Bell className="w-5 h-5 text-[var(--gold-accent)] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    Convocação Oficial: {n.competitionTitle}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    {n.eligibilityReason} • Rank no país: #{n.countryRank}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onRespondNotification(n.id, 'DECLINED')}
                  className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] text-xs font-semibold cursor-pointer"
                >
                  Recusar
                </button>
                <button
                  type="button"
                  onClick={() => setPendingAcceptNotif(n)}
                  className="px-4 py-2 rounded-xl bg-[var(--gold-accent)] text-[#111318] text-xs font-bold cursor-pointer"
                >
                  Aceitar Vaga
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Partner Ad Carousel */}
      <PartnerAdCarousel
        ads={partnerAds}
        subscription={subscription}
        entitlements={entitlements}
        onOpenSubscription={onOpenSubscription}
      />

      {/* National Status & Quick Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[var(--gold-accent)]/30 bg-[var(--surface-charcoal)] p-4 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--gold-accent)]">
              {t('nationalStatus')}
            </span>
            <Crown className="w-4 h-4 text-[var(--gold-accent)]" />
          </div>
          <div>
            <div className="text-base font-bold text-[var(--text-primary)]">
              {countryStats.isSoleRep
                ? t('soleRep')
                : countryStats.isLeader || player.nationalChampion
                ? `${t('leaderChampion')} — ${country.name}`
                : `#${countryStats.rank} — ${country.name}`}
            </div>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              {countryStats.totalInCountry} {t('activePlayersInCountry')}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenCompetitions}
          className="text-left rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] hover:border-[var(--gold-accent)]/50 p-4 flex flex-col justify-between space-y-3 transition cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--emerald-accent)]">
              {t('cupAndLeagues')}
            </span>
            <Trophy className="w-4 h-4 text-[var(--gold-accent)]" />
          </div>
          <div>
            <div className="text-base font-bold text-[var(--text-primary)]">
              {openCompsCount} {t('activeCompetitions')}
            </div>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              {t('leaguesCardDesc')}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenOfflineTraining}
          className="text-left rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] hover:border-[var(--emerald-accent)]/50 relative flex flex-col justify-end min-h-[120px] p-4 transition cursor-pointer group"
        >
          <img
            src={`${import.meta.env.BASE_URL}images/img_training_banner.jpg`}
            alt={t('aiTrainingCardTitle')}
            className="absolute inset-0 w-full h-full object-cover opacity-35 group-hover:opacity-45 transition"
          />
          <div className="relative z-10">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--emerald-accent)]">
              <Cpu className="w-4 h-4" />
              <span>{t('aiTrainingCardTitle')}</span>
            </div>
            <div className="text-base font-bold text-[var(--text-primary)] mt-1">
              {t('aiTrainingCardDesc')}
            </div>
          </div>
        </button>
      </div>

      {/* Matchmaking & Active Matches */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Create Match & My Active Games */}
        <div className="lg:col-span-5 space-y-5">
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Swords className="w-5 h-5 text-[var(--gold-accent)]" />
              <h2 className="font-display text-base font-bold">{t('newOnlineMatch')}</h2>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {TIME_CONTROLS.map((tc) => {
                const active = selectedTc.id === tc.id;
                return (
                  <button
                    key={tc.id}
                    type="button"
                    onClick={() => setSelectedTc(tc)}
                    className={`px-3 py-2.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'border-[var(--gold-accent)] bg-[var(--gold-soft)] text-[var(--gold-accent)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-variant)] text-[var(--text-primary)] hover:border-[var(--gold-accent)]/40'
                    }`}
                  >
                    {tc.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => onCreateOpenMatch(selectedTc)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[var(--gold-accent)] text-[#111318] font-bold text-sm hover:opacity-90 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>
                {t('createOpenRoom')} ({selectedTc.label})
              </span>
            </button>
          </section>

          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-5 space-y-3">
            <h2 className="font-display text-base font-bold">
              {t('myMatchesAndInvites')} ({myMatches.length})
            </h2>
            {myMatches.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">
                {t('noActiveMatches')}
              </p>
            ) : (
              <div className="space-y-2.5">
                {myMatches.map((m) => {
                  const amWhite = m.whiteId === player.userId;
                  const oppName = amWhite ? m.blackName || 'Aguardando oponente...' : m.whiteName;
                  const oppCountry = amWhite ? m.blackCountry : m.whiteCountry;
                  const isInvited =
                    m.visibility === 'PRIVATE' && m.status === 'WAITING' && m.blackId === player.userId;

                  return (
                    <div
                      key={m.id}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate flex items-center gap-2">
                          {oppCountry ? <CountryFlag code={oppCountry} size="sm" /> : <span>⏳</span>}
                          <span className="truncate">{oppName}</span>
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                          {Math.round(m.baseSeconds / 60)}+{m.incrementSeconds} •{' '}
                          {m.status === 'ACTIVE' ? 'Em andamento' : isInvited ? 'Convite recebido' : 'Aguardando'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isInvited ? (
                          <button
                            type="button"
                            onClick={() =>
                              setPendingAcceptPrivate({
                                matchId: m.id,
                                oppName,
                                timeLabel: `${Math.round(m.baseSeconds / 60)}+${m.incrementSeconds}`,
                              })
                            }
                            className="px-3 py-1.5 rounded-lg bg-[var(--emerald-accent)] text-[#0F1419] text-xs font-bold cursor-pointer"
                          >
                            Aceitar
                          </button>
                        ) : m.status === 'ACTIVE' ? (
                          <button
                            type="button"
                            onClick={() => onOpenMatch(m.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--gold-accent)] text-[#111318] text-xs font-bold cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>Abrir</span>
                          </button>
                        ) : null}
                        {m.status === 'WAITING' && (
                          <button
                            type="button"
                            onClick={() => onCancelMatch(m.id)}
                            className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--danger-accent)] hover:bg-black/15 cursor-pointer"
                            title="Cancelar sala"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Open Rooms Lobby */}
        <section className="lg:col-span-7 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold">
              {t('openRoomsWorld')} ({openRooms.length})
            </h2>
            <span className="text-xs text-[var(--emerald-accent)] font-semibold">
              {t('realTime')}
            </span>
          </div>

          {openRooms.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-8 text-center space-y-2">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {t('noOpenRoomsTitle')}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                {t('noOpenRoomsDesc')}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {openRooms.map((room) => {
                return (
                  <div
                    key={room.id}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm font-bold truncate">
                        <CountryFlag code={room.whiteCountry} size="sm" />
                        <span className="truncate">{room.whiteName}</span>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                        {Math.round(room.baseSeconds / 60)}+{room.incrementSeconds} • Ranqueada
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setPendingJoinOpen({
                          matchId: room.id,
                          oppName: room.whiteName,
                          timeLabel: `${Math.round(room.baseSeconds / 60)}+${room.incrementSeconds}`,
                        })
                      }
                      className="px-3.5 py-2 rounded-xl bg-[var(--emerald-accent)] text-[#0F1419] text-xs font-bold hover:opacity-90 transition shrink-0 cursor-pointer"
                    >
                      Jogar
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <ConfirmModal
        open={Boolean(pendingAcceptPrivate)}
        title="Aceitar desafio privado?"
        message={
          pendingAcceptPrivate
            ? `Deseja aceitar o desafio privado de ${pendingAcceptPrivate.oppName} (${pendingAcceptPrivate.timeLabel}) e iniciar a partida agora?`
            : ''
        }
        confirmLabel="Aceitar e jogar"
        cancelLabel="Cancelar"
        onCancel={() => setPendingAcceptPrivate(null)}
        onConfirm={() => {
          if (!pendingAcceptPrivate) return;
          const id = pendingAcceptPrivate.matchId;
          setPendingAcceptPrivate(null);
          onAcceptPrivateMatch(id);
        }}
      />

      <ConfirmModal
        open={Boolean(pendingJoinOpen)}
        title="Aceitar desafio aberto?"
        message={
          pendingJoinOpen
            ? `Deseja entrar na partida ranqueada contra ${pendingJoinOpen.oppName} (${pendingJoinOpen.timeLabel}) agora?`
            : ''
        }
        confirmLabel="Entrar e jogar"
        cancelLabel="Cancelar"
        onCancel={() => setPendingJoinOpen(null)}
        onConfirm={() => {
          if (!pendingJoinOpen) return;
          const id = pendingJoinOpen.matchId;
          setPendingJoinOpen(null);
          onJoinOpenMatch(id);
        }}
      />

      <ConfirmModal
        open={Boolean(pendingAcceptNotif)}
        title="Confirmar inscrição na liga?"
        message={
          pendingAcceptNotif
            ? `Deseja aceitar a convocação oficial e se inscrever em "${pendingAcceptNotif.competitionTitle}"?${
                pendingAcceptNotif.entryType === 'FIXED_TICKET' && pendingAcceptNotif.entryFeeAmount > 0
                  ? ` Taxa de inscrição: ${pendingAcceptNotif.entryFeeAmount} ${pendingAcceptNotif.entryFeeCurrency}.`
                  : ''
              }`
            : ''
        }
        confirmLabel="Confirmar inscrição"
        cancelLabel="Cancelar"
        onCancel={() => setPendingAcceptNotif(null)}
        onConfirm={() => {
          if (!pendingAcceptNotif) return;
          const id = pendingAcceptNotif.id;
          setPendingAcceptNotif(null);
          onRespondNotification(id, 'ACCEPTED_ACTIVE');
        }}
      />
      <ConfirmModal
        open={Boolean(pendingAcceptCoinDuel)}
        title="Aceitar duelo com Moedas?"
        message={
          pendingAcceptCoinDuel
            ? `Deseja aceitar o duelo de ${pendingAcceptCoinDuel.creatorName} ("${pendingAcceptCoinDuel.targetLabel}") valendo ${pendingAcceptCoinDuel.stakeCoins} Moedas da Arena? As moedas serão debitadas ao iniciar.`
            : ''
        }
        confirmLabel="Aceitar e jogar"
        cancelLabel="Cancelar"
        onCancel={() => setPendingAcceptCoinDuel(null)}
        onConfirm={() => {
          if (!pendingAcceptCoinDuel || !onAcceptDuel) return;
          const w = pendingAcceptCoinDuel;
          setPendingAcceptCoinDuel(null);
          onAcceptDuel(w);
        }}
      />
    </div>
  );
}
