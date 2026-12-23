import { useMemo, useState } from 'react';
import { Check, Coins, Search, Swords, UserCheck, UserMinus, UserPlus, Users, X } from 'lucide-react';
import { TIME_CONTROLS, TimeControl } from '../chess/models';
import { ConfirmModal } from '../components/ConfirmModal';
import { CountryFlag } from '../components/CountryFlag';
import { findCountryByCode } from '../data/countries';
import { FriendshipRecord, PlayerProfile } from '../data/models';
import { useI18n } from '../i18n';

export function FriendsScreen({
  currentPlayer,
  allPlayers,
  friendships,
  onInspectPlayer,
  onSendFriendRequest,
  onRespondFriendRequest,
  onRemoveFriendship,
  onChallengeFriend,
}: {
  currentPlayer: PlayerProfile;
  allPlayers: PlayerProfile[];
  friendships: FriendshipRecord[];
  onInspectPlayer: (player: PlayerProfile) => void;
  onSendFriendRequest: (target: PlayerProfile) => void;
  onRespondFriendRequest: (friendshipId: string, status: 'ACCEPTED' | 'DECLINED') => void;
  onRemoveFriendship: (friendshipId: string) => void;
  onChallengeFriend: (friend: PlayerProfile, tc: TimeControl, stakeCoins: number) => void;
}) {
  const { t } = useI18n();
  const [searchText, setSearchText] = useState('');
  const [selectedTc, setSelectedTc] = useState<TimeControl>(TIME_CONTROLS[1]);
  const [selectedStake, setSelectedStake] = useState<number>(0);
  const [pendingRemove, setPendingRemove] = useState<{
    friendshipId: string;
    player: PlayerProfile;
  } | null>(null);
  const [pendingChallenge, setPendingChallenge] = useState<PlayerProfile | null>(null);

  const receivedPending = friendships.filter(
    (f) => f.status === 'PENDING' && f.addresseeId === currentPlayer.userId
  );

  const acceptedFriends = friendships
    .filter((f) => f.status === 'ACCEPTED')
    .map((f) => {
      const friendUid = f.requesterId === currentPlayer.userId ? f.addresseeId : f.requesterId;
      const found = allPlayers.find((p) => p.userId === friendUid);
      const fallback: PlayerProfile = {
        userId: friendUid,
        displayName: f.requesterId === currentPlayer.userId ? f.addresseeName : f.requesterName,
        countryCode:
          f.requesterId === currentPlayer.userId ? f.addresseeCountry : f.requesterCountry,
        countryName: '',
        locality: '',
        elo: 1200,
        bestElo: 1200,
        rankingMonth: '',
        monthlyFirstPlaces: 0,
        monthlySecondPlaces: 0,
        monthlyThirdPlaces: 0,
        awardedTitleMonths: [],
        worldCupPoints: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        matchesPlayed: 0,
        qualifiedGlobal: false,
        nationalChampion: false,
        visibility: 'public',
      };
      return { friendship: f, player: found ?? fallback };
    });

  const directoryResults = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return allPlayers
      .filter((p) => p.userId !== currentPlayer.userId)
      .filter((p) => {
        if (!q) return true;
        return (
          p.displayName.toLowerCase().includes(q) ||
          p.countryName.toLowerCase().includes(q) ||
          p.locality.toLowerCase().includes(q)
        );
      })
      .slice(0, 30);
  }, [allPlayers, currentPlayer.userId, searchText]);

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--gold-accent)]">
            {t('friendsTitle')}
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            {t('friendsSubtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            {TIME_CONTROLS.map((tc) => (
              <button
                key={tc.id}
                type="button"
                onClick={() => setSelectedTc(tc)}
                className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                  selectedTc.id === tc.id
                    ? 'border-[var(--gold-accent)] bg-[var(--gold-soft)] text-[var(--gold-accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-charcoal)]'
                }`}
              >
                {tc.label.replace('Blitz ', '').replace('Rápido ', '').replace('Clássico ', '')}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 flex-wrap">
            <Coins className="w-3.5 h-3.5 text-[var(--gold-accent)] ml-1" />
            {[0, 50, 100, 250, 500, 1000].map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setSelectedStake(amt)}
                className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                  selectedStake === amt
                    ? 'border-[var(--emerald-accent)] bg-[var(--emerald-soft)] text-[var(--emerald-accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-charcoal)] text-[var(--text-secondary)]'
                }`}
              >
                {amt === 0 ? 'Amist.' : `${amt}m`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Pending Friend Requests */}
      {receivedPending.length > 0 && (
        <section className="rounded-2xl border border-[var(--gold-accent)]/40 bg-[var(--gold-soft)] p-4 space-y-3">
          <h2 className="font-display text-sm font-bold text-[var(--gold-accent)]">
            {t('receivedRequests')} ({receivedPending.length})
          </h2>
          <div className="space-y-2">
            {receivedPending.map((req) => {
              const c = findCountryByCode(req.requesterCountry);
              return (
                <div
                  key={req.id}
                  className="rounded-xl bg-[var(--surface-charcoal)] border border-[var(--border-subtle)] p-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <CountryFlag code={c.code} size="md" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold break-words">{req.requesterName}</div>
                      <div className="text-[11px] text-[var(--text-secondary)]">{c.name}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onRespondFriendRequest(req.id, 'DECLINED')}
                      className="p-2 rounded-lg border border-[var(--border-subtle)] text-[var(--danger-accent)] cursor-pointer"
                      aria-label="Recusar"
                    >
                      <X className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRespondFriendRequest(req.id, 'ACCEPTED')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--emerald-accent)] text-[#0F1419] text-xs font-bold cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>Aceitar</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Accepted Friends */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-[var(--emerald-accent)]" />
          <h2 className="font-display text-base font-bold">
            {t('myFriends')} ({acceptedFriends.length})
          </h2>
        </div>

        {acceptedFriends.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">
            {t('noFriendsYet')}
          </p>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
            {acceptedFriends.map(({ friendship, player }) => {
              const c = findCountryByCode(player.countryCode);
              return (
                <div
                  key={friendship.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] p-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => onInspectPlayer(player)}
                    className="flex items-center gap-3 text-left min-w-[180px] flex-1 cursor-pointer"
                  >
                    <CountryFlag code={c.code} size="lg" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold leading-snug break-words hover:text-[var(--gold-accent)]">
                        {player.displayName}
                      </div>
                      <div className="text-xs text-[var(--text-secondary)]">
                        {c.name} • {player.worldCupPoints} pts
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                    <button
                      type="button"
                      onClick={() => setPendingChallenge(player)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--gold-accent)] text-[#111318] text-xs font-bold cursor-pointer"
                    >
                      <Swords className="w-3.5 h-3.5" />
                      <span>{t('challenge')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingRemove({ friendshipId: friendship.id, player })}
                      className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--danger-accent)] cursor-pointer"
                      title={t('removeFriend')}
                    >
                      <UserMinus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Global Directory */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-base font-bold">{t('findPlayers')}</h2>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-3" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={t('searchPlayersPlaceholder')}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] pl-9 pr-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--gold-accent)]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {directoryResults.map((p) => {
            const c = findCountryByCode(p.countryCode);
            const rel = friendships.find((f) => f.participantUids.includes(p.userId));
            return (
              <div
                key={p.userId}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] p-3 flex items-center justify-between gap-2"
              >
                <button
                  type="button"
                  onClick={() => onInspectPlayer(p)}
                  className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                >
                  <CountryFlag code={c.code} size="md" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate hover:text-[var(--gold-accent)]">
                      {p.displayName}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)] truncate">
                      {c.name} • {p.locality}
                    </div>
                  </div>
                </button>

                {rel?.status === 'ACCEPTED' ? (
                  <span className="p-1.5 text-[var(--emerald-accent)]" title="Amigo">
                    <UserCheck className="w-4 h-4" />
                  </span>
                ) : rel?.status === 'PENDING' ? (
                  <span className="text-[10px] font-semibold text-[var(--text-secondary)] px-2">
                    Pendente
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSendFriendRequest(p)}
                    className="p-2 rounded-lg border border-[var(--border-subtle)] hover:border-[var(--gold-accent)] text-[var(--gold-accent)] cursor-pointer"
                    title="Adicionar amigo"
                  >
                    <UserPlus className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <ConfirmModal
        open={Boolean(pendingRemove)}
        danger
        title="Remover amizade?"
        message={
          pendingRemove
            ? `Tem certeza que deseja remover ${pendingRemove.player.displayName} da sua lista de amigos? Será necessário enviar um novo pedido para restaurar a amizade.`
            : ''
        }
        confirmLabel="Remover amigo"
        cancelLabel="Cancelar"
        onCancel={() => setPendingRemove(null)}
        onConfirm={() => {
          if (!pendingRemove) return;
          const id = pendingRemove.friendshipId;
          setPendingRemove(null);
          onRemoveFriendship(id);
        }}
      />

      <ConfirmModal
        open={Boolean(pendingChallenge)}
        title={selectedStake > 0 ? 'Enviar duelo com Moedas?' : 'Enviar desafio privado?'}
        message={
          pendingChallenge
            ? selectedStake > 0
              ? `Deseja desafiar ${pendingChallenge.displayName} para um duelo privado valendo ${selectedStake} Moedas da Arena (${selectedTc.label})? As moedas ficam reservadas até a partida ser concluída.`
              : `Deseja desafiar ${pendingChallenge.displayName} para uma partida privada amistosa no ritmo ${selectedTc.label}?`
            : ''
        }
        confirmLabel={selectedStake > 0 ? `Desafiar (${selectedStake}m)` : 'Enviar desafio'}
        cancelLabel="Cancelar"
        onCancel={() => setPendingChallenge(null)}
        onConfirm={() => {
          if (!pendingChallenge) return;
          const target = pendingChallenge;
          setPendingChallenge(null);
          onChallengeFriend(target, selectedTc, selectedStake);
        }}
      />
    </div>
  );
}
