import { useMemo, useState } from 'react';
import { Calendar, Coins, Crown, Globe2, Info, MapPin, Shield, Trophy, Users } from 'lucide-react';
import { CountryFlag } from '../components/CountryFlag';
import { LeagueInfoModal } from '../components/LeagueInfoContent';
import { isCoinSurvivalLeague } from '../data/coinLeagueEngine';
import {
  calculateDynamicLeagueMetrics,
  findLinkedQualifier,
  findLinkedWorldCup,
  isScheduledFuture,
} from '../data/dynamicLeagueCalculator';
import { phaseLabelPt } from '../data/leagueScheduler';
import { Competition, PlayerProfile } from '../data/models';
import { useI18n } from '../i18n';
import { formatAmountForUser } from '../payment/localCurrency';

export function CompetitionsScreen({
  competitions,
  currentPlayer,
  onSelectCompetition,
}: {
  competitions: Competition[];
  currentPlayer: PlayerProfile;
  onSelectCompetition: (comp: Competition) => void;
}) {
  const { t } = useI18n();
  const [filter, setFilter] = useState<'ALL' | 'GLOBAL' | 'LOCAL' | 'DYNAMIC_30D'>('ALL');
  const [infoTarget, setInfoTarget] = useState<Competition | null>(null);

  const filtered = useMemo(() => {
    return competitions.filter((c) => {
      if (filter === 'GLOBAL') return c.scope === 'GLOBAL';
      if (filter === 'LOCAL') return c.scope === 'LOCAL';
      if (filter === 'DYNAMIC_30D') return c.compType === 'DYNAMIC_30D';
      return true;
    });
  }, [competitions, filter]);

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--gold-accent)]">
            {t('competitionsTitle')}
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            {t('competitionsSubtitle')}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'ALL', label: t('filterAll'), flagCode: '' },
            { id: 'GLOBAL', label: t('filterGlobal'), flagCode: '' },
            { id: 'LOCAL', label: t('filterLocal'), flagCode: currentPlayer.countryCode },
            { id: 'DYNAMIC_30D', label: t('filterDynamic'), flagCode: '' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as typeof filter)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                filter === tab.id
                  ? 'border-[var(--gold-accent)] bg-[var(--gold-soft)] text-[var(--gold-accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-charcoal)] text-[var(--text-secondary)]'
              }`}
            >
              {tab.flagCode && <CountryFlag code={tab.flagCode} size="xs" />}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-10 text-center space-y-2">
          <Trophy className="w-8 h-8 text-[var(--gold-accent)] mx-auto opacity-60" />
          <p className="text-sm font-semibold">{t('noCompetitionsFound')}</p>
          <p className="text-xs text-[var(--text-secondary)]">
            {t('noCompetitionsHint')}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((c) => {
            const linkedQual = findLinkedQualifier(c, competitions);
            const linkedWc = findLinkedWorldCup(c, competitions);
            const liveMetrics = calculateDynamicLeagueMetrics(
              c,
              linkedQual ? linkedQual.activeParticipantCount : c.activeParticipantCount,
              Date.now(),
              linkedQual
            );
            const isCoinLeague = isCoinSurvivalLeague(c);
            const isPaid = isCoinLeague || (c.entryType === 'FIXED_TICKET' && c.entryFeeAmount > 0);
            return (
              <div
                key={c.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectCompetition(c)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectCompetition(c);
                  }
                }}
                className="text-left rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] hover:border-[var(--gold-accent)]/60 p-5 space-y-4 transition cursor-pointer flex flex-col justify-between"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-lg bg-[var(--gold-soft)] text-[var(--gold-accent)]">
                      {c.compType === 'DYNAMIC_30D' ? (
                        <Calendar className="w-3.5 h-3.5" />
                      ) : c.scope === 'GLOBAL' ? (
                        <Globe2 className="w-3.5 h-3.5" />
                      ) : (
                        <MapPin className="w-3.5 h-3.5" />
                      )}
                      <span className="inline-flex items-center gap-1.5">
                        {linkedWc ? (
                          `Qualificação • Top ${c.topCountryRankLimit || 1}/país`
                        ) : c.compType === 'WORLD_CUP' ? (
                          linkedQual
                            ? `Copa do Mundo • Top ${c.topCountryRankLimit || 1}/país`
                            : 'Copa do Mundo • 8 Grupos'
                        ) : isCoinLeague ? (
                          'Liga de Moedas • 30D'
                        ) : c.compType === 'DYNAMIC_30D' ? (
                          'Liga Dinâmica 30D'
                        ) : c.scope === 'GLOBAL' ? (
                          'Copa Global'
                        ) : (
                          <>
                            <span>Nacional</span>
                            <CountryFlag code={c.countryCode} size="xs" />
                          </>
                        )}
                      </span>
                    </span>

                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-lg ${
                        c.status === 'OPEN'
                          ? isScheduledFuture(c)
                            ? 'bg-sky-500/20 text-sky-400'
                            : 'bg-[var(--emerald-soft)] text-[var(--emerald-accent)]'
                          : c.status === 'IN_PROGRESS'
                          ? 'bg-[var(--gold-soft)] text-[var(--gold-accent)]'
                          : 'bg-[var(--surface-variant)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {c.status === 'OPEN'
                        ? isScheduledFuture(c)
                          ? `Inicia ${new Date(c.startAtMs).toLocaleDateString('pt-BR', {
                              day: '2-digit',
                              month: '2-digit',
                            })}`
                          : 'Inscrições Abertas'
                        : c.status === 'IN_PROGRESS'
                        ? 'Em Andamento'
                        : 'Encerrado'}
                    </span>
                  </div>

                  <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                    {c.title}
                  </h2>

                  <p className="text-xs text-[var(--text-secondary)]">
                    Fase: <strong className="text-[var(--text-primary)]">{phaseLabelPt(c.phase)}</strong> •{' '}
                    Ritmo: <strong>{c.timeControlLabel}</strong>
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-3 pt-2 border-t border-[var(--border-subtle)]/70 text-xs">
                  <div className="min-w-0">
                    <span className="text-[10px] uppercase text-[var(--text-secondary)] block">
                      Atletas
                    </span>
                    <span className="font-bold inline-flex items-center gap-1 min-w-0">
                      <Users className="w-3.5 h-3.5 text-[var(--gold-accent)] shrink-0" />
                      <span className="truncate">
                        {linkedWc
                          ? `${c.activeParticipantCount} inscritos`
                          : `${c.activeParticipantCount}/${c.expectedParticipants}`}
                      </span>
                    </span>
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] uppercase text-[var(--text-secondary)] block">
                      Entrada
                    </span>
                    <span className="font-bold text-[var(--emerald-accent)] inline-flex items-center gap-1 min-w-0">
                      <Coins className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {linkedQual
                          ? 'Qualificação'
                          : isCoinLeague
                          ? `${c.startingBalance.toLocaleString('pt-PT')} Moedas`
                          : isPaid
                          ? formatAmountForUser(
                              c.entryFeeAmount,
                              c.entryFeeCurrency,
                              currentPlayer.countryCode
                            )
                          : 'Gratuita'}
                      </span>
                    </span>
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] uppercase text-[var(--text-secondary)] block">
                      Prêmio Real
                    </span>
                    <span className="font-bold text-[var(--gold-accent)] inline-flex items-center gap-1 min-w-0">
                      <Crown className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {linkedWc
                          ? `Top ${c.topCountryRankLimit || 1}/país`
                          : isCoinLeague
                          ? `Saldo − ${c.retentionFeePercent}%`
                          : liveMetrics.netPrizePool > 0
                          ? formatAmountForUser(
                              liveMetrics.netPrizePool,
                              c.prizeCurrency,
                              currentPlayer.countryCode
                            )
                          : c.prize1st || 'Por inscritos'}
                      </span>
                    </span>
                  </div>
                </div>

                {c.requiredSubscriptionPlan !== 'NONE' && (
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--gold-accent)]">
                    <Shield className="w-3.5 h-3.5" />
                    <span>Exige Clube {c.requiredSubscriptionPlan}+</span>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]/50">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setInfoTarget(c);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--gold-accent)] transition cursor-pointer"
                  >
                    <Info className="w-3.5 h-3.5 text-[var(--gold-accent)]" />
                    <span>Informações da Liga</span>
                  </button>
                  <span className="text-xs font-bold text-[var(--gold-accent)]">
                    Abrir →
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <LeagueInfoModal
        competition={infoTarget}
        allCompetitions={competitions}
        userCountryCode={currentPlayer.countryCode}
        onClose={() => setInfoTarget(null)}
        onOpenLeague={(comp) => onSelectCompetition(comp)}
      />
    </div>
  );
}
