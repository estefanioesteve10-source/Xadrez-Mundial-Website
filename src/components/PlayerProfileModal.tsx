import { useState } from 'react';
import { Award, Coins, Crown, MapPin, Swords, UserPlus, X } from 'lucide-react';
import { ConfirmModal } from './ConfirmModal';
import { CountryFlag } from './CountryFlag';
import { findCountryByCode } from '../data/countries';
import { FriendshipRecord, PlayerProfile } from '../data/models';
import { formatPlayerTitles } from '../data/monthlyRankingEngine';
import { useI18n } from '../i18n';

export function PlayerProfileModal({
  player,
  currentUserId,
  friendships,
  onClose,
  onAddFriend,
  onChallengePrivate,
}: {
  player: PlayerProfile | null;
  currentUserId: string;
  friendships: FriendshipRecord[];
  onClose: () => void;
  onAddFriend: (target: PlayerProfile) => void;
  onChallengePrivate: (target: PlayerProfile, stakeCoins: number) => void;
}) {
  const { t } = useI18n();
  const [confirmChallenge, setConfirmChallenge] = useState(false);
  const [stakeCoins, setStakeCoins] = useState(0);

  if (!player) return null;

  const country = findCountryByCode(player.countryCode);
  const titles = formatPlayerTitles(player);
  const isMe = player.userId === currentUserId;

  const relation = friendships.find((f) => f.participantUids.includes(player.userId));
  const isFriend = relation?.status === 'ACCEPTED';
  const isPending = relation?.status === 'PENDING';

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[var(--gold-soft)] border border-[var(--gold-accent)]/25 flex items-center justify-center shrink-0">
              <CountryFlag code={country.code} size="xl" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-[var(--text-primary)] flex items-center gap-2">
                <span>{player.displayName}</span>
                {player.nationalChampion && (
                  <Crown className="w-4 h-4 text-[var(--gold-accent)]" />
                )}
              </h3>
              <p className="text-xs text-[var(--text-secondary)] flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" />
                <span>
                  {country.name} • {player.locality}
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            aria-label="Fechar perfil"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {titles && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--gold-soft)] border border-[var(--gold-accent)]/30 text-xs font-semibold text-[var(--gold-accent)]">
            <Award className="w-4 h-4 shrink-0" />
            <span>Títulos no Pódio Mensal: {titles}</span>
          </div>
        )}

        {/* ELO & Best ELO shown ONLY inside Player Profile Inspection Modal */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-xl bg-[var(--surface-variant)] p-3 text-center">
            <div className="text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
              {t('currentElo')}
            </div>
            <div className="font-mono-clock text-lg font-bold text-[var(--gold-accent)] mt-0.5">
              {player.elo}
            </div>
          </div>
          <div className="rounded-xl bg-[var(--surface-variant)] p-3 text-center">
            <div className="text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
              {t('bestElo')}
            </div>
            <div className="font-mono-clock text-lg font-bold text-[var(--text-primary)] mt-0.5">
              {player.bestElo || player.elo}
            </div>
          </div>
          <div className="rounded-xl bg-[var(--surface-variant)] p-3 text-center">
            <div className="text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
              {t('monthlyPtsShort')}
            </div>
            <div className="font-mono-clock text-lg font-bold text-[var(--emerald-accent)] mt-0.5">
              {player.worldCupPoints}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2 text-center rounded-xl border border-[var(--border-subtle)] p-3">
          <div>
            <div className="text-xs font-bold text-[var(--text-primary)]">{player.matchesPlayed}</div>
            <div className="text-[11px] text-[var(--text-secondary)]">{t('games')}</div>
          </div>
          <div>
            <div className="text-xs font-bold text-[var(--emerald-accent)]">{player.wins}</div>
            <div className="text-[11px] text-[var(--text-secondary)]">{t('wins')}</div>
          </div>
          <div>
            <div className="text-xs font-bold text-[var(--text-primary)]">{player.draws}</div>
            <div className="text-[11px] text-[var(--text-secondary)]">{t('draws')}</div>
          </div>
          <div>
            <div className="text-xs font-bold text-[var(--danger-accent)]">{player.losses}</div>
            <div className="text-[11px] text-[var(--text-secondary)]">{t('losses')}</div>
          </div>
        </div>

        {!isMe && (
          <div className="space-y-3 pt-1">
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                <Coins className="w-3.5 h-3.5 text-[var(--gold-accent)]" />
                <span>Valor do Duelo (Moedas da Arena):</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {[0, 50, 100, 250, 500].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setStakeCoins(amt)}
                    className={`py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      stakeCoins === amt
                        ? 'border-[var(--gold-accent)] bg-[var(--gold-soft)] text-[var(--gold-accent)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-variant)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {amt === 0 ? 'Amist.' : `${amt}m`}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              {!isFriend && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => onAddFriend(player)}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--gold-accent)] disabled:opacity-50 transition cursor-pointer"
                >
                  <UserPlus className="w-4 h-4 text-[var(--gold-accent)]" />
                  <span>{isPending ? t('invitePending') : t('addFriend')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setConfirmChallenge(true)}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--gold-accent)] text-[#111318] text-sm font-bold hover:opacity-90 transition cursor-pointer"
              >
                <Swords className="w-4 h-4" />
                <span>
                  {stakeCoins > 0 ? `${t('challengeX1')} (${stakeCoins}m)` : t('challengeX1')}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>

      <ConfirmModal
        open={confirmChallenge}
        title={stakeCoins > 0 ? 'Enviar duelo com Moedas?' : 'Enviar desafio privado?'}
        message={
          stakeCoins > 0
            ? `Deseja desafiar ${player.displayName} para um duelo privado X1 valendo ${stakeCoins} Moedas da Arena (Blitz 5+2)?`
            : `Deseja desafiar ${player.displayName} para uma partida privada amistosa X1 (Blitz 5+2)?`
        }
        confirmLabel={stakeCoins > 0 ? `Desafiar (${stakeCoins}m)` : 'Enviar desafio'}
        cancelLabel="Cancelar"
        onCancel={() => setConfirmChallenge(false)}
        onConfirm={() => {
          setConfirmChallenge(false);
          onChallengePrivate(player, stakeCoins);
        }}
      />
    </>
  );
}
