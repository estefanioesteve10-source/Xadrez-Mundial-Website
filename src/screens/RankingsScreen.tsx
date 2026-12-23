import { useMemo, useState } from 'react';
import { Award, Calendar, Crown, Globe2, MapPin, Trophy } from 'lucide-react';
import { CountryFlag } from '../components/CountryFlag';
import { findCountryByCode } from '../data/countries';
import { useI18n } from '../i18n';
import { MonthlyRankingArchive, PlayerProfile } from '../data/models';
import {
  currentUtcMonthKey,
  formatMonthLabel,
  formatPlayerTitles,
  sortMonthlyRanking,
} from '../data/monthlyRankingEngine';

export function RankingsScreen({
  currentPlayer,
  allPlayers,
  archives,
  onInspectPlayer,
}: {
  currentPlayer: PlayerProfile;
  allPlayers: PlayerProfile[];
  archives: MonthlyRankingArchive[];
  onInspectPlayer: (player: PlayerProfile) => void;
}) {
  const { t } = useI18n();
  const [scope, setScope] = useState<'GLOBAL' | 'COUNTRY' | 'ARCHIVE'>('GLOBAL');

  const rankedPlayers = useMemo(() => {
    const base =
      scope === 'COUNTRY'
        ? allPlayers.filter((p) => p.countryCode === currentPlayer.countryCode)
        : allPlayers;
    return sortMonthlyRanking(base);
  }, [allPlayers, scope, currentPlayer.countryCode]);

  const monthLabel = formatMonthLabel(currentUtcMonthKey());

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--gold-accent)]">
            {t('rankingTitle')}
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            {t('activeCycle')}: {monthLabel} • {t('tapToInspect')}
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-1 self-start">
          <button
            type="button"
            onClick={() => setScope('GLOBAL')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              scope === 'GLOBAL'
                ? 'bg-[var(--gold-accent)] text-[#111318]'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            <Globe2 className="w-3.5 h-3.5" />
            <span>{t('scopeGlobal')}</span>
          </button>
          <button
            type="button"
            onClick={() => setScope('COUNTRY')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              scope === 'COUNTRY'
                ? 'bg-[var(--gold-accent)] text-[#111318]'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>{t('scopeCountry')}</span>
          </button>
          <button
            type="button"
            onClick={() => setScope('ARCHIVE')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              scope === 'ARCHIVE'
                ? 'bg-[var(--gold-accent)] text-[#111318]'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>
              {t('scopeHallOfFame')} ({archives.length})
            </span>
          </button>
        </div>
      </div>

      {scope === 'ARCHIVE' ? (
        <div className="space-y-4">
          {archives.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-8 text-center text-sm text-[var(--text-secondary)]">
              {t('noArchivedMonths')}
            </div>
          ) : (
            archives.map((arch) => (
              <div
                key={arch.id}
                className="rounded-2xl border border-[var(--gold-accent)]/30 bg-[var(--surface-charcoal)] p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-[var(--gold-accent)] flex items-center gap-2">
                    <Trophy className="w-4 h-4" />
                    <span>{formatMonthLabel(arch.monthKey)}</span>
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    { pos: '1º Lugar 🥇', name: arch.firstDisplayName, cc: arch.firstCountryCode, pts: arch.firstPoints },
                    { pos: '2º Lugar 🥈', name: arch.secondDisplayName, cc: arch.secondCountryCode, pts: arch.secondPoints },
                    { pos: '3º Lugar 🥉', name: arch.thirdDisplayName, cc: arch.thirdCountryCode, pts: arch.thirdPoints },
                  ].map(
                    (slot, idx) =>
                      slot.name && (
                        <div
                          key={idx}
                          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] p-3"
                        >
                          <div className="text-[11px] font-bold text-[var(--gold-accent)]">
                            {slot.pos}
                          </div>
                          <div className="text-sm font-bold mt-1 flex items-center gap-2">
                            <CountryFlag code={slot.cc} size="sm" />
                            <span className="truncate">{slot.name}</span>
                          </div>
                          <div className="text-xs text-[var(--emerald-accent)] font-semibold mt-0.5">
                            {slot.pts} pontos
                          </div>
                        </div>
                      )
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] overflow-hidden">
          <div className="divide-y divide-[var(--border-subtle)]/60">
            {rankedPlayers.map((p, idx) => {
              const rank = idx + 1;
              const c = findCountryByCode(p.countryCode);
              const titles = formatPlayerTitles(p);
              const isMe = p.userId === currentPlayer.userId;

              return (
                <button
                  key={p.userId}
                  type="button"
                  onClick={() => onInspectPlayer(p)}
                  className={`w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left transition hover:bg-[var(--surface-variant)] cursor-pointer ${
                    isMe ? 'bg-[var(--gold-soft)]/50' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center font-mono-clock text-xs font-bold shrink-0 ${
                        rank === 1
                          ? 'bg-[var(--gold-accent)] text-[#111318]'
                          : rank === 2
                          ? 'bg-slate-300 text-[#111318]'
                          : rank === 3
                          ? 'bg-amber-700 text-white'
                          : 'bg-[var(--surface-variant)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {rank}
                    </div>
                    <CountryFlag code={c.code} size="md" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold truncate">{p.displayName}</span>
                        {rank === 1 && <Crown className="w-3.5 h-3.5 text-[var(--gold-accent)]" />}
                        {titles && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--gold-soft)] text-[var(--gold-accent)] text-[10px] font-bold">
                            <Award className="w-3 h-3" />
                            {titles}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] truncate">
                        {c.name} • {p.locality} • {p.wins}V / {p.draws}E / {p.losses}D
                      </p>
                    </div>
                  </div>

                  {/* Strictly World Cup Monthly Points — NO ELO in ranking rows */}
                  <div className="text-right shrink-0">
                    <div className="font-mono-clock text-sm font-bold text-[var(--emerald-accent)]">
                      {p.worldCupPoints}
                    </div>
                    <div className="text-[10px] text-[var(--text-secondary)] uppercase">pts</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
