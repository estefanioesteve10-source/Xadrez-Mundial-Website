import { Calendar, Clock, Coins, Crown, Globe2, Info, Shield, Trophy, Users, X } from 'lucide-react';
import {
  getCoinLeagueRoundStake,
  isCoinSurvivalLeague,
} from '../data/coinLeagueEngine';
import {
  calculateDynamicLeagueMetrics,
  findLinkedQualifier,
  findLinkedWorldCup,
} from '../data/dynamicLeagueCalculator';
import { phaseLabelPt } from '../data/leagueScheduler';
import { Competition } from '../data/models';
import { computeEntryCoinsEquivalent, formatAmountForUser } from '../payment/localCurrency';
import { CountryFlag } from './CountryFlag';

function compTypeLabel(comp: Competition, isLinkedQualifier: boolean): string {
  if (isLinkedQualifier) return 'Qualificação Oficial do Mundial (por País)';
  switch (comp.compType) {
    case 'WORLD_CUP':
      return 'Copa do Mundo de Xadrez';
    case 'DYNAMIC_30D':
      return 'Liga Dinâmica de 30 Dias';
    case 'LOCAL_QUALIFIER':
      return 'Classificatória Nacional';
    case 'NATIONS_LEAGUE':
      return 'Liga das Nações';
    case 'CONFEDERATIONS':
      return 'Copa das Confederações';
    default:
      return 'Liga Personalizada';
  }
}

function formatDatePt(ms: number): string {
  if (!ms || ms <= 0) return '—';
  try {
    return new Date(ms).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

export function LeagueInfoPanel({
  competition,
  allCompetitions = [],
  userCountryCode,
  onOpenLinkedCompetition,
}: {
  competition: Competition;
  allCompetitions?: Competition[];
  userCountryCode?: string;
  onOpenLinkedCompetition?: (compId: string) => void;
}) {
  const fmtMoney = (amount: number, currency: string) =>
    formatAmountForUser(amount, currency, userCountryCode);
  const linkedQual = findLinkedQualifier(competition, allCompetitions);
  const linkedWc = findLinkedWorldCup(competition, allCompetitions);
  const isCountryQualifier =
    Boolean(linkedWc) ||
    (competition.compType === 'LOCAL_QUALIFIER' &&
      competition.scope === 'GLOBAL' &&
      competition.worldAutoFillFromCountries);

  const metrics = calculateDynamicLeagueMetrics(
    competition,
    linkedQual ? linkedQual.activeParticipantCount : competition.activeParticipantCount,
    Date.now(),
    linkedQual
  );

  const isCoinLeague = isCoinSurvivalLeague(competition);
  const isPaid =
    isCoinLeague || (competition.entryType === 'FIXED_TICKET' && competition.entryFeeAmount > 0);
  const topN = Math.max(1, competition.topCountryRankLimit || 1);
  const hasSponsorTexts =
    !linkedWc &&
    Boolean(
      competition.prize1st?.trim() || competition.prize2nd?.trim() || competition.prize3rd?.trim()
    );

  return (
    <div className="space-y-4 text-xs">
      {/* Overview grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        <div className="rounded-xl bg-[var(--surface-variant)] p-3 space-y-1">
          <div className="text-[10px] uppercase text-[var(--text-secondary)] flex items-center gap-1">
            <Trophy className="w-3 h-3 text-[var(--gold-accent)]" />
            <span>Formato</span>
          </div>
          <div className="font-bold text-[var(--text-primary)]">
            {compTypeLabel(competition, Boolean(linkedWc))}
          </div>
        </div>

        <div className="rounded-xl bg-[var(--surface-variant)] p-3 space-y-1">
          <div className="text-[10px] uppercase text-[var(--text-secondary)] flex items-center gap-1">
            <Globe2 className="w-3 h-3 text-[var(--gold-accent)]" />
            <span>Abrangência</span>
          </div>
          <div className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
            {competition.scope === 'LOCAL' && competition.countryCode ? (
              <>
                <CountryFlag code={competition.countryCode} size="xs" />
                <span>{competition.countryName || competition.countryCode}</span>
              </>
            ) : isCoinLeague ? (
            <>
              <li>
                <strong className="text-[var(--text-primary)]">Saldo inicial de moedas:</strong>{' '}
                todos começam com{' '}
                <strong>{competition.startingBalance.toLocaleString('pt-PT')} moedas</strong> da
                carteira.
              </li>
              <li>
                <strong className="text-[var(--text-primary)]">Aposta escalonada por fase:</strong>{' '}
                Rodada 1 = <strong>25% ({getCoinLeagueRoundStake(competition, 1)} moedas)</strong> •
                Rodada 2 = <strong>75% ({getCoinLeagueRoundStake(competition, 2)} moedas)</strong> •
                Rodadas seguintes dobram o valor ({getCoinLeagueRoundStake(competition, 3)} →{' '}
                {getCoinLeagueRoundStake(competition, 4)}...) para que metade fique sem moedas a
                cada fase.
              </li>
              <li>
                <strong className="text-[var(--text-primary)]">
                  Espera de 10 minutos (W.O. simples e duplo):
                </strong>{' '}
                horários aleatórios exibidos no fuso horário de cada jogador. Quem comparece vence
                por W.O. após 10 min; se ninguém comparecer, ambos perdem as moedas da rodada.
              </li>
              <li>
                <strong className="text-[var(--text-primary)]">
                  Desclassificação e crédito final (1 mês):
                </strong>{' '}
                quem ficar sem moedas suficientes para a fase seguinte é desclassificado. Ao final
                dos 30 dias, quem tiver moedas recebe o saldo na carteira descontada a taxa do app (
                {competition.retentionFeePercent}%).
              </li>
            </>
          ) : (
              <span>Global</span>
            )}
          </div>
        </div>

        <div className="rounded-xl bg-[var(--surface-variant)] p-3 space-y-1">
          <div className="text-[10px] uppercase text-[var(--text-secondary)] flex items-center gap-1">
            <Clock className="w-3 h-3 text-[var(--gold-accent)]" />
            <span>Ritmo & Fase</span>
          </div>
          <div className="font-bold text-[var(--text-primary)]">
            {competition.timeControlLabel} • {phaseLabelPt(competition.phase)}
          </div>
        </div>

        <div className="rounded-xl bg-[var(--surface-variant)] p-3 space-y-1">
          <div className="text-[10px] uppercase text-[var(--text-secondary)] flex items-center gap-1">
            <Coins className="w-3 h-3 text-[var(--emerald-accent)]" />
            <span>Inscrição</span>
          </div>
          <div className="font-bold text-[var(--emerald-accent)]">
            {linkedQual
              ? `Paga na Qualificação (${
                  linkedQual.entryFeeAmount > 0
                    ? fmtMoney(linkedQual.entryFeeAmount, linkedQual.entryFeeCurrency)
                    : 'Gratuita'
                })`
              : isCoinLeague
              ? `${competition.startingBalance.toLocaleString('pt-PT')} Moedas da Arena`
              : isPaid
              ? `${fmtMoney(competition.entryFeeAmount, competition.entryFeeCurrency)} (ou ${computeEntryCoinsEquivalent(
                  competition.entryFeeAmount,
                  competition.entryFeeCurrency
                ).toLocaleString('pt-PT')} moedas)`
              : 'Gratuita'}
          </div>
        </div>

        <div className="rounded-xl bg-[var(--surface-variant)] p-3 space-y-1">
          <div className="text-[10px] uppercase text-[var(--text-secondary)] flex items-center gap-1">
            <Users className="w-3 h-3 text-[var(--gold-accent)]" />
            <span>Participantes</span>
          </div>
          <div className="font-bold text-[var(--text-primary)]">
            {isCountryQualifier
              ? `${competition.activeParticipantCount} inscritos (Aberta a todos)`
              : `${competition.activeParticipantCount}/${competition.expectedParticipants} inscritos`}
          </div>
        </div>

        <div className="rounded-xl bg-[var(--surface-variant)] p-3 space-y-1">
          <div className="text-[10px] uppercase text-[var(--text-secondary)] flex items-center gap-1">
            <Calendar className="w-3 h-3 text-[var(--gold-accent)]" />
            <span>Período</span>
          </div>
          <div className="font-bold text-[var(--text-primary)]">
            {formatDatePt(competition.startAtMs)} → {formatDatePt(metrics.effectiveEndAtMs)}
          </div>
        </div>
      </div>

      {/* Rules & How it Works */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-variant)]/50 p-4 space-y-2.5">
        <div className="text-xs font-bold text-[var(--gold-accent)] flex items-center gap-1.5">
          <Info className="w-4 h-4" />
          <span>Como Funciona & Regras</span>
        </div>
        <ul className="space-y-1.5 text-[var(--text-secondary)] leading-relaxed list-disc pl-4">
          {isCountryQualifier ? (
            <>
              <li>
                <strong className="text-[var(--text-primary)]">Inscrição aberta a todos:</strong> o
                pagamento da inscrição é feito aqui na Qualificação.
              </li>
              <li>
                <strong className="text-[var(--text-primary)]">Disputa nacional por país:</strong>{' '}
                cada inscrito joga exclusivamente contra os outros participantes do seu próprio país.
              </li>
              <li>
                <strong className="text-[var(--text-primary)]">Vagas no Mundial:</strong> os{' '}
                <strong>{topN} primeiros colocados de cada país</strong> avançam automaticamente para
                {linkedWc ? ` "${linkedWc.title}"` : ' a Copa do Mundo'}.
              </li>
            </>
          ) : linkedQual ? (
            <>
              <li>
                <strong className="text-[var(--text-primary)]">Acesso via Qualificação:</strong> os{' '}
                <strong>{topN} primeiros de cada país</strong> na Qualificação Oficial avançam para
                disputar este Mundial.
              </li>
              <li>
                <strong className="text-[var(--text-primary)]">Pagamento na Qualificação:</strong> o
                valor da inscrição é pago na etapa classificatória e compõe diretamente o pote real
                deste Mundial.
              </li>
            </>
          ) : isCoinLeague ? (
            <>
              <li>
                <strong className="text-[var(--text-primary)]">Saldo inicial de moedas:</strong>{' '}
                todos começam com{' '}
                <strong>{competition.startingBalance.toLocaleString('pt-PT')} moedas</strong> da
                carteira.
              </li>
              <li>
                <strong className="text-[var(--text-primary)]">Aposta escalonada por fase:</strong>{' '}
                Rodada 1 = <strong>25% ({getCoinLeagueRoundStake(competition, 1)} moedas)</strong> •
                Rodada 2 = <strong>75% ({getCoinLeagueRoundStake(competition, 2)} moedas)</strong> •
                Rodadas seguintes dobram o valor ({getCoinLeagueRoundStake(competition, 3)} →{' '}
                {getCoinLeagueRoundStake(competition, 4)}...) para que metade fique sem moedas a
                cada fase.
              </li>
              <li>
                <strong className="text-[var(--text-primary)]">
                  Espera de 10 minutos (W.O. simples e duplo):
                </strong>{' '}
                horários aleatórios exibidos no fuso horário de cada jogador. Quem comparece vence
                por W.O. após 10 min; se ninguém comparecer, ambos perdem as moedas da rodada.
              </li>
              <li>
                <strong className="text-[var(--text-primary)]">
                  Desclassificação e crédito final (1 mês):
                </strong>{' '}
                quem ficar sem moedas suficientes para a fase seguinte é desclassificado. Ao final
                dos 30 dias, quem tiver moedas recebe o saldo na carteira descontada a taxa do app (
                {competition.retentionFeePercent}%).
              </li>
            </>
          ) : (
            <li>
              <strong className="text-[var(--text-primary)]">Inscrição:</strong>{' '}
              {isPaid
                ? `Inscrição mediante taxa de ${fmtMoney(
                    competition.entryFeeAmount,
                    competition.entryFeeCurrency
                  )}. Caso as ${competition.expectedParticipants} vagas ativas sejam preenchidas, novos atletas entram na Lista de Reserva com crédito garantido.`
                : 'Inscrição gratuita aberta aos jogadores elegíveis.'}
            </li>
          )}
          <li>
            <strong className="text-[var(--text-primary)]">Pontuação oficial:</strong> Vitória ={' '}
            <strong>3 pontos</strong> • Empate = <strong>1 ponto</strong> • Derrota ={' '}
            <strong>0 pontos</strong> (desempate por Vitórias e ELO).
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">Confrontos:</strong>{' '}
            {competition.scheduleMode === 'ROUND_ROBIN_2D'
              ? `Rodadas agendadas com prazo de ${competition.roundIntervalDays || 2} dia(s) por rodada.`
              : 'Matchmaking livre entre os participantes inscritos.'}
          </li>
          {competition.requiredSubscriptionPlan !== 'NONE' && (
            <li className="text-[var(--gold-accent)] font-semibold">
              Requer assinatura ativa do Clube {competition.requiredSubscriptionPlan}+.
            </li>
          )}
        </ul>

        {(linkedQual || linkedWc) && onOpenLinkedCompetition && (
          <div className="pt-1">
            {linkedQual && (
              <button
                type="button"
                onClick={() => onOpenLinkedCompetition(linkedQual.id)}
                className="px-3.5 py-2 rounded-xl bg-[var(--gold-accent)] text-[#111318] text-xs font-bold cursor-pointer"
              >
                Abrir Qualificação Oficial
              </button>
            )}
            {linkedWc && (
              <button
                type="button"
                onClick={() => onOpenLinkedCompetition(linkedWc.id)}
                className="px-3.5 py-2 rounded-xl border border-[var(--emerald-accent)]/50 text-[var(--emerald-accent)] text-xs font-bold cursor-pointer"
              >
                Ver Copa do Mundo Vinculada
              </button>
            )}
          </div>
        )}
      </div>

      {/* Prize Pool & Optional Sponsors */}
      <div className="rounded-2xl border border-[var(--gold-accent)]/30 bg-[var(--surface-variant)]/40 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-[var(--gold-accent)] flex items-center gap-1.5">
            <Crown className="w-4 h-4" />
            <span>Premiação & Transparência</span>
          </span>
          <span className="text-[11px] text-[var(--text-secondary)]">
            Taxa do app: <strong>{competition.retentionFeePercent}%</strong> • Pódio:{' '}
            <strong>Top {competition.winnerPlaces}</strong>
          </span>
        </div>

        <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
          O valor pago aos vencedores é definido dinamicamente pelo{' '}
          <strong className="text-[var(--text-primary)]">
            número real de inscritos ({metrics.paidRegistrations})
          </strong>{' '}
          × valor da inscrição, descontada a taxa do app ({competition.retentionFeePercent}%)
          {metrics.sponsorCashBonus > 0
            ? `, somado ao bônus de patrocinador (+${fmtMoney(
                metrics.sponsorCashBonus,
                competition.prizeCurrency
              )})`
            : ''}
          .
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div className="rounded-xl bg-[var(--surface-charcoal)] border border-[var(--border-subtle)] p-2.5">
            <div className="text-[10px] text-[var(--text-secondary)]">
              1º Lugar {competition.winnerPlaces === 3 ? '(55%)' : competition.winnerPlaces === 2 ? '(65%)' : '(100%)'}
            </div>
            <div className="font-mono-clock text-sm font-bold text-[var(--gold-accent)] mt-0.5">
              {fmtMoney(metrics.firstPlacePrize, competition.prizeCurrency)}
            </div>
            {hasSponsorTexts && competition.prize1st && (
              <div className="text-[10px] text-[var(--gold-accent)] mt-0.5">
                + {competition.prize1st}
              </div>
            )}
          </div>

          {competition.winnerPlaces >= 2 && (
            <div className="rounded-xl bg-[var(--surface-charcoal)] border border-[var(--border-subtle)] p-2.5">
              <div className="text-[10px] text-[var(--text-secondary)]">
                2º Lugar {competition.winnerPlaces === 3 ? '(30%)' : '(35%)'}
              </div>
              <div className="font-mono-clock text-sm font-bold text-[var(--text-primary)] mt-0.5">
                {fmtMoney(metrics.secondPlacePrize, competition.prizeCurrency)}
              </div>
              {hasSponsorTexts && competition.prize2nd && (
                <div className="text-[10px] text-[var(--gold-accent)] mt-0.5">
                  + {competition.prize2nd}
                </div>
              )}
            </div>
          )}

          {competition.winnerPlaces >= 3 && (
            <div className="rounded-xl bg-[var(--surface-charcoal)] border border-[var(--border-subtle)] p-2.5">
              <div className="text-[10px] text-[var(--text-secondary)]">3º Lugar (15%)</div>
              <div className="font-mono-clock text-sm font-bold text-[var(--emerald-accent)] mt-0.5">
                {fmtMoney(metrics.thirdPlacePrize, competition.prizeCurrency)}
              </div>
              {hasSponsorTexts && competition.prize3rd && (
                <div className="text-[10px] text-[var(--gold-accent)] mt-0.5">
                  + {competition.prize3rd}
                </div>
              )}
            </div>
          )}
        </div>

        {competition.requiredSubscriptionPlan !== 'NONE' && (
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--gold-accent)]">
            <Shield className="w-3.5 h-3.5" />
            <span>Exclusiva para membros Clube {competition.requiredSubscriptionPlan}+</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function LeagueInfoModal({
  competition,
  allCompetitions = [],
  userCountryCode,
  onClose,
  onOpenLeague,
}: {
  competition: Competition | null;
  allCompetitions?: Competition[];
  userCountryCode?: string;
  onClose: () => void;
  onOpenLeague?: (comp: Competition) => void;
}) {
  if (!competition) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl border border-[var(--gold-accent)]/40 bg-[var(--surface-charcoal)] p-5 sm:p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--gold-soft)] text-[var(--gold-accent)] flex items-center justify-center shrink-0">
              <Info className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--gold-accent)]">
                Informações da Liga
              </div>
              <h3 className="font-display text-lg font-bold text-[var(--text-primary)] truncate">
                {competition.title}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            aria-label="Fechar informações da liga"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <LeagueInfoPanel
          competition={competition}
          allCompetitions={allCompetitions}
          userCountryCode={userCountryCode}
          onOpenLinkedCompetition={(compId) => {
            const target = allCompetitions.find((c) => c.id === compId);
            if (target && onOpenLeague) {
              onClose();
              onOpenLeague(target);
            }
          }}
        />

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[var(--border-subtle)]/60">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-variant)] cursor-pointer"
          >
            Fechar
          </button>
          {onOpenLeague && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenLeague(competition);
              }}
              className="px-4 py-2 rounded-xl bg-[var(--gold-accent)] text-[#111318] text-xs font-bold hover:opacity-90 cursor-pointer"
            >
              Abrir Liga
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
