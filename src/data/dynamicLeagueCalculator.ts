import { Competition } from './models';

export interface DynamicLeagueMetrics {
  paidRegistrations: number;
  grossPool: number;
  retentionAmount: number;
  netFromEntries: number;
  sponsorCashBonus: number;
  netPrizePool: number;
  firstPlacePrize: number;
  secondPlacePrize: number;
  thirdPlacePrize: number;
  minQuotaReached: boolean;
  playersMissingForMinQuota: number;
  effectiveEndAtMs: number;
  daysRemaining: number;
  isExpired: boolean;
  progressPercent: number;
  quotaPercent: number;
}

export const QUALIFIER_ID_PREFIX = 'qual_';

export function isDraftCompetition(comp: Competition): boolean {
  return comp.status === 'OPEN' && (!comp.startAtMs || comp.startAtMs <= 0);
}

export function isScheduledFuture(comp: Competition, nowMs: number = Date.now()): boolean {
  return comp.status === 'OPEN' && comp.startAtMs > nowMs;
}

export function qualifierIdForWorldCup(worldCupId: string): string {
  return `${QUALIFIER_ID_PREFIX}${worldCupId}`;
}

export function worldCupIdFromQualifier(qualifierId: string): string | null {
  if (!qualifierId.startsWith(QUALIFIER_ID_PREFIX)) return null;
  return qualifierId.slice(QUALIFIER_ID_PREFIX.length) || null;
}

export function findLinkedQualifier(
  comp: Competition,
  allCompetitions: Competition[]
): Competition | null {
  if (comp.compType !== 'WORLD_CUP') return null;
  const targetId = qualifierIdForWorldCup(comp.id);
  return allCompetitions.find((c) => c.id === targetId) ?? null;
}

export function findLinkedWorldCup(
  comp: Competition,
  allCompetitions: Competition[]
): Competition | null {
  const wcId = worldCupIdFromQualifier(comp.id);
  if (!wcId) return null;
  return allCompetitions.find((c) => c.id === wcId) ?? null;
}

export function hasSponsorExtras(comp: Competition): boolean {
  return Boolean(
    (comp.prize1st && comp.prize1st.trim()) ||
      (comp.prize2nd && comp.prize2nd.trim()) ||
      (comp.prize3rd && comp.prize3rd.trim()) ||
      comp.guaranteedPrizePool > 0
  );
}

export function calculateDynamicLeagueMetrics(
  comp: Competition,
  paidRegistrations: number,
  nowMs: number = Date.now(),
  linkedQualifier?: Competition | null
): DynamicLeagueMetrics {
  // For a World Cup linked to a Qualifier, the real enrolled count & entry fee come from the Qualifier.
  const sourceComp = linkedQualifier ?? comp;
  const fee = Math.max(0, sourceComp.entryFeeAmount);
  const sourceCount = Math.max(
    sourceComp.activeParticipantCount || 0,
    sourceComp.participantCount || 0
  );
  const effectivePaid = linkedQualifier
    ? Math.max(paidRegistrations, sourceCount)
    : Math.max(paidRegistrations, comp.activeParticipantCount || 0, comp.participantCount || 0);

  const retentionPercent = Math.min(
    50,
    Math.max(0, Number.isFinite(comp.retentionFeePercent) ? comp.retentionFeePercent : 15)
  );
  const retentionRate = retentionPercent / 100;

  const grossPool = fee > 0 ? effectivePaid * fee : 0;
  const retentionAmount = Math.round(grossPool * retentionRate);
  const netFromEntries = Math.max(0, grossPool - retentionAmount);
  const sponsorCashBonus = Math.max(0, comp.guaranteedPrizePool || 0);

  // World Cup (or any paid league) adds optional sponsor cash bonus on top of the real net entry pool.
  const netPrizePool =
    comp.compType === 'WORLD_CUP' || fee > 0
      ? netFromEntries + sponsorCashBonus
      : sponsorCashBonus;

  let firstPlacePrize = 0;
  let secondPlacePrize = 0;
  let thirdPlacePrize = 0;

  if (comp.winnerPlaces === 1) {
    firstPlacePrize = netPrizePool;
  } else if (comp.winnerPlaces === 2) {
    firstPlacePrize = Math.round(netPrizePool * 0.65);
    secondPlacePrize = Math.max(0, netPrizePool - firstPlacePrize);
  } else {
    firstPlacePrize = Math.round(netPrizePool * 0.55);
    secondPlacePrize = Math.round(netPrizePool * 0.30);
    thirdPlacePrize = Math.max(0, netPrizePool - firstPlacePrize - secondPlacePrize);
  }

  const expected = Math.max(2, sourceComp.expectedParticipants || 16);
  const minQuotaReached = effectivePaid >= expected;
  const playersMissingForMinQuota = Math.max(0, expected - effectivePaid);
  const quotaPercent = Math.min(100, Math.round((effectivePaid / expected) * 100));

  const startAt = comp.startAtMs > 0 ? comp.startAtMs : nowMs;
  const durationMs = 30 * 24 * 60 * 60 * 1000;
  const effectiveEndAtMs = comp.endAtMs > 0 ? comp.endAtMs : startAt + durationMs;
  const remainingMs = Math.max(0, effectiveEndAtMs - nowMs);
  const daysRemaining = Math.ceil(remainingMs / (24 * 60 * 60 * 1000));
  const isExpired = nowMs >= effectiveEndAtMs;
  const totalSpan = Math.max(1, effectiveEndAtMs - startAt);
  const progressPercent = Math.min(100, Math.max(0, Math.round(((nowMs - startAt) / totalSpan) * 100)));

  return {
    paidRegistrations: effectivePaid,
    grossPool,
    retentionAmount,
    netFromEntries,
    sponsorCashBonus,
    netPrizePool,
    firstPlacePrize,
    secondPlacePrize,
    thirdPlacePrize,
    minQuotaReached,
    playersMissingForMinQuota,
    effectiveEndAtMs,
    daysRemaining,
    isExpired,
    progressPercent,
    quotaPercent,
  };
}
