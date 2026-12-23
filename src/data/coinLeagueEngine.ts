import { Competition, CompetitionEntry, CompetitionFixture } from './models';
import { shuffleRandom } from './leagueScheduler';

export const COIN_LEAGUE_WAIT_MINUTES = 10;
export const COIN_LEAGUE_WAIT_MS = COIN_LEAGUE_WAIT_MINUTES * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Identifies a Coin Survival League (Liga de Moedas • Sobrevivência 30D):
 * Uses Arena Coins (`prizeCurrency === 'FICHAS'` and `balanceSource === 'USER_BALANCE'`).
 */
export function isCoinSurvivalLeague(comp: Competition): boolean {
  return (
    comp.prizeCurrency === 'FICHAS' &&
    comp.balanceSource === 'USER_BALANCE' &&
    comp.startingBalance > 0
  );
}

/**
 * Computes the exact coin stake at risk for a given round/phase:
 * - Round 1: 25% of startingBalance (phase1StakeBalance)
 * - Round 2: 75% of startingBalance (phase2StakeBalance) -> R1 loser who loses R2 hits 0 coins!
 * - Round 3: 100% of startingBalance
 * - Round 4+: doubles every phase (200%, 400%, 800%...) so ~half of survivors lack coins each phase
 */
export function getCoinLeagueRoundStake(comp: Competition, roundNumber: number): number {
  const start = Math.max(4, comp.startingBalance || 1000);
  const r = Math.max(1, Math.round(roundNumber || 1));
  if (r === 1) {
    return comp.phase1StakeBalance > 0 ? comp.phase1StakeBalance : Math.max(1, Math.round(start * 0.25));
  }
  if (r === 2) {
    return comp.phase2StakeBalance > 0
      ? comp.phase2StakeBalance
      : Math.max(1, start - Math.round(start * 0.25));
  }
  // Round 3 = 100% of startingBalance; Round 4 = 200%; Round 5 = 400%; ...
  const multiplier = Math.pow(2, r - 3);
  return Math.max(1, Math.round(start * multiplier));
}

/**
 * Computes the exact net coins credited to a surviving player's wallet when the 1-month league finishes,
 * deducting the admin-configured app fee (`retentionFeePercent`).
 */
export function computeCoinLeagueFinalPayout(
  remainingCoins: number,
  retentionFeePercent: number
): { grossCoins: number; appFeeCoins: number; netWalletCoins: number } {
  const grossCoins = Math.max(0, Math.round(remainingCoins));
  const rate = Math.min(50, Math.max(0, retentionFeePercent || 0)) / 100;
  const appFeeCoins = Math.round(grossCoins * rate);
  const netWalletCoins = Math.max(0, grossCoins - appFeeCoins);
  return { grossCoins, appFeeCoins, netWalletCoins };
}

/**
 * Generates a single round of mandatory pairings for a Coin Survival League:
 * - Filters out eliminated players and anyone whose leagueBalance < roundStake
 *   (automatically marking insufficient-balance players as eliminated).
 * - Pairs active survivors randomly (Fisher-Yates).
 * - Assigns DIFFERENT RANDOM start times (`scheduledAtMs`) distributed across the
 *   admin-configured `roundIntervalDays` window (between 09:00 and 22:00 UTC in 30-min slots),
 *   so every match has its own distinct scheduled kickoff time displayed in each player's timezone.
 * - Sets `dueAtMs = scheduledAtMs + 10 minutes` (official wait grace deadline before W.O.).
 */
export function buildCoinLeagueRoundSchedule(params: {
  competition: Competition;
  entries: CompetitionEntry[];
  roundNumber: number;
  windowStartMs?: number;
}): {
  roundNumber: number;
  stakeCoins: number;
  fixtures: Omit<CompetitionFixture, 'id'>[];
  disqualifiedIds: string[];
  byeUserId: string | null;
} {
  const { competition, entries, roundNumber } = params;
  const stakeCoins = getCoinLeagueRoundStake(competition, roundNumber);
  const intervalDays = Math.max(1, competition.roundIntervalDays || 2);
  const baseStart =
    params.windowStartMs && params.windowStartMs > 0
      ? params.windowStartMs
      : competition.startAtMs > 0
      ? competition.startAtMs + (roundNumber - 1) * intervalDays * DAY_MS
      : Date.now() + 60 * 60 * 1000;

  const activeSurvivors: CompetitionEntry[] = [];
  const disqualifiedIds: string[] = [];

  for (const e of entries) {
    if (e.eliminated || e.participantStatus === 'ELIMINADO' || e.participantStatus === 'DESCLASSIFICADO_WO') {
      continue;
    }
    if (e.leagueBalance < stakeCoins) {
      disqualifiedIds.push(e.userId);
    } else {
      activeSurvivors.push(e);
    }
  }

  const shuffled = shuffleRandom(activeSurvivors);
  const pairCount = Math.floor(shuffled.length / 2);
  const byePlayer = shuffled.length % 2 === 1 ? shuffled[shuffled.length - 1] : null;

  // Build pool of distinct candidate 30-minute kickoff timestamps inside the round window
  const windowMs = intervalDays * DAY_MS;
  const candidateTimes: number[] = [];
  const minLeadMs = 30 * 60 * 1000; // at least 30 min from window start
  const firstSlot = Math.ceil((baseStart + minLeadMs) / (30 * 60 * 1000)) * (30 * 60 * 1000);
  const lastSlot = baseStart + Math.max(2 * 60 * 60 * 1000, windowMs - 60 * 60 * 1000);

  for (let t = firstSlot; t <= lastSlot; t += 30 * 60 * 1000) {
    const hourUtc = new Date(t).getUTCHours();
    // Spread across active global playing hours (08:00 - 23:00 UTC)
    if (hourUtc >= 8 && hourUtc <= 23) {
      candidateTimes.push(t);
    }
  }
  if (candidateTimes.length < pairCount) {
    for (let i = 0; i < pairCount; i++) {
      candidateTimes.push(firstSlot + i * 30 * 60 * 1000);
    }
  }

  const randomTimes = shuffleRandom(candidateTimes);
  const fixtures: Omit<CompetitionFixture, 'id'>[] = [];

  for (let i = 0; i < pairCount; i++) {
    const white = shuffled[i * 2];
    const black = shuffled[i * 2 + 1];
    const scheduledAtMs = randomTimes[i % randomTimes.length];
    const dueAtMs = scheduledAtMs + COIN_LEAGUE_WAIT_MS;

    fixtures.push({
      competitionId: competition.id,
      roundNumber,
      scheduledAtMs,
      dueAtMs,
      whiteUserId: white.userId,
      whiteName: white.displayName.slice(0, 40),
      whiteCountry: white.countryCode.slice(0, 4),
      blackUserId: black.userId,
      blackName: black.displayName.slice(0, 40),
      blackCountry: black.countryCode.slice(0, 4),
      matchId: '',
      status: 'SCHEDULED',
      winnerId: '',
      resultLabel: `F${roundNumber} • ${stakeCoins}m`.slice(0, 20),
    });
  }

  return {
    roundNumber,
    stakeCoins,
    fixtures,
    disqualifiedIds,
    byeUserId: byePlayer?.userId ?? null,
  };
}

/**
 * Helper to inspect check-in / 10-minute wait state on a Coin League fixture.
 */
export function getFixtureWaitState(fixture: CompetitionFixture, nowMs: number = Date.now()) {
  const scheduled = fixture.scheduledAtMs || 0;
  const deadline = scheduled > 0 ? scheduled + COIN_LEAGUE_WAIT_MS : 0;
  const presentSide: 'WHITE' | 'BLACK' | 'BOTH' | 'NONE' =
    fixture.resultLabel === 'PRESENT_W'
      ? 'WHITE'
      : fixture.resultLabel === 'PRESENT_B'
      ? 'BLACK'
      : fixture.status === 'IN_PROGRESS' && fixture.matchId
      ? 'BOTH'
      : 'NONE';

  const msUntilStart = scheduled > 0 ? Math.max(0, scheduled - nowMs) : 0;
  const msRemainingWait = deadline > 0 ? Math.max(0, deadline - nowMs) : 0;
  const isBeforeStart = scheduled > 0 && nowMs < scheduled - 15 * 60 * 1000; // Check-in opens 15 min before kickoff
  const isCheckInOpen = scheduled > 0 && nowMs >= scheduled - 15 * 60 * 1000 && nowMs < deadline;
  const isWaitExpired = deadline > 0 && nowMs >= deadline && fixture.status !== 'COMPLETED';

  return {
    scheduledAtMs: scheduled,
    waitDeadlineMs: deadline,
    presentSide,
    msUntilStart,
    msRemainingWait,
    isBeforeStart,
    isCheckInOpen,
    isWaitExpired,
  };
}

/**
 * Parses settled coin-league fixture IDs encoded in `eligibilityReason` (max 120 chars)
 * or checks whether a finished league payout was already credited to the player's wallet.
 */
export function hasCoinLeaguePayoutBeenClaimed(entry: CompetitionEntry): boolean {
  return entry.eliminatedReason.startsWith('PAYOUT:');
}
