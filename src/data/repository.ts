import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { BOOTSTRAP_ADMIN_EMAILS, SUPPORT_EMAIL, db } from '../firebase/config';
import {
  DEFAULT_SUBSCRIPTION_ACCESS_CONFIG,
  PremiumAllowlistEntry,
  SubscriptionAccessAuditEntry,
  SubscriptionAccessConfig,
  SubscriptionAccessMode,
  normalizeSubscriptionAccessConfig,
} from './entitlements';
import { saveCachedContactEmail } from './localStore';
import { INITIAL_FEN } from '../chess/engine';
import { findCountryByCode } from './countries';
import {
  COIN_LEAGUE_WAIT_MS,
  buildCoinLeagueRoundSchedule,
  computeCoinLeagueFinalPayout,
  getCoinLeagueRoundStake,
  hasCoinLeaguePayoutBeenClaimed,
  isCoinSurvivalLeague,
} from './coinLeagueEngine';
import {
  calculateDynamicLeagueMetrics,
  qualifierIdForWorldCup,
  worldCupIdFromQualifier,
} from './dynamicLeagueCalculator';
import {
  computeProportionalTopN,
  generateCountryQualifierPlan,
  generateGroupStagePlan,
  generateKnockoutNextRound,
  isPlaceholderUserId,
  normalizeWorldCupSlots,
} from './leagueScheduler';
import {
  ClubSubscription,
  CoinExchangeRates,
  Competition,
  CompetitionEntry,
  CompetitionFixture,
  CompetitionMessage,
  CompetitionPhase,
  CompetitionType,
  DEFAULT_COIN_EXCHANGE_RATES,
  DEFAULT_PLATFORM_CONFIG,
  ENTRY_FEE_COIN_RATE,
  FriendshipRecord,
  LeagueNotification,
  LeagueWinnerRecord,
  MatchWager,
  MonthlyRankingArchive,
  OnlineMatch,
  PartnerAd,
  PaymentMethodCode,
  PaymentProviderId,
  PaymentStatus,
  PaymentTransaction,
  PayoutMethod,
  PlatformConfig,
  PlatformRevenueEntry,
  PlayerProfile,
  WalletAccount,
} from './models';
import {
  POINTS_PER_DRAW,
  POINTS_PER_LOSS,
  POINTS_PER_WIN,
  computeEloUpdate,
  currentUtcMonthKey,
  maxValidMonthlyPoints,
  previousUtcMonthKey,
  sortMonthlyRanking,
} from './monthlyRankingEngine';
import {
  computeClubPlanMonthlyCoins,
  setDynamicCoinExchangeRates,
} from '../payment/localCurrency';
import {
  createStripeCheckoutSession,
  generatePaymentReferenceCode,
  resolveStripeCurrencyForCountry,
  verifyStripeCheckoutSession,
} from '../payment/paymentProvider';

export function safeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}

export function newDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return safeId(`${prefix}_${Date.now()}_${rand}`);
}

function tsToMs(val: unknown): number {
  if (!val) return 0;
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'object' && val !== null && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'number') return val;
  return 0;
}

function asStr(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}

function asNum(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : fallback;
}

function asBool(v: unknown, fallback = false): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

// --- Document Mappers ---

function mapPlayer(id: string, d: Record<string, unknown>): PlayerProfile {
  return {
    userId: asStr(d.userId, id),
    displayName: asStr(d.displayName, 'Jogador'),
    countryCode: asStr(d.countryCode, 'BR'),
    countryName: asStr(d.countryName, 'Brasil'),
    locality: asStr(d.locality, 'Mundo'),
    elo: asNum(d.elo, 1200),
    bestElo: asNum(d.bestElo, asNum(d.elo, 1200)),
    rankingMonth: asStr(d.rankingMonth, currentUtcMonthKey()),
    monthlyFirstPlaces: asNum(d.monthlyFirstPlaces, 0),
    monthlySecondPlaces: asNum(d.monthlySecondPlaces, 0),
    monthlyThirdPlaces: asNum(d.monthlyThirdPlaces, 0),
    awardedTitleMonths: Array.isArray(d.awardedTitleMonths) ? d.awardedTitleMonths.map(String) : [],
    worldCupPoints: asNum(d.worldCupPoints, 0),
    wins: asNum(d.wins, 0),
    draws: asNum(d.draws, 0),
    losses: asNum(d.losses, 0),
    matchesPlayed: asNum(d.matchesPlayed, 0),
    qualifiedGlobal: asBool(d.qualifiedGlobal, false),
    nationalChampion: asBool(d.nationalChampion, false),
    visibility: asStr(d.visibility, 'public'),
  };
}

function mapMonthlyArchive(id: string, d: Record<string, unknown>): MonthlyRankingArchive {
  return {
    id,
    monthKey: asStr(d.monthKey, id),
    firstUserId: asStr(d.firstUserId),
    firstDisplayName: asStr(d.firstDisplayName),
    firstCountryCode: asStr(d.firstCountryCode),
    firstElo: asNum(d.firstElo),
    firstPoints: asNum(d.firstPoints),
    secondUserId: asStr(d.secondUserId),
    secondDisplayName: asStr(d.secondDisplayName),
    secondCountryCode: asStr(d.secondCountryCode),
    secondElo: asNum(d.secondElo),
    secondPoints: asNum(d.secondPoints),
    thirdUserId: asStr(d.thirdUserId),
    thirdDisplayName: asStr(d.thirdDisplayName),
    thirdCountryCode: asStr(d.thirdCountryCode),
    thirdElo: asNum(d.thirdElo),
    thirdPoints: asNum(d.thirdPoints),
    closedBy: asStr(d.closedBy),
    closedAtMs: asNum(d.closedAtMs),
  };
}

function mapCompetition(id: string, d: Record<string, unknown>): Competition {
  const winnerPlacesRaw = asNum(d.winnerPlaces, 3);
  const winnerPlaces: 1 | 2 | 3 = winnerPlacesRaw === 1 ? 1 : winnerPlacesRaw === 2 ? 2 : 3;
  return {
    id,
    title: asStr(d.title, 'Competição'),
    compType: (asStr(d.compType, 'WORLD_CUP') as CompetitionType),
    scope: asStr(d.scope, 'GLOBAL') === 'LOCAL' ? 'LOCAL' : 'GLOBAL',
    countryCode: asStr(d.countryCode, ''),
    countryName: asStr(d.countryName, 'Global'),
    phase: asStr(d.phase, 'QUALIFIERS') as CompetitionPhase,
    timeControlLabel: asStr(d.timeControlLabel, '5+0'),
    baseSeconds: asNum(d.baseSeconds, 300),
    incrementSeconds: asNum(d.incrementSeconds, 0),
    status: (asStr(d.status, 'OPEN') as Competition['status']),
    visibility: asStr(d.visibility, 'public'),
    participantCount: asNum(d.participantCount, 0),
    activeParticipantCount: asNum(d.activeParticipantCount, 0),
    reserveCount: asNum(d.reserveCount, 0),
    createdBy: asStr(d.createdBy, ''),
    winnerMode: asStr(d.winnerMode, 'MULTI_WINNER') as Competition['winnerMode'],
    startingBalance: asNum(d.startingBalance, 1000),
    matchStakeBalance: asNum(d.matchStakeBalance, 100),
    lossPointsPenalty: asNum(d.lossPointsPenalty, 0),
    maxInactivityDays: asNum(d.maxInactivityDays, 5),
    startAtMs: asNum(d.startAtMs, 0),
    endAtMs: asNum(d.endAtMs, 0),
    prize1st: asStr(d.prize1st, ''),
    prize2nd: asStr(d.prize2nd, ''),
    prize3rd: asStr(d.prize3rd, ''),
    prizeCurrency: asStr(d.prizeCurrency, 'EUR') as Competition['prizeCurrency'],
    totalPoolBalance: asNum(d.totalPoolBalance, 0),
    totalInvestment: asNum(d.totalInvestment, 0),
    guaranteedPrizePool: asNum(d.guaranteedPrizePool, 0),
    expectedParticipants: asNum(d.expectedParticipants, 16),
    winnerPlaces,
    phase1StakeBalance: asNum(d.phase1StakeBalance, 100),
    phase2StakeBalance: asNum(d.phase2StakeBalance, 200),
    sizingMode: asStr(d.sizingMode, 'BY_PLAYERS') === 'BY_BUDGET' ? 'BY_BUDGET' : 'BY_PLAYERS',
    eligibilityMode: asStr(d.eligibilityMode, 'OPEN') as Competition['eligibilityMode'],
    minScoreRequired: asNum(d.minScoreRequired, 0),
    scoreMetric: asStr(d.scoreMetric, 'WORLD_CUP_POINTS') === 'ELO' ? 'ELO' : 'WORLD_CUP_POINTS',
    topCountryRankLimit: asNum(d.topCountryRankLimit, 0),
    eligibleCountryCodes: Array.isArray(d.eligibleCountryCodes) ? d.eligibleCountryCodes.map(String) : [],
    balanceSource: asStr(d.balanceSource, 'ADMIN_GRANTED') === 'USER_BALANCE' ? 'USER_BALANCE' : 'ADMIN_GRANTED',
    retentionFeePercent: asNum(d.retentionFeePercent, 15),
    entryType: asStr(d.entryType, 'FREE') === 'FIXED_TICKET' ? 'FIXED_TICKET' : 'FREE',
    entryFeeAmount: asNum(d.entryFeeAmount, 0),
    entryFeeCurrency: asStr(d.entryFeeCurrency, 'EUR') as Competition['entryFeeCurrency'],
    googlePlayProductId: asStr(d.googlePlayProductId, ''),
    localBankIban: asStr(d.localBankIban, ''),
    localMulticaixaNumber: asStr(d.localMulticaixaNumber, ''),
    localAccountHolder: asStr(d.localAccountHolder, ''),
    scheduleMode: asStr(d.scheduleMode, 'FREE_MATCHMAKING') === 'ROUND_ROBIN_2D' ? 'ROUND_ROBIN_2D' : 'FREE_MATCHMAKING',
    roundIntervalDays: asNum(d.roundIntervalDays, 2),
    scheduleGenerated: asBool(d.scheduleGenerated, false),
    totalRounds: asNum(d.totalRounds, 0),
    requiredSubscriptionPlan: asStr(d.requiredSubscriptionPlan, 'NONE') as Competition['requiredSubscriptionPlan'],
    worldAutoFillFromCountries: asBool(d.worldAutoFillFromCountries, false),
    winnerUids: Array.isArray(d.winnerUids) ? d.winnerUids.map(String) : [],
  };
}

function mapEntry(id: string, d: Record<string, unknown>): CompetitionEntry {
  return {
    competitionId: asStr(d.competitionId),
    userId: asStr(d.userId, id),
    displayName: asStr(d.displayName, 'Jogador'),
    countryCode: asStr(d.countryCode, 'BR'),
    countryName: asStr(d.countryName, 'Brasil'),
    locality: asStr(d.locality, 'Mundo'),
    groupName: asStr(d.groupName, 'Grupo A'),
    points: asNum(d.points, 0),
    played: asNum(d.played, 0),
    wins: asNum(d.wins, 0),
    draws: asNum(d.draws, 0),
    losses: asNum(d.losses, 0),
    elo: asNum(d.elo, 1200),
    qualified: asBool(d.qualified, false),
    leagueBalance: asNum(d.leagueBalance, 0),
    eliminated: asBool(d.eliminated, false),
    eliminatedReason: asStr(d.eliminatedReason, ''),
    lastChallengeActivityAtMs: asNum(d.lastChallengeActivityAtMs, 0),
    winnerRank: asNum(d.winnerRank, 0),
    participantStatus: asStr(d.participantStatus, 'ATIVO') as CompetitionEntry['participantStatus'],
    reserveOrder: asNum(d.reserveOrder, 0),
    woCount: asNum(d.woCount, 0),
    eligibilityReason: asStr(d.eligibilityReason, ''),
    paymentTransactionId: asStr(d.paymentTransactionId, ''),
    entryPaymentStatus: asStr(d.entryPaymentStatus, 'FREE') as CompetitionEntry['entryPaymentStatus'],
    reserveRefundGuaranteed: asBool(d.reserveRefundGuaranteed, false),
  };
}

function mapFixture(id: string, d: Record<string, unknown>): CompetitionFixture {
  return {
    id,
    competitionId: asStr(d.competitionId),
    roundNumber: asNum(d.roundNumber, 1),
    scheduledAtMs: asNum(d.scheduledAtMs, 0),
    dueAtMs: asNum(d.dueAtMs, 0),
    whiteUserId: asStr(d.whiteUserId),
    whiteName: asStr(d.whiteName),
    whiteCountry: asStr(d.whiteCountry, 'BR'),
    blackUserId: asStr(d.blackUserId),
    blackName: asStr(d.blackName),
    blackCountry: asStr(d.blackCountry, 'BR'),
    matchId: asStr(d.matchId),
    status: asStr(d.status, 'SCHEDULED') as CompetitionFixture['status'],
    winnerId: asStr(d.winnerId),
    resultLabel: asStr(d.resultLabel),
  };
}

function mapMessage(id: string, d: Record<string, unknown>): CompetitionMessage {
  return {
    id,
    competitionId: asStr(d.competitionId),
    senderId: asStr(d.senderId),
    senderName: asStr(d.senderName),
    countryCode: asStr(d.countryCode, 'BR'),
    text: asStr(d.text),
    createdAtMs: tsToMs(d.createdAt),
  };
}

function mapMatch(id: string, d: Record<string, unknown>): OnlineMatch {
  return {
    id,
    whiteId: asStr(d.whiteId),
    whiteName: asStr(d.whiteName),
    whiteCountry: asStr(d.whiteCountry, 'BR'),
    blackId: asStr(d.blackId),
    blackName: asStr(d.blackName),
    blackCountry: asStr(d.blackCountry, ''),
    participantUids: Array.isArray(d.participantUids) ? d.participantUids.map(String) : [],
    visibility: asStr(d.visibility, 'OPEN') === 'PRIVATE' ? 'PRIVATE' : 'OPEN',
    matchType: asStr(d.matchType, 'RANKED') as OnlineMatch['matchType'],
    competitionId: asStr(d.competitionId),
    fixtureId: asStr(d.fixtureId),
    groupName: asStr(d.groupName),
    phase: asStr(d.phase),
    fen: asStr(d.fen, INITIAL_FEN),
    moves: Array.isArray(d.moves) ? d.moves.map(String) : [],
    turn: asStr(d.turn, 'WHITE') === 'BLACK' ? 'BLACK' : 'WHITE',
    status: asStr(d.status, 'WAITING') as OnlineMatch['status'],
    winnerId: asStr(d.winnerId),
    resultReason: asStr(d.resultReason),
    baseSeconds: asNum(d.baseSeconds, 300),
    incrementSeconds: asNum(d.incrementSeconds, 0),
    whiteTimeMs: asNum(d.whiteTimeMs, 300000),
    blackTimeMs: asNum(d.blackTimeMs, 300000),
    drawOfferBy: asStr(d.drawOfferBy),
    lastMoveAtMs: tsToMs(d.lastMoveAt),
    createdAtMs: tsToMs(d.createdAt),
  };
}

function mapFriendship(id: string, d: Record<string, unknown>): FriendshipRecord {
  return {
    id,
    requesterId: asStr(d.requesterId),
    requesterName: asStr(d.requesterName),
    requesterCountry: asStr(d.requesterCountry, 'BR'),
    addresseeId: asStr(d.addresseeId),
    addresseeName: asStr(d.addresseeName),
    addresseeCountry: asStr(d.addresseeCountry, 'BR'),
    participantUids: Array.isArray(d.participantUids) ? d.participantUids.map(String) : [],
    status: asStr(d.status, 'PENDING') as FriendshipRecord['status'],
  };
}

function mapWallet(id: string, d: Record<string, unknown>): WalletAccount {
  return {
    userId: asStr(d.userId, id),
    arenaCoins: asNum(d.arenaCoins, 0),
    totalWinningsCoins: asNum(d.totalWinningsCoins, 0),
    totalWageredCoins: asNum(d.totalWageredCoins, 0),
    betsWon: asNum(d.betsWon, 0),
    betsLost: asNum(d.betsLost, 0),
    payoutMethod: asStr(d.payoutMethod, 'NONE') as PayoutMethod,
    payoutKey: asStr(d.payoutKey),
    accountHolderName: asStr(d.accountHolderName),
    payoutNote: asStr(d.payoutNote),
    reserveCreditAmount: asNum(d.reserveCreditAmount, 0),
    reserveCreditCurrency: asStr(d.reserveCreditCurrency, 'EUR') as WalletAccount['reserveCreditCurrency'],
  };
}

function mapWager(id: string, d: Record<string, unknown>): MatchWager {
  return {
    id,
    creatorId: asStr(d.creatorId),
    creatorName: asStr(d.creatorName),
    creatorCountry: asStr(d.creatorCountry, 'BR'),
    opponentId: asStr(d.opponentId),
    opponentName: asStr(d.opponentName),
    opponentCountry: asStr(d.opponentCountry),
    participantUids: Array.isArray(d.participantUids) ? d.participantUids.map(String) : [],
    visibility: asStr(d.visibility, 'OPEN') === 'PRIVATE' ? 'PRIVATE' : 'OPEN',
    wagerMode: asStr(d.wagerMode, 'DUEL_MATCH') === 'MATCH_SIDE_P2P' ? 'MATCH_SIDE_P2P' : 'DUEL_MATCH',
    matchId: asStr(d.matchId),
    targetLabel: asStr(d.targetLabel, 'Duelo na Arena'),
    creatorPick: asStr(d.creatorPick, 'CREATOR') as MatchWager['creatorPick'],
    opponentPick: asStr(d.opponentPick, 'OPPONENT') as MatchWager['opponentPick'],
    stakeCoins: asNum(d.stakeCoins, 0),
    appFeePercent: asNum(d.appFeePercent, 5),
    status: asStr(d.status, 'OPEN') as MatchWager['status'],
    winnerId: asStr(d.winnerId),
    settledBy: asStr(d.settledBy),
    claimedUids: Array.isArray(d.claimedUids) ? d.claimedUids.map(String) : [],
    createdAtMs: tsToMs(d.createdAt),
  };
}

function mapPayment(id: string, d: Record<string, unknown>): PaymentTransaction {
  return {
    id,
    referenceCode: asStr(d.referenceCode),
    competitionId: asStr(d.competitionId),
    competitionTitle: asStr(d.competitionTitle),
    userId: asStr(d.userId),
    displayName: asStr(d.displayName),
    countryCode: asStr(d.countryCode, 'BR'),
    currency: asStr(d.currency, 'EUR') as PaymentTransaction['currency'],
    amount: asNum(d.amount, 0),
    paymentMethod: asStr(d.paymentMethod, 'STRIPE_CHECKOUT_CARD') as PaymentMethodCode,
    providerId: asStr(d.providerId, 'STRIPE_WEB') as PaymentProviderId,
    status: asStr(d.status, 'PENDING_BACKEND_VALIDATION') as PaymentStatus,
    proofUrl: asStr(d.proofUrl),
    proofFileName: asStr(d.proofFileName),
    proofMimeType: asStr(d.proofMimeType),
    proofSizeBytes: asNum(d.proofSizeBytes, 0),
    proofImageBase64: asStr(d.proofImageBase64),
    externalToken: asStr(d.externalToken),
    targetSlotType: asStr(d.targetSlotType, 'ATIVO') as PaymentTransaction['targetSlotType'],
    reserveRefundGuaranteed: asBool(d.reserveRefundGuaranteed, false),
    walletCredited: asBool(d.walletCredited, false),
    adminNote: asStr(d.adminNote),
    reviewedBy: asStr(d.reviewedBy),
    createdAtMs: tsToMs(d.createdAt),
  };
}

function mapNotification(id: string, d: Record<string, unknown>): LeagueNotification {
  const wp = asNum(d.winnerPlaces, 3);
  return {
    id,
    competitionId: asStr(d.competitionId),
    competitionTitle: asStr(d.competitionTitle),
    userId: asStr(d.userId),
    displayName: asStr(d.displayName),
    countryCode: asStr(d.countryCode, 'BR'),
    countryRank: asNum(d.countryRank, 1),
    playerScore: asNum(d.playerScore, 0),
    eligibilityReason: asStr(d.eligibilityReason),
    status: asStr(d.status, 'PENDING') as LeagueNotification['status'],
    winnerPlaces: wp === 1 ? 1 : wp === 2 ? 2 : 3,
    totalInvestment: asNum(d.totalInvestment, 0),
    startingBalance: asNum(d.startingBalance, 1000),
    prizeCurrency: asStr(d.prizeCurrency, 'EUR') as LeagueNotification['prizeCurrency'],
    entryType: asStr(d.entryType, 'FREE') === 'FIXED_TICKET' ? 'FIXED_TICKET' : 'FREE',
    entryFeeAmount: asNum(d.entryFeeAmount, 0),
    entryFeeCurrency: asStr(d.entryFeeCurrency, 'EUR') as LeagueNotification['entryFeeCurrency'],
    guaranteedPrizePool: asNum(d.guaranteedPrizePool, 0),
    createdAtMs: tsToMs(d.createdAt),
  };
}

function mapPlatformConfig(d: Record<string, unknown>): PlatformConfig {
  return {
    duelFeePercent: asNum(d.duelFeePercent, DEFAULT_PLATFORM_CONFIG.duelFeePercent),
    bronzePriceEur: asNum(d.bronzePriceEur, DEFAULT_PLATFORM_CONFIG.bronzePriceEur),
    bronzeMonthlyCoins: asNum(d.bronzeMonthlyCoins, DEFAULT_PLATFORM_CONFIG.bronzeMonthlyCoins),
    silverPriceEur: asNum(d.silverPriceEur, DEFAULT_PLATFORM_CONFIG.silverPriceEur),
    silverMonthlyCoins: asNum(d.silverMonthlyCoins, DEFAULT_PLATFORM_CONFIG.silverMonthlyCoins),
    goldPriceEur: asNum(d.goldPriceEur, DEFAULT_PLATFORM_CONFIG.goldPriceEur),
    goldMonthlyCoins: asNum(d.goldMonthlyCoins, DEFAULT_PLATFORM_CONFIG.goldMonthlyCoins),
    ibanEnabled: asBool(d.ibanEnabled, false),
    multicaixaExpressEnabled: asBool(d.multicaixaExpressEnabled, false),
    localAccountHolder: asStr(d.localAccountHolder, DEFAULT_PLATFORM_CONFIG.localAccountHolder),
    localBankIban: asStr(d.localBankIban, DEFAULT_PLATFORM_CONFIG.localBankIban),
    localMulticaixaNumber: asStr(d.localMulticaixaNumber, DEFAULT_PLATFORM_CONFIG.localMulticaixaNumber),
    updatedBy: asStr(d.updatedBy),
  };
}

function mapSubscription(id: string, d: Record<string, unknown>): ClubSubscription {
  return {
    userId: asStr(d.userId, id),
    displayName: asStr(d.displayName),
    planId: asStr(d.planId, 'NONE') as ClubSubscription['planId'],
    status: asStr(d.status, 'INACTIVE') as ClubSubscription['status'],
    priceEur: asNum(d.priceEur, 0),
    monthlyCoins: asNum(d.monthlyCoins, 0),
    adFree: asBool(d.adFree, false),
    startedAtMs: asNum(d.startedAtMs, 0),
    expiresAtMs: asNum(d.expiresAtMs, 0),
    lastCoinGrantAtMs: asNum(d.lastCoinGrantAtMs, 0),
    paymentMethod: asStr(d.paymentMethod),
  };
}

function mapPartnerAd(id: string, d: Record<string, unknown>): PartnerAd {
  return {
    id,
    partnerName: asStr(d.partnerName),
    title: asStr(d.title),
    subtitle: asStr(d.subtitle),
    ctaText: asStr(d.ctaText, 'Saiba Mais'),
    targetUrl: asStr(d.targetUrl),
    badgeText: asStr(d.badgeText, 'PARCEIRO'),
    active: asBool(d.active, true),
    displayOrder: asNum(d.displayOrder, 1),
    createdBy: asStr(d.createdBy),
  };
}

function mapLeagueWinner(id: string, d: Record<string, unknown>): LeagueWinnerRecord {
  const rankRaw = asNum(d.rank, 1);
  const rank: 1 | 2 | 3 = rankRaw === 2 ? 2 : rankRaw === 3 ? 3 : 1;
  return {
    userId: asStr(d.userId, id),
    competitionId: asStr(d.competitionId),
    competitionTitle: asStr(d.competitionTitle),
    displayName: asStr(d.displayName),
    rank,
    prizeAmount: asNum(d.prizeAmount, 0),
    prizeCurrency: asStr(d.prizeCurrency, 'EUR') as LeagueWinnerRecord['prizeCurrency'],
    prizeCredited: asBool(d.prizeCredited, false),
  };
}

function mapPlatformRevenue(id: string, d: Record<string, unknown>): PlatformRevenueEntry {
  return {
    id,
    category: asStr(d.category, 'DUEL_FEE') as PlatformRevenueEntry['category'],
    amountCoins: asNum(d.amountCoins, 0),
    amountEurCents: asNum(d.amountEurCents, 0),
    currency: asStr(d.currency, 'EUR') as PlatformRevenueEntry['currency'],
    userId: asStr(d.userId),
    userName: asStr(d.userName),
    referenceId: asStr(d.referenceId),
    description: asStr(d.description),
    createdAtMs: tsToMs(d.createdAt),
  };
}

// --- Real-Time Subscriptions ---

export function observePlayer(
  uid: string,
  onData: (player: PlayerProfile | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'players', uid),
    (snap) => onData(snap.exists() ? mapPlayer(snap.id, snap.data()) : null),
    (err) => onError?.(err)
  );
}

export function observeAllPlayers(
  onData: (players: PlayerProfile[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'players'), where('visibility', '==', 'public'));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => mapPlayer(d.id, d.data()))),
    (err) => onError?.(err)
  );
}

export function observeMonthlyRankings(
  onData: (archives: MonthlyRankingArchive[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'monthlyRankings'),
    (snap) => {
      const list = snap.docs
        .map((d) => mapMonthlyArchive(d.id, d.data()))
        .sort((a, b) => b.monthKey.localeCompare(a.monthKey));
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export function observeCompetitions(
  onData: (comps: Competition[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'competitions'), where('visibility', '==', 'public'));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapCompetition(d.id, d.data()))
        .sort((a, b) => (b.startAtMs || 0) - (a.startAtMs || 0));
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export function observeCompetitionEntries(
  compId: string,
  onData: (entries: CompetitionEntry[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'competitions', compId, 'entries'),
    where('competitionId', '==', compId)
  );
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => mapEntry(d.id, d.data()))),
    (err) => onError?.(err)
  );
}

export function observeCompetitionMessages(
  compId: string,
  onData: (messages: CompetitionMessage[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'competitions', compId, 'messages'),
    where('competitionId', '==', compId)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapMessage(d.id, d.data()))
        .sort((a, b) => a.createdAtMs - b.createdAtMs);
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export function observeCompetitionFixtures(
  compId: string,
  onData: (fixtures: CompetitionFixture[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'competitions', compId, 'fixtures'),
    where('competitionId', '==', compId)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapFixture(d.id, d.data()))
        .sort((a, b) => a.roundNumber - b.roundNumber);
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export function observeMatches(
  uid: string,
  onData: (matches: OnlineMatch[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const openMap = new Map<string, OnlineMatch>();
  const myMap = new Map<string, OnlineMatch>();
  let openReady = false;
  let myReady = false;

  const emit = () => {
    if (!openReady || !myReady) return;
    const merged = new Map<string, OnlineMatch>([...openMap, ...myMap]);
    const list = Array.from(merged.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
    onData(list);
  };

  const u1 = onSnapshot(
    query(collection(db, 'matches'), where('visibility', '==', 'OPEN')),
    (snap) => {
      openMap.clear();
      snap.docs.forEach((d) => openMap.set(d.id, mapMatch(d.id, d.data())));
      openReady = true;
      emit();
    },
    (err) => {
      openReady = true;
      emit();
      onError?.(err);
    }
  );

  const u2 = onSnapshot(
    query(collection(db, 'matches'), where('participantUids', 'array-contains', uid)),
    (snap) => {
      myMap.clear();
      snap.docs.forEach((d) => myMap.set(d.id, mapMatch(d.id, d.data())));
      myReady = true;
      emit();
    },
    (err) => {
      myReady = true;
      emit();
      onError?.(err);
    }
  );

  return () => {
    u1();
    u2();
  };
}

export function observeMatch(
  matchId: string,
  onData: (match: OnlineMatch | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'matches', matchId),
    (snap) => onData(snap.exists() ? mapMatch(snap.id, snap.data()) : null),
    (err) => onError?.(err)
  );
}

export function observeFriendships(
  uid: string,
  onData: (friendships: FriendshipRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'friendships'), where('participantUids', 'array-contains', uid)),
    (snap) => onData(snap.docs.map((d) => mapFriendship(d.id, d.data()))),
    (err) => onError?.(err)
  );
}

export function observeWallet(
  uid: string,
  onData: (wallet: WalletAccount | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'wallets', uid),
    (snap) => onData(snap.exists() ? mapWallet(snap.id, snap.data()) : null),
    (err) => onError?.(err)
  );
}

export function observeWagers(
  uid: string,
  onData: (wagers: MatchWager[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const openMap = new Map<string, MatchWager>();
  const myMap = new Map<string, MatchWager>();

  const emit = () => {
    const merged = new Map<string, MatchWager>([...openMap, ...myMap]);
    const list = Array.from(merged.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
    onData(list);
  };

  const u1 = onSnapshot(
    query(collection(db, 'wagers'), where('visibility', '==', 'OPEN')),
    (snap) => {
      openMap.clear();
      snap.docs.forEach((d) => openMap.set(d.id, mapWager(d.id, d.data())));
      emit();
    },
    (err) => onError?.(err)
  );

  const u2 = onSnapshot(
    query(collection(db, 'wagers'), where('participantUids', 'array-contains', uid)),
    (snap) => {
      myMap.clear();
      snap.docs.forEach((d) => myMap.set(d.id, mapWager(d.id, d.data())));
      emit();
    },
    (err) => onError?.(err)
  );

  return () => {
    u1();
    u2();
  };
}

export function observeMyPayments(
  uid: string,
  onData: (txs: PaymentTransaction[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'paymentTransactions'), where('userId', '==', uid)),
    (snap) => {
      const list = snap.docs
        .map((d) => mapPayment(d.id, d.data()))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export function observeAllPayments(
  onData: (txs: PaymentTransaction[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'paymentTransactions'),
    (snap) => {
      const list = snap.docs
        .map((d) => mapPayment(d.id, d.data()))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export function observeMyNotifications(
  uid: string,
  onData: (notifs: LeagueNotification[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'leagueNotifications'), where('userId', '==', uid)),
    (snap) => {
      const list = snap.docs
        .map((d) => mapNotification(d.id, d.data()))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export function observePlatformConfig(
  onData: (cfg: PlatformConfig) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'platformConfig', 'global'),
    (snap) => onData(snap.exists() ? mapPlatformConfig(snap.data()) : DEFAULT_PLATFORM_CONFIG),
    (err) => onError?.(err)
  );
}

function parseCoinExchangeDoc(data: Record<string, unknown>): CoinExchangeRates {
  const encoded = asStr(data.localAccountHolder, '');
  const getVal = (key: string, fallback: number): number => {
    const m = new RegExp(`${key}:(\\d+(?:\\.\\d+)?)`, 'i').exec(encoded);
    if (!m) return fallback;
    const n = Math.floor(Number(m[1]));
    return Number.isFinite(n) && n >= 1 ? n : fallback;
  };
  return {
    coinsPerEur: getVal('EUR', DEFAULT_COIN_EXCHANGE_RATES.coinsPerEur),
    coinsPerUsd: getVal('USD', DEFAULT_COIN_EXCHANGE_RATES.coinsPerUsd),
    coinsPerBrl: getVal('BRL', DEFAULT_COIN_EXCHANGE_RATES.coinsPerBrl),
    coinsPer1000Aoa: getVal('AOA1K', DEFAULT_COIN_EXCHANGE_RATES.coinsPer1000Aoa),
  };
}

export function observeCoinExchangeRates(
  onData: (rates: CoinExchangeRates) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'platformConfig', 'coin_exchange'),
    (snap) => {
      const rates = snap.exists()
        ? parseCoinExchangeDoc(snap.data())
        : { ...DEFAULT_COIN_EXCHANGE_RATES };
      setDynamicCoinExchangeRates(rates);
      onData(rates);
    },
    (err) => onError?.(err)
  );
}

export function observeContactEmail(
  onData: (email: string) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'platformConfig', 'contact_support'),
    (snap) => {
      const raw = snap.exists() ? asStr(snap.data().localAccountHolder, '').trim() : '';
      const resolved = raw && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw) ? raw : SUPPORT_EMAIL;
      saveCachedContactEmail(resolved);
      onData(resolved);
    },
    (err) => onError?.(err)
  );
}

export function observeSubscription(
  uid: string,
  onData: (sub: ClubSubscription | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'subscriptions', uid),
    (snap) => onData(snap.exists() ? mapSubscription(snap.id, snap.data()) : null),
    (err) => onError?.(err)
  );
}

export function observePartnerAds(
  onData: (ads: PartnerAd[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'partnerAds'),
    (snap) => {
      const list = snap.docs
        .map((d) => mapPartnerAd(d.id, d.data()))
        .sort((a, b) => a.displayOrder - b.displayOrder);
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export function observeLeagueWinners(
  uid: string,
  isAdmin: boolean,
  onData: (winners: LeagueWinnerRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = isAdmin
    ? collection(db, 'leagueWinners')
    : query(collection(db, 'leagueWinners'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => mapLeagueWinner(d.id, d.data()))),
    (err) => onError?.(err)
  );
}

export function observePlatformRevenue(
  onData: (entries: PlatformRevenueEntry[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'platformRevenue'),
    (snap) => {
      const list = snap.docs
        .map((d) => mapPlatformRevenue(d.id, d.data()))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (err) => onError?.(err)
  );
}

// --- Admin Verification ---

export async function checkIsAdmin(uid: string, email: string | null | undefined): Promise<boolean> {
  if (email && BOOTSTRAP_ADMIN_EMAILS.has(email.trim().toLowerCase())) {
    return true;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', safeId(uid)));
    return snap.exists();
  } catch {
    return false;
  }
}

// --- Player Profile & Monthly Rollover ---

export async function createPlayerProfile(params: {
  uid: string;
  displayName: string;
  countryCode: string;
  locality: string;
}): Promise<void> {
  const country = findCountryByCode(params.countryCode);
  const cleanName = params.displayName.trim().slice(0, 24);
  const cleanLocality = params.locality.trim().slice(0, 80) || country.name;
  const month = currentUtcMonthKey();

  await setDoc(doc(db, 'players', params.uid), {
    userId: params.uid,
    displayName: cleanName,
    countryCode: country.code,
    countryName: country.name,
    locality: cleanLocality,
    elo: 1200,
    bestElo: 1200,
    rankingMonth: month,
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
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function updatePlayerProfile(params: {
  uid: string;
  displayName: string;
  locality: string;
}): Promise<void> {
  await updateDoc(doc(db, 'players', params.uid), {
    displayName: params.displayName.trim().slice(0, 24),
    locality: params.locality.trim().slice(0, 80),
    updatedAt: serverTimestamp(),
  });
}

export async function checkAndRolloverMonthlyRanking(
  currentPlayer: PlayerProfile,
  allPlayers: PlayerProfile[]
): Promise<boolean> {
  const currentMonth = currentUtcMonthKey();
  if (currentPlayer.rankingMonth === currentMonth) return false;

  const prevMonth = currentPlayer.rankingMonth || previousUtcMonthKey(currentMonth);
  const archiveRef = doc(db, 'monthlyRankings', prevMonth);
  const existingArchive = await getDoc(archiveRef);

  if (!existingArchive.exists() && allPlayers.length > 0) {
    const candidates = allPlayers.filter(
      (p) => p.rankingMonth === prevMonth || p.worldCupPoints > 0 || p.matchesPlayed > 0
    );
    const ranked = sortMonthlyRanking(candidates);
    const p1 = ranked[0];
    const p2 = ranked[1];
    const p3 = ranked[2];
    try {
      await setDoc(archiveRef, {
        monthKey: prevMonth,
        firstUserId: p1?.userId ?? '',
        firstDisplayName: (p1?.displayName ?? '').slice(0, 40),
        firstCountryCode: p1?.countryCode ?? '',
        firstElo: p1?.elo ?? 0,
        firstPoints: p1?.worldCupPoints ?? 0,
        secondUserId: p2?.userId ?? '',
        secondDisplayName: (p2?.displayName ?? '').slice(0, 40),
        secondCountryCode: p2?.countryCode ?? '',
        secondElo: p2?.elo ?? 0,
        secondPoints: p2?.worldCupPoints ?? 0,
        thirdUserId: p3?.userId ?? '',
        thirdDisplayName: (p3?.displayName ?? '').slice(0, 40),
        thirdCountryCode: p3?.countryCode ?? '',
        thirdElo: p3?.elo ?? 0,
        thirdPoints: p3?.worldCupPoints ?? 0,
        closedBy: currentPlayer.userId,
        closedAtMs: Date.now(),
        createdAt: serverTimestamp(),
      });
    } catch {
      // Another client may have archived simultaneously
    }
  }

  // Award medal if user was top 3 in the closed archive
  const archiveSnap = await getDoc(archiveRef);
  let addFirst = 0;
  let addSecond = 0;
  let addThird = 0;
  const newAwarded = [...currentPlayer.awardedTitleMonths];
  if (archiveSnap.exists() && !newAwarded.includes(prevMonth)) {
    const arch = mapMonthlyArchive(archiveSnap.id, archiveSnap.data());
    if (arch.firstUserId === currentPlayer.userId) addFirst = 1;
    else if (arch.secondUserId === currentPlayer.userId) addSecond = 1;
    else if (arch.thirdUserId === currentPlayer.userId) addThird = 1;
    if (addFirst + addSecond + addThird > 0) {
      newAwarded.push(prevMonth);
    }
  }

  await updateDoc(doc(db, 'players', currentPlayer.userId), {
    rankingMonth: currentMonth,
    worldCupPoints: 0,
    monthlyFirstPlaces: currentPlayer.monthlyFirstPlaces + addFirst,
    monthlySecondPlaces: currentPlayer.monthlySecondPlaces + addSecond,
    monthlyThirdPlaces: currentPlayer.monthlyThirdPlaces + addThird,
    awardedTitleMonths: newAwarded.slice(-120),
    updatedAt: serverTimestamp(),
  });
  return true;
}

export async function reconcilePlayerMonthlyPoints(player: PlayerProfile): Promise<boolean> {
  const maxAllowed = maxValidMonthlyPoints(player);
  if (player.worldCupPoints <= maxAllowed) return false;
  await updateDoc(doc(db, 'players', player.userId), {
    worldCupPoints: maxAllowed,
    updatedAt: serverTimestamp(),
  });
  return true;
}

// --- Wallet & Payout Config ---

export async function ensureWalletInitialized(uid: string): Promise<void> {
  const ref = doc(db, 'wallets', uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, {
      userId: uid,
      arenaCoins: 0,
      totalWinningsCoins: 0,
      totalWageredCoins: 0,
      betsWon: 0,
      betsLost: 0,
      payoutMethod: 'NONE',
      payoutKey: '',
      accountHolderName: '',
      payoutNote: '',
      reserveCreditAmount: 0,
      reserveCreditCurrency: 'EUR',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
}

export async function saveWalletPayoutConfig(params: {
  uid: string;
  payoutMethod: PayoutMethod;
  payoutKey: string;
  accountHolderName: string;
  payoutNote: string;
}): Promise<void> {
  await ensureWalletInitialized(params.uid);
  await updateDoc(doc(db, 'wallets', params.uid), {
    payoutMethod: params.payoutMethod,
    payoutKey: params.payoutKey.trim().slice(0, 120),
    accountHolderName: params.accountHolderName.trim().slice(0, 80),
    payoutNote: params.payoutNote.trim().slice(0, 160),
    updatedAt: serverTimestamp(),
  });
}

// --- Matches ---

export async function createOpenMatch(params: {
  player: PlayerProfile;
  matchType: OnlineMatch['matchType'];
  baseSeconds: number;
  incrementSeconds: number;
  competitionId?: string;
  fixtureId?: string;
  groupName?: string;
  phase?: string;
}): Promise<string> {
  const matchId = newDocId('m');
  const timeMs = params.baseSeconds * 1000;
  await setDoc(doc(db, 'matches', matchId), {
    whiteId: params.player.userId,
    whiteName: params.player.displayName.slice(0, 40),
    whiteCountry: params.player.countryCode.slice(0, 4),
    blackId: '',
    blackName: '',
    blackCountry: '',
    participantUids: [params.player.userId],
    visibility: 'OPEN',
    matchType: params.matchType,
    competitionId: params.competitionId ?? '',
    fixtureId: params.fixtureId ?? '',
    groupName: params.groupName ?? '',
    phase: params.phase ?? '',
    fen: INITIAL_FEN,
    moves: [],
    turn: 'WHITE',
    status: 'WAITING',
    winnerId: '',
    resultReason: '',
    baseSeconds: params.baseSeconds,
    incrementSeconds: params.incrementSeconds,
    whiteTimeMs: timeMs,
    blackTimeMs: timeMs,
    drawOfferBy: '',
    lastMoveAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return matchId;
}

export async function createPrivateFriendMatch(params: {
  creator: PlayerProfile;
  friend: PlayerProfile;
  baseSeconds: number;
  incrementSeconds: number;
}): Promise<string> {
  const matchId = newDocId('pm');
  const timeMs = params.baseSeconds * 1000;
  await setDoc(doc(db, 'matches', matchId), {
    whiteId: params.creator.userId,
    whiteName: params.creator.displayName.slice(0, 40),
    whiteCountry: params.creator.countryCode.slice(0, 4),
    blackId: params.friend.userId,
    blackName: params.friend.displayName.slice(0, 40),
    blackCountry: params.friend.countryCode.slice(0, 4),
    participantUids: [params.creator.userId, params.friend.userId],
    visibility: 'PRIVATE',
    matchType: 'PRIVATE_FRIEND',
    competitionId: '',
    fixtureId: '',
    groupName: '',
    phase: '',
    fen: INITIAL_FEN,
    moves: [],
    turn: 'WHITE',
    status: 'WAITING',
    winnerId: '',
    resultReason: '',
    baseSeconds: params.baseSeconds,
    incrementSeconds: params.incrementSeconds,
    whiteTimeMs: timeMs,
    blackTimeMs: timeMs,
    drawOfferBy: '',
    lastMoveAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return matchId;
}

export async function startFixtureMatch(params: {
  competition: Competition;
  fixture: CompetitionFixture;
}): Promise<string> {
  if (params.fixture.matchId) return params.fixture.matchId;
  const matchId = newDocId('fixm');
  const timeMs = params.competition.baseSeconds * 1000;
  await setDoc(doc(db, 'matches', matchId), {
    whiteId: params.fixture.whiteUserId,
    whiteName: params.fixture.whiteName.slice(0, 40),
    whiteCountry: params.fixture.whiteCountry.slice(0, 4),
    blackId: params.fixture.blackUserId,
    blackName: params.fixture.blackName.slice(0, 40),
    blackCountry: params.fixture.blackCountry.slice(0, 4),
    participantUids: [params.fixture.whiteUserId, params.fixture.blackUserId],
    visibility: 'PRIVATE',
    matchType: 'CHAMPIONSHIP',
    competitionId: params.competition.id,
    fixtureId: params.fixture.id,
    groupName: `Rodada ${params.fixture.roundNumber}`,
    phase: params.competition.phase,
    fen: INITIAL_FEN,
    moves: [],
    turn: 'WHITE',
    status: 'ACTIVE',
    winnerId: '',
    resultReason: '',
    baseSeconds: params.competition.baseSeconds,
    incrementSeconds: params.competition.incrementSeconds,
    whiteTimeMs: timeMs,
    blackTimeMs: timeMs,
    drawOfferBy: '',
    lastMoveAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await updateDoc(doc(db, 'competitions', params.competition.id, 'fixtures', params.fixture.id), {
    matchId,
    status: 'IN_PROGRESS',
    updatedAt: serverTimestamp(),
  });

  return matchId;
}

export async function joinOpenMatch(matchId: string, player: PlayerProfile): Promise<void> {
  const ref = doc(db, 'matches', matchId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('Partida não encontrada.');
    const m = mapMatch(snap.id, snap.data());
    if (m.status !== 'WAITING' || m.blackId) {
      throw new Error('Esta sala já foi ocupada por outro jogador.');
    }
    if (m.whiteId === player.userId) return;
    tx.update(ref, {
      blackId: player.userId,
      blackName: player.displayName.slice(0, 40),
      blackCountry: player.countryCode.slice(0, 4),
      participantUids: [m.whiteId, player.userId],
      status: 'ACTIVE',
      lastMoveAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
}

export async function acceptPrivateMatch(matchId: string): Promise<void> {
  await updateDoc(doc(db, 'matches', matchId), {
    status: 'ACTIVE',
    lastMoveAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function cancelWaitingMatch(matchId: string): Promise<void> {
  await updateDoc(doc(db, 'matches', matchId), {
    status: 'CANCELLED',
    updatedAt: serverTimestamp(),
  });
}

export async function submitOnlineMove(params: {
  matchId: string;
  fen: string;
  moves: string[];
  nextTurn: 'WHITE' | 'BLACK';
  whiteTimeMs: number;
  blackTimeMs: number;
  status: 'ACTIVE' | 'FINISHED';
  winnerId?: string;
  resultReason?: string;
}): Promise<void> {
  await updateDoc(doc(db, 'matches', params.matchId), {
    fen: params.fen,
    moves: params.moves.slice(0, 500),
    turn: params.nextTurn,
    status: params.status,
    winnerId: params.winnerId ?? '',
    resultReason: (params.resultReason ?? '').slice(0, 40),
    whiteTimeMs: Math.max(0, Math.min(3600000, Math.round(params.whiteTimeMs))),
    blackTimeMs: Math.max(0, Math.min(3600000, Math.round(params.blackTimeMs))),
    drawOfferBy: '',
    lastMoveAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function offerDraw(matchId: string, uid: string): Promise<void> {
  await updateDoc(doc(db, 'matches', matchId), {
    drawOfferBy: uid,
    lastMoveAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function respondDraw(match: OnlineMatch, accept: boolean): Promise<void> {
  if (!accept) {
    await updateDoc(doc(db, 'matches', match.id), {
      drawOfferBy: '',
      lastMoveAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return;
  }
  await updateDoc(doc(db, 'matches', match.id), {
    status: 'FINISHED',
    winnerId: 'DRAW',
    resultReason: 'Empate acordado',
    drawOfferBy: '',
    lastMoveAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function resignOnlineMatch(match: OnlineMatch, resigningUid: string): Promise<void> {
  const winnerId = resigningUid === match.whiteId ? match.blackId : match.whiteId;
  await updateDoc(doc(db, 'matches', match.id), {
    status: 'FINISHED',
    winnerId,
    resultReason: 'Abandono',
    drawOfferBy: '',
    lastMoveAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function claimOnlineTimeout(match: OnlineMatch, loserColor: 'WHITE' | 'BLACK'): Promise<void> {
  const winnerId = loserColor === 'WHITE' ? match.blackId : match.whiteId;
  await updateDoc(doc(db, 'matches', match.id), {
    status: 'FINISHED',
    winnerId,
    resultReason: 'Tempo esgotado',
    whiteTimeMs: loserColor === 'WHITE' ? 0 : match.whiteTimeMs,
    blackTimeMs: loserColor === 'BLACK' ? 0 : match.blackTimeMs,
    drawOfferBy: '',
    lastMoveAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function applyMatchResultToPlayer(params: {
  match: OnlineMatch;
  currentPlayer: PlayerProfile;
  opponentProfile?: PlayerProfile;
}): Promise<void> {
  const { match, currentPlayer } = params;
  if (match.status !== 'FINISHED') return;
  const uid = currentPlayer.userId;
  if (uid !== match.whiteId && uid !== match.blackId) return;

  let whiteScore = 0.5;
  if (match.winnerId === match.whiteId) whiteScore = 1;
  else if (match.winnerId === match.blackId) whiteScore = 0;

  const isWin = match.winnerId === uid;
  const isDraw = match.winnerId === 'DRAW' || !match.winnerId;
  const pointsGain = isWin ? POINTS_PER_WIN : isDraw ? POINTS_PER_DRAW : POINTS_PER_LOSS;

  let computedNewElo = currentPlayer.elo;
  const playerRef = doc(db, 'players', uid);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(playerRef);
    if (!snap.exists()) return;
    const latest = mapPlayer(snap.id, snap.data());

    const whiteElo = uid === match.whiteId ? latest.elo : params.opponentProfile?.elo ?? 1200;
    const blackElo = uid === match.blackId ? latest.elo : params.opponentProfile?.elo ?? 1200;
    const { newWhiteElo, newBlackElo } = computeEloUpdate(whiteElo, blackElo, whiteScore);
    const myNewElo = uid === match.whiteId ? newWhiteElo : newBlackElo;
    computedNewElo = myNewElo;

    tx.update(playerRef, {
      elo: myNewElo,
      bestElo: Math.max(latest.bestElo, myNewElo),
      worldCupPoints: latest.worldCupPoints + pointsGain,
      wins: latest.wins + (isWin ? 1 : 0),
      draws: latest.draws + (isDraw ? 1 : 0),
      losses: latest.losses + (!isWin && !isDraw ? 1 : 0),
      matchesPlayed: latest.matchesPlayed + 1,
      updatedAt: serverTimestamp(),
    });
  });

  // Also update competition entry & fixture if linked
  if (match.competitionId) {
    try {
      const compSnap = await getDoc(doc(db, 'competitions', match.competitionId));
      const comp = compSnap.exists() ? mapCompetition(compSnap.id, compSnap.data()) : null;
      const fixRef = match.fixtureId
        ? doc(db, 'competitions', match.competitionId, 'fixtures', match.fixtureId)
        : null;
      const fixSnap = fixRef ? await getDoc(fixRef) : null;
      const roundNumber = fixSnap?.exists() ? asNum(fixSnap.data().roundNumber, 1) : 1;

      const entryRef = doc(db, 'competitions', match.competitionId, 'entries', uid);
      const entrySnap = await getDoc(entryRef);
      if (entrySnap.exists()) {
        const entry = mapEntry(entrySnap.id, entrySnap.data());
        const compPoints = isWin ? POINTS_PER_WIN : isDraw ? POINTS_PER_DRAW : POINTS_PER_LOSS;
        const updates: Record<string, unknown> = {
          points: entry.points + compPoints,
          played: entry.played + 1,
          wins: entry.wins + (isWin ? 1 : 0),
          draws: entry.draws + (isDraw ? 1 : 0),
          losses: entry.losses + (!isWin && !isDraw ? 1 : 0),
          elo: computedNewElo,
          lastChallengeActivityAtMs: Date.now(),
          updatedAt: serverTimestamp(),
        };

        // Coin Survival League: transfer round stake (+stake winner, -stake loser) & auto-eliminate if insufficient
        if (comp && isCoinSurvivalLeague(comp) && !isDraw) {
          const roundStake = getCoinLeagueRoundStake(comp, roundNumber);
          const nextRoundStake = getCoinLeagueRoundStake(comp, roundNumber + 1);
          const nextBalance = isWin
            ? entry.leagueBalance + roundStake
            : Math.max(0, entry.leagueBalance - roundStake);
          updates.leagueBalance = nextBalance;
          if (!isWin && (nextBalance <= 0 || nextBalance < nextRoundStake)) {
            updates.eliminated = true;
            updates.participantStatus = 'ELIMINADO';
            updates.eliminatedReason = 'Sem moedas suficientes para a próxima fase';
          }
        }

        await updateDoc(entryRef, updates);
      }
      if (fixRef && fixSnap?.exists() && fixSnap.data().status !== 'COMPLETED') {
        const resultLabel =
          match.winnerId === match.whiteId
            ? '1 - 0'
            : match.winnerId === match.blackId
            ? '0 - 1'
            : '½ - ½';
        await updateDoc(fixRef, {
          status: 'COMPLETED',
          winnerId: match.winnerId || 'DRAW',
          resultLabel,
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // ignore if user already updated
    }
  }
}

// --- Friendships ---

export function friendshipDocId(uidA: string, uidB: string): string {
  return uidA < uidB ? `${safeId(uidA)}_${safeId(uidB)}` : `${safeId(uidB)}_${safeId(uidA)}`;
}

export async function sendFriendRequest(sender: PlayerProfile, target: PlayerProfile): Promise<void> {
  const id = friendshipDocId(sender.userId, target.userId);
  await setDoc(doc(db, 'friendships', id), {
    requesterId: sender.userId,
    requesterName: sender.displayName.slice(0, 40),
    requesterCountry: sender.countryCode.slice(0, 4),
    addresseeId: target.userId,
    addresseeName: target.displayName.slice(0, 40),
    addresseeCountry: target.countryCode.slice(0, 4),
    participantUids: [sender.userId, target.userId],
    status: 'PENDING',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function respondFriendRequest(
  friendshipId: string,
  status: 'ACCEPTED' | 'DECLINED'
): Promise<void> {
  await updateDoc(doc(db, 'friendships', friendshipId), {
    status,
    updatedAt: serverTimestamp(),
  });
}

export async function removeFriendship(friendshipId: string): Promise<void> {
  await deleteDoc(doc(db, 'friendships', friendshipId));
}

// --- Competitions ---

export async function createCompetition(params: {
  createdBy: string;
  title: string;
  compType: CompetitionType;
  scope: 'GLOBAL' | 'LOCAL';
  countryCode: string;
  countryName: string;
  timeControlLabel: string;
  baseSeconds: number;
  incrementSeconds: number;
  expectedParticipants: number;
  winnerPlaces: 1 | 2 | 3;
  entryType: 'FREE' | 'FIXED_TICKET';
  entryFeeAmount: number;
  entryFeeCurrency: 'AOA' | 'BRL' | 'EUR' | 'USD';
  guaranteedPrizePool: number;
  prizeCurrency: 'AOA' | 'BRL' | 'USD' | 'EUR' | 'FICHAS';
  retentionFeePercent: number;
  scheduleMode: 'FREE_MATCHMAKING' | 'ROUND_ROBIN_2D';
  roundIntervalDays: number;
  requiredSubscriptionPlan: 'NONE' | 'BRONZE' | 'PRATA' | 'OURO';
  prize1st: string;
  prize2nd: string;
  prize3rd: string;
  eligibilityMode: Competition['eligibilityMode'];
  minScoreRequired: number;
  topCountryRankLimit: number;
  startingBalance?: number;
  balanceSource?: 'ADMIN_GRANTED' | 'USER_BALANCE';
  createQualifier?: boolean;
  publishNow?: boolean;
  scheduledStartAtMs?: number;
}): Promise<{ competitionId: string; qualifierId?: string; isDraft: boolean }> {
  const id = newDocId('comp');
  const now = Date.now();
  const durationDays = 30;
  const isDraft = params.publishNow === false;
  const effectiveStartAtMs = isDraft
    ? 0
    : params.scheduledStartAtMs && params.scheduledStartAtMs > 0
    ? params.scheduledStartAtMs
    : now;
  const effectiveEndAtMs =
    effectiveStartAtMs > 0
      ? effectiveStartAtMs + durationDays * 24 * 60 * 60 * 1000
      : now + durationDays * 24 * 60 * 60 * 1000;
  const cleanTitle = params.title.trim().slice(0, 80);
  const retention = Math.max(0, Math.min(50, Math.round(params.retentionFeePercent)));
  const isCoinLeague =
    params.prizeCurrency === 'FICHAS' && params.balanceSource === 'USER_BALANCE';
  const startBal = isCoinLeague
    ? Math.max(40, Math.round(params.startingBalance || 1000))
    : Math.max(0, Math.round(params.startingBalance || 1000));
  const phase1Stake = isCoinLeague ? Math.max(1, Math.round(startBal * 0.25)) : 100;
  const phase2Stake = isCoinLeague ? Math.max(1, startBal - phase1Stake) : 200;
  const feeAmount = isCoinLeague
    ? 0
    : params.entryType === 'FREE'
    ? 0
    : Math.max(0, Math.round(params.entryFeeAmount));
  const effectiveEntryType: 'FREE' | 'FIXED_TICKET' =
    isCoinLeague || feeAmount > 0 ? 'FIXED_TICKET' : 'FREE';
  const sponsorCash = Math.max(0, Math.round(params.guaranteedPrizePool || 0));
  const isWorldCup = params.compType === 'WORLD_CUP';
  const shouldCreateQualifier = isWorldCup && params.createQualifier !== false;
  const normalizedExpected = isWorldCup
    ? normalizeWorldCupSlots(params.expectedParticipants)
    : Math.max(2, Math.round(params.expectedParticipants));
  const topN = shouldCreateQualifier
    ? Math.max(1, Math.min(64, Math.round(params.topCountryRankLimit || computeProportionalTopN(normalizedExpected))))
    : 0;

  let qualifierId: string | undefined;

  if (shouldCreateQualifier) {
    qualifierId = qualifierIdForWorldCup(id);
    const qualTitle = `Qualificação • ${cleanTitle}`.slice(0, 80);
    await setDoc(doc(db, 'competitions', qualifierId), {
      title: qualTitle,
      compType: 'LOCAL_QUALIFIER',
      scope: 'GLOBAL',
      countryCode: '',
      countryName: 'Global',
      phase: 'QUALIFIERS',
      timeControlLabel: params.timeControlLabel.slice(0, 20),
      baseSeconds: Math.max(60, Math.min(3600, params.baseSeconds)),
      incrementSeconds: Math.max(0, Math.min(60, params.incrementSeconds)),
      status: 'OPEN',
      visibility: 'public',
      participantCount: 0,
      activeParticipantCount: 0,
      reserveCount: 0,
      createdBy: params.createdBy,
      winnerMode: 'MULTI_WINNER',
      startingBalance: 1000,
      matchStakeBalance: 100,
      lossPointsPenalty: 0,
      maxInactivityDays: 5,
      startAtMs: effectiveStartAtMs,
      endAtMs: effectiveEndAtMs,
      prize1st: `Top ${topN} por país → Mundial`.slice(0, 80),
      prize2nd: '',
      prize3rd: '',
      prizeCurrency: params.prizeCurrency,
      totalPoolBalance: 0,
      totalInvestment: 0,
      guaranteedPrizePool: 0,
      expectedParticipants: normalizedExpected,
      winnerPlaces: 3,
      phase1StakeBalance: 100,
      phase2StakeBalance: 200,
      sizingMode: 'BY_PLAYERS',
      eligibilityMode: 'OPEN',
      minScoreRequired: 0,
      scoreMetric: 'WORLD_CUP_POINTS',
      topCountryRankLimit: topN,
      eligibleCountryCodes: [],
      balanceSource: 'ADMIN_GRANTED',
      retentionFeePercent: retention,
      entryType: effectiveEntryType,
      entryFeeAmount: feeAmount,
      entryFeeCurrency: params.entryFeeCurrency,
      googlePlayProductId: '',
      localBankIban: '',
      localMulticaixaNumber: '',
      localAccountHolder: '',
      scheduleMode: params.scheduleMode,
      roundIntervalDays: Math.max(1, Math.min(30, params.roundIntervalDays)),
      scheduleGenerated: false,
      totalRounds: 0,
      requiredSubscriptionPlan: params.requiredSubscriptionPlan,
      worldAutoFillFromCountries: true,
      winnerUids: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  await setDoc(doc(db, 'competitions', id), {
    title: cleanTitle,
    compType: params.compType,
    scope: isWorldCup ? 'GLOBAL' : params.scope,
    countryCode: isWorldCup ? '' : params.countryCode.slice(0, 4),
    countryName: isWorldCup ? 'Global' : params.countryName.slice(0, 60),
    phase: 'QUALIFIERS',
    timeControlLabel: params.timeControlLabel.slice(0, 20),
    baseSeconds: Math.max(60, Math.min(3600, params.baseSeconds)),
    incrementSeconds: Math.max(0, Math.min(60, params.incrementSeconds)),
    status: 'OPEN',
    visibility: 'public',
    participantCount: 0,
    activeParticipantCount: 0,
    reserveCount: 0,
    createdBy: params.createdBy,
    winnerMode: params.compType === 'DYNAMIC_30D' ? 'TOP_RANKED_DEADLINE' : 'MULTI_WINNER',
    startingBalance: startBal,
    matchStakeBalance: isCoinLeague ? phase1Stake : 100,
    lossPointsPenalty: 0,
    maxInactivityDays: 5,
    startAtMs: effectiveStartAtMs,
    endAtMs: effectiveEndAtMs,
    prize1st: params.prize1st.trim().slice(0, 80),
    prize2nd: params.prize2nd.trim().slice(0, 80),
    prize3rd: params.prize3rd.trim().slice(0, 80),
    prizeCurrency: params.prizeCurrency,
    totalPoolBalance: sponsorCash,
    totalInvestment: sponsorCash,
    guaranteedPrizePool: sponsorCash,
    expectedParticipants: normalizedExpected,
    winnerPlaces: isWorldCup ? 3 : params.winnerPlaces,
    phase1StakeBalance: phase1Stake,
    phase2StakeBalance: phase2Stake,
    sizingMode: 'BY_PLAYERS',
    eligibilityMode: shouldCreateQualifier ? 'TOP_COUNTRY' : params.eligibilityMode,
    minScoreRequired: params.minScoreRequired,
    scoreMetric: 'WORLD_CUP_POINTS',
    topCountryRankLimit: topN,
    eligibleCountryCodes: [],
    balanceSource: isCoinLeague ? 'USER_BALANCE' : 'ADMIN_GRANTED',
    retentionFeePercent: retention,
    entryType: effectiveEntryType,
    entryFeeAmount: feeAmount,
    entryFeeCurrency: params.entryFeeCurrency,
    googlePlayProductId: '',
    localBankIban: '',
    localMulticaixaNumber: '',
    localAccountHolder: '',
    scheduleMode: params.scheduleMode,
    roundIntervalDays: Math.max(1, Math.min(30, params.roundIntervalDays)),
    scheduleGenerated: false,
    totalRounds: 0,
    requiredSubscriptionPlan: params.requiredSubscriptionPlan,
    worldAutoFillFromCountries: shouldCreateQualifier,
    winnerUids: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return { competitionId: id, qualifierId, isDraft };
}

export async function updateCompetition(params: {
  competition: Competition;
  linkedPartner?: Competition | null;
  title: string;
  timeControlLabel: string;
  baseSeconds: number;
  incrementSeconds: number;
  expectedParticipants: number;
  winnerPlaces: 1 | 2 | 3;
  entryType: 'FREE' | 'FIXED_TICKET';
  entryFeeAmount: number;
  entryFeeCurrency: 'AOA' | 'BRL' | 'EUR' | 'USD';
  guaranteedPrizePool: number;
  prizeCurrency: 'AOA' | 'BRL' | 'USD' | 'EUR' | 'FICHAS';
  retentionFeePercent: number;
  roundIntervalDays: number;
  requiredSubscriptionPlan: 'NONE' | 'BRONZE' | 'PRATA' | 'OURO';
  prize1st: string;
  prize2nd: string;
  prize3rd: string;
  topCountryRankLimit: number;
  startingBalance?: number;
  startAtMs: number;
}): Promise<void> {
  const { competition, linkedPartner } = params;
  const isWorldCup = competition.compType === 'WORLD_CUP';
  const isCoinLeague = isCoinSurvivalLeague(competition);
  const cleanTitle = params.title.trim().slice(0, 80);
  const retention = Math.max(0, Math.min(50, Math.round(params.retentionFeePercent)));
  const startBal = isCoinLeague
    ? Math.max(40, Math.round(params.startingBalance || competition.startingBalance || 1000))
    : competition.startingBalance || 1000;
  const phase1Stake = isCoinLeague
    ? Math.max(1, Math.round(startBal * 0.25))
    : competition.phase1StakeBalance || 100;
  const phase2Stake = isCoinLeague
    ? Math.max(1, startBal - phase1Stake)
    : competition.phase2StakeBalance || 200;
  const feeAmount = isCoinLeague
    ? 0
    : params.entryType === 'FREE'
    ? 0
    : Math.max(0, Math.round(params.entryFeeAmount));
  const effectiveEntryType: 'FREE' | 'FIXED_TICKET' =
    isCoinLeague || feeAmount > 0 ? 'FIXED_TICKET' : 'FREE';
  const sponsorCash = Math.max(0, Math.round(params.guaranteedPrizePool || 0));
  const normalizedExpected = isWorldCup
    ? normalizeWorldCupSlots(params.expectedParticipants)
    : Math.max(2, Math.round(params.expectedParticipants));
  const topN = isWorldCup
    ? linkedPartner
      ? Math.max(1, Math.min(64, Math.round(params.topCountryRankLimit || computeProportionalTopN(normalizedExpected))))
      : 0
    : Math.max(0, Math.round(params.topCountryRankLimit || 0));
  const startAtMs = Math.max(0, Math.round(params.startAtMs || 0));
  const endAtMs =
    startAtMs > 0
      ? startAtMs + 30 * 24 * 60 * 60 * 1000
      : competition.endAtMs || Date.now() + 30 * 24 * 60 * 60 * 1000;

  const batch = writeBatch(db);
  batch.update(doc(db, 'competitions', competition.id), {
    title: cleanTitle,
    timeControlLabel: params.timeControlLabel.slice(0, 20),
    baseSeconds: Math.max(60, Math.min(3600, params.baseSeconds)),
    incrementSeconds: Math.max(0, Math.min(60, params.incrementSeconds)),
    expectedParticipants: normalizedExpected,
    winnerPlaces: isWorldCup ? 3 : params.winnerPlaces,
    startingBalance: startBal,
    phase1StakeBalance: phase1Stake,
    phase2StakeBalance: phase2Stake,
    matchStakeBalance: isCoinLeague ? phase1Stake : competition.matchStakeBalance || 100,
    entryType: effectiveEntryType,
    entryFeeAmount: feeAmount,
    entryFeeCurrency: params.entryFeeCurrency,
    guaranteedPrizePool: sponsorCash,
    prizeCurrency: isCoinLeague ? 'FICHAS' : params.prizeCurrency,
    retentionFeePercent: retention,
    roundIntervalDays: Math.max(1, Math.min(30, Math.round(params.roundIntervalDays || 2))),
    requiredSubscriptionPlan: params.requiredSubscriptionPlan,
    prize1st: params.prize1st.trim().slice(0, 80),
    prize2nd: params.prize2nd.trim().slice(0, 80),
    prize3rd: params.prize3rd.trim().slice(0, 80),
    topCountryRankLimit: topN,
    startAtMs,
    endAtMs,
    updatedAt: serverTimestamp(),
  });

  if (isWorldCup && linkedPartner) {
    batch.update(doc(db, 'competitions', linkedPartner.id), {
      title: `Qualificação • ${cleanTitle}`.slice(0, 80),
      timeControlLabel: params.timeControlLabel.slice(0, 20),
      baseSeconds: Math.max(60, Math.min(3600, params.baseSeconds)),
      incrementSeconds: Math.max(0, Math.min(60, params.incrementSeconds)),
      expectedParticipants: normalizedExpected,
      entryType: effectiveEntryType,
      entryFeeAmount: feeAmount,
      entryFeeCurrency: params.entryFeeCurrency,
      prizeCurrency: params.prizeCurrency,
      retentionFeePercent: retention,
      roundIntervalDays: Math.max(1, Math.min(30, Math.round(params.roundIntervalDays || 2))),
      requiredSubscriptionPlan: params.requiredSubscriptionPlan,
      topCountryRankLimit: topN,
      prize1st: `Top ${topN} por país → Mundial`.slice(0, 80),
      startAtMs,
      endAtMs,
      updatedAt: serverTimestamp(),
    });
  }

  await batch.commit();
}

export async function publishOrScheduleCompetition(
  competition: Competition,
  startAtMs: number,
  linkedPartner?: Competition | null
): Promise<void> {
  const cleanStart = Math.max(0, Math.round(startAtMs));
  const endAtMs =
    cleanStart > 0
      ? cleanStart + 30 * 24 * 60 * 60 * 1000
      : competition.endAtMs || Date.now() + 30 * 24 * 60 * 60 * 1000;

  const batch = writeBatch(db);
  batch.update(doc(db, 'competitions', competition.id), {
    startAtMs: cleanStart,
    endAtMs,
    updatedAt: serverTimestamp(),
  });
  if (linkedPartner && linkedPartner.status === 'OPEN') {
    batch.update(doc(db, 'competitions', linkedPartner.id), {
      startAtMs: cleanStart,
      endAtMs,
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
}

export async function joinCompetition(params: {
  competition: Competition;
  player: PlayerProfile;
  slotType?: 'ATIVO' | 'RESERVA';
  paymentTransactionId?: string;
  entryPaymentStatus?: CompetitionEntry['entryPaymentStatus'];
}): Promise<void> {
  const { competition, player } = params;
  const compRef = doc(db, 'competitions', competition.id);
  const entryRef = doc(db, 'competitions', competition.id, 'entries', player.userId);

  await runTransaction(db, async (tx) => {
    const existingEntry = await tx.get(entryRef);
    if (existingEntry.exists()) return;

    const compSnap = await tx.get(compRef);
    if (!compSnap.exists()) throw new Error('Competição não encontrada.');
    const compData = mapCompetition(compSnap.id, compSnap.data());

    const activeCount = compData.activeParticipantCount;
    const isWorldCupQual =
      worldCupIdFromQualifier(compData.id) !== null ||
      (compData.compType === 'LOCAL_QUALIFIER' &&
        compData.scope === 'GLOBAL' &&
        compData.worldAutoFillFromCountries);
    const isFull =
      !isWorldCupQual &&
      compData.expectedParticipants > 0 &&
      activeCount >= compData.expectedParticipants;
    const slot: 'ATIVO' | 'RESERVA' = isWorldCupQual
      ? 'ATIVO'
      : params.slotType ?? (isFull ? 'RESERVA' : 'ATIVO');

    tx.set(entryRef, {
      competitionId: competition.id,
      userId: player.userId,
      displayName: player.displayName.slice(0, 40),
      countryCode: player.countryCode.slice(0, 4),
      countryName: player.countryName.slice(0, 60),
      locality: player.locality.slice(0, 80),
      groupName: isWorldCupQual ? (player.countryName || player.countryCode).slice(0, 30) : 'Grupo A',
      points: 0,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      elo: player.elo,
      qualified: false,
      leagueBalance: compData.startingBalance || 1000,
      eliminated: false,
      eliminatedReason: '',
      lastChallengeActivityAtMs: Date.now(),
      winnerRank: 0,
      participantStatus: slot,
      reserveOrder: slot === 'RESERVA' ? compData.reserveCount + 1 : 0,
      woCount: 0,
      eligibilityReason: 'Inscrito via Web',
      paymentTransactionId: params.paymentTransactionId ?? '',
      entryPaymentStatus: params.entryPaymentStatus ?? 'FREE',
      reserveRefundGuaranteed: slot === 'RESERVA',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    tx.update(compRef, {
      participantCount: compData.participantCount + 1,
      activeParticipantCount: slot === 'ATIVO' ? compData.activeParticipantCount + 1 : compData.activeParticipantCount,
      reserveCount: slot === 'RESERVA' ? compData.reserveCount + 1 : compData.reserveCount,
      updatedAt: serverTimestamp(),
    });
  });
}

export async function generateNextCoinLeagueRound(
  competition: Competition,
  entries: CompetitionEntry[],
  customWindowStartMs?: number
): Promise<{
  fixturesCreated: number;
  roundNumber: number;
  stakeCoins: number;
  disqualifiedCount: number;
}> {
  const nextRound = Math.max(1, (competition.totalRounds || 0) + 1);
  const plan = buildCoinLeagueRoundSchedule({
    competition,
    entries,
    roundNumber: nextRound,
    windowStartMs: customWindowStartMs ?? Date.now(),
  });

  const batch = writeBatch(db);

  for (const dqUid of plan.disqualifiedIds) {
    batch.update(doc(db, 'competitions', competition.id, 'entries', dqUid), {
      eliminated: true,
      participantStatus: 'ELIMINADO',
      eliminatedReason: `Sem ${plan.stakeCoins} moedas p/ Rodada ${nextRound}`.slice(0, 40),
      updatedAt: serverTimestamp(),
    });
  }

  for (const f of plan.fixtures) {
    const fRef = doc(db, 'competitions', competition.id, 'fixtures', newDocId('coinfix'));
    batch.set(fRef, {
      ...f,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.update(doc(db, 'competitions', competition.id), {
    phase: nextRound === 1 ? 'GROUP_STAGE' : 'QUARTER_FINALS',
    status: 'IN_PROGRESS',
    scheduleGenerated: true,
    totalRounds: nextRound,
    matchStakeBalance: plan.stakeCoins,
    updatedAt: serverTimestamp(),
  });

  await batch.commit();
  return {
    fixturesCreated: plan.fixtures.length,
    roundNumber: nextRound,
    stakeCoins: plan.stakeCoins,
    disqualifiedCount: plan.disqualifiedIds.length,
  };
}

/**
 * 100% Firestore-rules-compliant check-in / presence system for mandatory scheduled matches:
 * - First player to arrive creates a PRIVATE WAITING match as whiteId and marks PRESENT_W / PRESENT_B.
 * - Second player arriving within 10 minutes accepts the match (WAITING -> ACTIVE) and starts play.
 */
export async function checkInCoinLeagueFixture(params: {
  competition: Competition;
  fixture: CompetitionFixture;
  currentPlayer: PlayerProfile;
}): Promise<{ matchId: string; started: boolean }> {
  const { competition, fixture, currentPlayer } = params;
  const uid = currentPlayer.userId;
  const isWhiteSlot = fixture.whiteUserId === uid;
  const isBlackSlot = fixture.blackUserId === uid;
  if (!isWhiteSlot && !isBlackSlot) {
    throw new Error('Apenas os dois jogadores deste confronto podem confirmar presença.');
  }

  const fixRef = doc(db, 'competitions', competition.id, 'fixtures', fixture.id);
  const latestFixSnap = await getDoc(fixRef);
  const latestFix = latestFixSnap.exists()
    ? mapFixture(latestFixSnap.id, latestFixSnap.data())
    : fixture;

  if (latestFix.status === 'COMPLETED') {
    throw new Error('Este confronto já foi encerrado.');
  }

  // Case 1: Opponent already checked in and created a WAITING match
  if (latestFix.matchId) {
    const mRef = doc(db, 'matches', latestFix.matchId);
    const mSnap = await getDoc(mRef);
    if (mSnap.exists()) {
      const m = mapMatch(mSnap.id, mSnap.data());
      if (m.status === 'WAITING' && m.blackId === uid) {
        await acceptPrivateMatch(m.id);
        await updateDoc(fixRef, {
          status: 'IN_PROGRESS',
          resultLabel: 'Em jogo',
          updatedAt: serverTimestamp(),
        });
        return { matchId: m.id, started: true };
      }
      return { matchId: m.id, started: m.status === 'ACTIVE' };
    }
  }

  // Case 2: First player to arrive -> create WAITING private match with self as whiteId (required by rules)
  const oppUid = isWhiteSlot ? latestFix.blackUserId : latestFix.whiteUserId;
  const oppName = isWhiteSlot ? latestFix.blackName : latestFix.whiteName;
  const oppCountry = isWhiteSlot ? latestFix.blackCountry : latestFix.whiteCountry;
  const matchId = newDocId('fixm');
  const timeMs = competition.baseSeconds * 1000;

  await setDoc(doc(db, 'matches', matchId), {
    whiteId: uid,
    whiteName: currentPlayer.displayName.slice(0, 40),
    whiteCountry: currentPlayer.countryCode.slice(0, 4),
    blackId: oppUid,
    blackName: oppName.slice(0, 40),
    blackCountry: oppCountry.slice(0, 4),
    participantUids: [uid, oppUid],
    visibility: 'PRIVATE',
    matchType: 'CHAMPIONSHIP',
    competitionId: competition.id,
    fixtureId: latestFix.id,
    groupName: `Rodada ${latestFix.roundNumber}`,
    phase: competition.phase,
    fen: INITIAL_FEN,
    moves: [],
    turn: 'WHITE',
    status: 'WAITING',
    winnerId: '',
    resultReason: '',
    baseSeconds: competition.baseSeconds,
    incrementSeconds: competition.incrementSeconds,
    whiteTimeMs: timeMs,
    blackTimeMs: timeMs,
    drawOfferBy: '',
    lastMoveAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await updateDoc(fixRef, {
    matchId,
    status: 'IN_PROGRESS',
    resultLabel: isWhiteSlot ? 'PRESENT_W' : 'PRESENT_B',
    updatedAt: serverTimestamp(),
  });

  return { matchId, started: false };
}

/**
 * Resolves a Coin Survival League fixture after the 10-minute wait window has expired:
 * - Single presence (PRESENT_W or PRESENT_B): present player wins by W.O. (+stake), absent loses (-stake).
 * - Double absence (neither checked in): BOTH players lose (-stake) and fixture is marked DOUBLE_WO.
 */
export async function resolveExpiredCoinFixtureWO(params: {
  competition: Competition;
  fixture: CompetitionFixture;
  actingUserId: string;
  isAdmin: boolean;
}): Promise<{ outcome: 'SINGLE_WO' | 'DOUBLE_WO'; message: string }> {
  const { competition, fixture, actingUserId, isAdmin } = params;
  const deadline = fixture.scheduledAtMs + COIN_LEAGUE_WAIT_MS;
  if (Date.now() < deadline) {
    throw new Error('O tempo de espera de 10 minutos ainda não terminou.');
  }

  const fixRef = doc(db, 'competitions', competition.id, 'fixtures', fixture.id);
  const fixSnap = await getDoc(fixRef);
  if (!fixSnap.exists()) throw new Error('Confronto não encontrado.');
  const latest = mapFixture(fixSnap.id, fixSnap.data());
  if (latest.status === 'COMPLETED') {
    return { outcome: latest.winnerId === 'DOUBLE_WO' ? 'DOUBLE_WO' : 'SINGLE_WO', message: 'Confronto já resolvido.' };
  }

  const stake = getCoinLeagueRoundStake(competition, latest.roundNumber);
  const nextStake = getCoinLeagueRoundStake(competition, latest.roundNumber + 1);
  const presentW = latest.resultLabel === 'PRESENT_W';
  const presentB = latest.resultLabel === 'PRESENT_B';

  if (latest.matchId && (presentW || presentB)) {
    await cancelWaitingMatch(latest.matchId).catch(() => undefined);
  }

  const applyEntryDelta = async (
    targetUid: string,
    deltaCoins: number,
    isWin: boolean,
    isWoLoss: boolean
  ) => {
    if (!isAdmin && actingUserId !== targetUid) return;
    const eRef = doc(db, 'competitions', competition.id, 'entries', targetUid);
    const eSnap = await getDoc(eRef);
    if (!eSnap.exists()) return;
    const e = mapEntry(eSnap.id, eSnap.data());
    const nextBal = Math.max(0, e.leagueBalance + deltaCoins);
    const outOfCoins = !isWin && (nextBal <= 0 || nextBal < nextStake);

    const payload: Record<string, unknown> = {
      leagueBalance: nextBal,
      played: e.played + 1,
      wins: e.wins + (isWin ? 1 : 0),
      losses: e.losses + (isWin ? 0 : 1),
      points: e.points + (isWin ? POINTS_PER_WIN : 0),
      lastChallengeActivityAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    };
    if (isAdmin && isWoLoss) {
      payload.woCount = e.woCount + 1;
    }
    if (outOfCoins) {
      payload.eliminated = true;
      payload.participantStatus = isWoLoss ? 'DESCLASSIFICADO_WO' : 'ELIMINADO';
      payload.eliminatedReason = isWoLoss
        ? 'W.O. 10 min • Sem moedas'
        : 'Sem moedas suficientes';
    }
    await updateDoc(eRef, payload);
  };

  if (presentW || presentB) {
    const winnerUid = presentW ? latest.whiteUserId : latest.blackUserId;
    const loserUid = presentW ? latest.blackUserId : latest.whiteUserId;

    await updateDoc(fixRef, {
      status: 'COMPLETED',
      winnerId: winnerUid,
      resultLabel: 'W.O. (10 min)',
      updatedAt: serverTimestamp(),
    });

    await applyEntryDelta(winnerUid, +stake, true, false);
    await applyEntryDelta(loserUid, -stake, false, true);

    return {
      outcome: 'SINGLE_WO',
      message: `Vitória por W.O. (10 min) confirmada! +${stake} moedas para o jogador presente.`,
    };
  }

  // Neither player appeared within 10 minutes -> DOUBLE W.O. (both lose coins!)
  await updateDoc(fixRef, {
    status: 'COMPLETED',
    winnerId: 'DOUBLE_WO',
    resultLabel: 'W.O. Duplo (-moedas)',
    updatedAt: serverTimestamp(),
  });

  await applyEntryDelta(latest.whiteUserId, -stake, false, true);
  await applyEntryDelta(latest.blackUserId, -stake, false, true);

  return {
    outcome: 'DOUBLE_WO',
    message: `W.O. Duplo: nenhum jogador compareceu nos 10 minutos. Ambos perderam ${stake} moedas.`,
  };
}

/**
 * Credits a surviving player's remaining Coin Survival League coins into their Wallet
 * once the 1-month league is FINISHED, deducting the admin app fee (`retentionFeePercent`).
 * Guarded atomically via `eliminatedReason = 'PAYOUT:<net>'` so it can never be claimed twice.
 */
export async function claimCoinLeagueFinalPayout(params: {
  competition: Competition;
  userId: string;
}): Promise<{ claimed: boolean; netCoins: number; appFeeCoins: number }> {
  const { competition, userId } = params;
  if (competition.status !== 'FINISHED' || !isCoinSurvivalLeague(competition)) {
    return { claimed: false, netCoins: 0, appFeeCoins: 0 };
  }

  const entryRef = doc(db, 'competitions', competition.id, 'entries', userId);
  const walletRef = doc(db, 'wallets', userId);
  let netCoins = 0;
  let appFeeCoins = 0;
  let claimed = false;

  await ensureWalletInitialized(userId);

  await runTransaction(db, async (tx) => {
    const eSnap = await tx.get(entryRef);
    if (!eSnap.exists()) return;
    const entry = mapEntry(eSnap.id, eSnap.data());
    if (entry.eliminated || entry.leagueBalance <= 0 || hasCoinLeaguePayoutBeenClaimed(entry)) {
      return;
    }
    const wSnap = await tx.get(walletRef);
    if (!wSnap.exists()) return;

    const payout = computeCoinLeagueFinalPayout(
      entry.leagueBalance,
      competition.retentionFeePercent
    );
    netCoins = payout.netWalletCoins;
    appFeeCoins = payout.appFeeCoins;

    const curCoins = asNum(wSnap.data().arenaCoins, 0);
    const curWin = asNum(wSnap.data().totalWinningsCoins, 0);

    tx.update(walletRef, {
      arenaCoins: curCoins + netCoins,
      totalWinningsCoins: curWin + netCoins,
      updatedAt: serverTimestamp(),
    });
    tx.update(entryRef, {
      leagueBalance: 0,
      eliminatedReason: `PAYOUT:${netCoins}`.slice(0, 40),
      updatedAt: serverTimestamp(),
    });
    claimed = true;
  });

  return { claimed, netCoins, appFeeCoins };
}

export async function generateWorldCupGroupsAndFixtures(
  competition: Competition,
  entries: CompetitionEntry[],
  customStartAtMs?: number
): Promise<{ fixturesCreated: number; isCountryQualifier: boolean; totalRounds: number }> {
  if (isCoinSurvivalLeague(competition)) {
    const res = await generateNextCoinLeagueRound(competition, entries, customStartAtMs);
    return {
      fixturesCreated: res.fixturesCreated,
      isCountryQualifier: false,
      totalRounds: res.roundNumber,
    };
  }

  const isCountryQualifier =
    worldCupIdFromQualifier(competition.id) !== null ||
    (competition.compType === 'LOCAL_QUALIFIER' &&
      competition.scope === 'GLOBAL' &&
      competition.worldAutoFillFromCountries);

  const baseStart =
    customStartAtMs && customStartAtMs > 0
      ? customStartAtMs
      : competition.startAtMs > 0
      ? competition.startAtMs
      : Date.now();
  const intervalDays = competition.roundIntervalDays || 2;

  const plan = isCountryQualifier
    ? generateCountryQualifierPlan(competition.id, entries, intervalDays, baseStart)
    : generateGroupStagePlan(competition.id, entries, intervalDays, baseStart);

  const batch = writeBatch(db);

  for (const e of plan.updatedEntries) {
    batch.update(doc(db, 'competitions', competition.id, 'entries', e.userId), {
      groupName: e.groupName,
      updatedAt: serverTimestamp(),
    });
  }

  for (const f of plan.fixtures) {
    const fRef = doc(db, 'competitions', competition.id, 'fixtures', newDocId('fix'));
    batch.set(fRef, {
      ...f,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.update(doc(db, 'competitions', competition.id), {
    phase: isCountryQualifier ? 'QUALIFIERS' : 'GROUP_STAGE',
    status: 'IN_PROGRESS',
    scheduleGenerated: true,
    totalRounds: plan.totalRounds,
    updatedAt: serverTimestamp(),
  });

  await batch.commit();
  return {
    fixturesCreated: plan.fixtures.length,
    isCountryQualifier,
    totalRounds: plan.totalRounds,
  };
}

export async function advanceWorldCupKnockout(
  competition: Competition,
  entries: CompetitionEntry[]
): Promise<void> {
  const existingFixtures = await fetchFixturesOnce(competition.id);
  const tbdFixtures = existingFixtures
    .filter((f) => isPlaceholderUserId(f.whiteUserId) || isPlaceholderUserId(f.blackUserId))
    .sort((a, b) => a.roundNumber - b.roundNumber);

  const plan = generateKnockoutNextRound(
    competition.id,
    entries,
    competition.phase,
    competition.roundIntervalDays || 2
  );
  const batch = writeBatch(db);

  if (tbdFixtures.length > 0) {
    const nextRoundNum = tbdFixtures[0].roundNumber;
    const roundSlots = tbdFixtures.filter((f) => f.roundNumber === nextRoundNum);

    // Replace TBD placeholders for this round with real qualified pairings, preserving scheduled dates
    roundSlots.forEach((slot, idx) => {
      const pairing = plan.fixtures[idx];
      if (!pairing) return;
      batch.delete(doc(db, 'competitions', competition.id, 'fixtures', slot.id));
      batch.set(doc(db, 'competitions', competition.id, 'fixtures', newDocId('ko')), {
        ...pairing,
        roundNumber: slot.roundNumber,
        scheduledAtMs: slot.scheduledAtMs,
        dueAtMs: slot.dueAtMs,
        resultLabel: slot.resultLabel || pairing.resultLabel,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  } else {
    for (const f of plan.fixtures) {
      const fRef = doc(db, 'competitions', competition.id, 'fixtures', newDocId('ko'));
      batch.set(fRef, {
        ...f,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  for (const q of plan.qualifiers) {
    batch.update(doc(db, 'competitions', competition.id, 'entries', q.userId), {
      qualified: true,
      updatedAt: serverTimestamp(),
    });
  }

  batch.update(doc(db, 'competitions', competition.id), {
    phase: plan.nextPhase,
    status: 'IN_PROGRESS',
    updatedAt: serverTimestamp(),
  });

  await batch.commit();
}

export async function extendDynamicLeague30Days(competition: Competition): Promise<void> {
  const baseEnd = Math.max(Date.now(), competition.endAtMs || Date.now());
  await updateDoc(doc(db, 'competitions', competition.id), {
    endAtMs: baseEnd + 30 * 24 * 60 * 60 * 1000,
    updatedAt: serverTimestamp(),
  });
}

export async function promoteTopNPerCountryToWorldCup(
  qualifier: Competition,
  worldCup: Competition
): Promise<{ qualifiedCount: number; countriesCount: number; netPrizePool: number }> {
  const qualEntries = await fetchEntriesOnce(qualifier.id);
  const eligible = qualEntries.filter(
    (e) => !e.eliminated && e.participantStatus !== 'DESCLASSIFICADO_WO'
  );
  if (eligible.length === 0) {
    throw new Error('Nenhum participante inscrito na Qualificação ainda.');
  }

  const byCountry = new Map<string, CompetitionEntry[]>();
  for (const e of eligible) {
    const code = (e.countryCode || 'XX').toUpperCase();
    const list = byCountry.get(code) ?? [];
    list.push(e);
    byCountry.set(code, list);
  }

  // Proportional Top-N per country relative to World Cup slots & participating countries
  const targetSlots = Math.max(2, worldCup.expectedParticipants || 32);
  const countriesCount = Math.max(1, byCountry.size);
  const proportionalPerCountry = Math.max(1, Math.floor(targetSlots / countriesCount));
  const configuredTopN = Math.max(
    1,
    qualifier.topCountryRankLimit || worldCup.topCountryRankLimit || computeProportionalTopN(targetSlots)
  );
  const effectiveTopN = Math.max(1, Math.min(targetSlots, Math.max(configuredTopN, proportionalPerCountry)));

  const qualifiers: Array<{ entry: CompetitionEntry; countryRank: number }> = [];
  const reservesPool: Array<{ entry: CompetitionEntry; countryRank: number }> = [];
  for (const [, list] of byCountry.entries()) {
    list.sort(
      (a, b) =>
        b.points - a.points ||
        b.wins - a.wins ||
        b.elo - a.elo ||
        a.displayName.localeCompare(b.displayName)
    );
    const take = Math.min(proportionalPerCountry, effectiveTopN);
    list.slice(0, take).forEach((entry, idx) => {
      qualifiers.push({ entry, countryRank: idx + 1 });
    });
    list.slice(take, effectiveTopN).forEach((entry, idx) => {
      reservesPool.push({ entry, countryRank: take + idx + 1 });
    });
  }

  // Fill remaining slots up to targetSlots by best overall ranking across countries
  if (qualifiers.length < targetSlots && reservesPool.length > 0) {
    reservesPool.sort(
      (a, b) =>
        b.entry.points - a.entry.points ||
        b.entry.wins - a.entry.wins ||
        b.entry.elo - a.entry.elo
    );
    const needed = targetSlots - qualifiers.length;
    qualifiers.push(...reservesPool.slice(0, needed));
  }
  const finalQualifiers = qualifiers.slice(0, targetSlots);

  const existingWcEntries = await fetchEntriesOnce(worldCup.id);
  const existingWcUids = new Set(existingWcEntries.map((e) => e.userId));
  let newlyAdded = 0;

  const batch = writeBatch(db);

  for (const { entry, countryRank } of finalQualifiers) {
    batch.update(doc(db, 'competitions', qualifier.id, 'entries', entry.userId), {
      qualified: true,
      updatedAt: serverTimestamp(),
    });

    if (!existingWcUids.has(entry.userId)) {
      newlyAdded += 1;
      batch.set(doc(db, 'competitions', worldCup.id, 'entries', entry.userId), {
        competitionId: worldCup.id,
        userId: entry.userId,
        displayName: entry.displayName.slice(0, 40),
        countryCode: (entry.countryCode || 'BR').slice(0, 4),
        countryName: (entry.countryName || 'Brasil').slice(0, 60),
        locality: (entry.locality || 'Mundo').slice(0, 80),
        groupName: 'Grupo A',
        points: 0,
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        elo: entry.elo,
        qualified: true,
        leagueBalance: worldCup.startingBalance || 1000,
        eliminated: false,
        eliminatedReason: '',
        lastChallengeActivityAtMs: Date.now(),
        winnerRank: 0,
        participantStatus: 'ATIVO',
        reserveOrder: 0,
        woCount: 0,
        eligibilityReason: `Classificado #${countryRank} de ${entry.countryCode} na Qualificação`.slice(0, 120),
        paymentTransactionId: entry.paymentTransactionId || '',
        entryPaymentStatus: qualifier.entryFeeAmount > 0 ? 'PAID' : 'FREE',
        reserveRefundGuaranteed: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  const metrics = calculateDynamicLeagueMetrics(worldCup, qualEntries.length, Date.now(), qualifier);
  const finalWcCount = existingWcEntries.length + newlyAdded;

  batch.update(doc(db, 'competitions', worldCup.id), {
    participantCount: finalWcCount,
    activeParticipantCount: finalWcCount,
    totalPoolBalance: metrics.netPrizePool,
    phase: 'GROUP_STAGE',
    status: 'IN_PROGRESS',
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'competitions', qualifier.id), {
    status: 'FINISHED',
    updatedAt: serverTimestamp(),
  });

  await batch.commit();

  return {
    qualifiedCount: finalQualifiers.length,
    countriesCount: byCountry.size,
    netPrizePool: metrics.netPrizePool,
  };
}

export async function adminFinishCompetitionAndAward(
  competition: Competition,
  rankedEntries: CompetitionEntry[],
  linkedQualifier?: Competition | null
): Promise<void> {
  if (isCoinSurvivalLeague(competition)) {
    const sortedByCoins = [...rankedEntries].sort(
      (a, b) => b.leagueBalance - a.leagueBalance || b.points - a.points || b.elo - a.elo
    );
    const survivors = sortedByCoins.filter((e) => !e.eliminated && e.leagueBalance > 0);
    const winners = survivors.slice(0, competition.winnerPlaces || 3);
    const winnerUids = winners.map((w) => w.userId);
    const totalSurvivorCoins = survivors.reduce((acc, s) => acc + s.leagueBalance, 0);
    const totalAppFee = survivors.reduce(
      (acc, s) =>
        acc + computeCoinLeagueFinalPayout(s.leagueBalance, competition.retentionFeePercent).appFeeCoins,
      0
    );

    const batch = writeBatch(db);
    batch.update(doc(db, 'competitions', competition.id), {
      status: 'FINISHED',
      phase: 'FINAL',
      winnerUids,
      totalPoolBalance: totalSurvivorCoins,
      updatedAt: serverTimestamp(),
    });

    survivors.forEach((s, idx) => {
      batch.update(doc(db, 'competitions', competition.id, 'entries', s.userId), {
        qualified: true,
        winnerRank: idx < 3 ? idx + 1 : 0,
        updatedAt: serverTimestamp(),
      });
    });

    await batch.commit();

    for (let i = 0; i < winners.length; i++) {
      const w = winners[i];
      const payout = computeCoinLeagueFinalPayout(w.leagueBalance, competition.retentionFeePercent);
      await setDoc(doc(db, 'leagueWinners', w.userId), {
        userId: w.userId,
        competitionId: competition.id,
        competitionTitle: competition.title.slice(0, 80),
        displayName: w.displayName.slice(0, 40),
        rank: i + 1,
        prizeAmount: payout.netWalletCoins,
        prizeCurrency: 'FICHAS',
        prizeCredited: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (totalAppFee > 0) {
      await setDoc(doc(db, 'platformRevenue', newDocId('rev_coinleague')), {
        category: 'TOURNAMENT_FEE',
        amountCoins: totalAppFee,
        amountEurCents: totalAppFee,
        currency: 'EUR',
        userId: competition.createdBy,
        userName: 'Taxa Liga de Moedas',
        referenceId: competition.id,
        description: `Taxa (${competition.retentionFeePercent}%) — ${competition.title}`.slice(0, 200),
        createdAt: serverTimestamp(),
      }).catch(() => undefined);
    }
    return;
  }

  const winners = rankedEntries.slice(0, competition.winnerPlaces || 3);
  const winnerUids = winners.map((w) => w.userId);
  const metrics = calculateDynamicLeagueMetrics(
    competition,
    linkedQualifier ? linkedQualifier.activeParticipantCount : rankedEntries.length,
    Date.now(),
    linkedQualifier
  );

  const batch = writeBatch(db);

  batch.update(doc(db, 'competitions', competition.id), {
    status: 'FINISHED',
    phase: 'FINAL',
    winnerUids,
    totalPoolBalance: metrics.netPrizePool,
    updatedAt: serverTimestamp(),
  });

  winners.forEach((w, idx) => {
    const rank = idx + 1;
    batch.update(doc(db, 'competitions', competition.id, 'entries', w.userId), {
      winnerRank: rank,
      qualified: true,
      updatedAt: serverTimestamp(),
    });
  });

  await batch.commit();

  // Create / update leagueWinners docs using real dynamically calculated Top-3 prizes
  const prizeNums = [
    metrics.firstPlacePrize,
    metrics.secondPlacePrize,
    metrics.thirdPlacePrize,
  ];

  for (let i = 0; i < winners.length; i++) {
    const w = winners[i];
    await setDoc(doc(db, 'leagueWinners', w.userId), {
      userId: w.userId,
      competitionId: competition.id,
      competitionTitle: competition.title.slice(0, 80),
      displayName: w.displayName.slice(0, 40),
      rank: i + 1,
      prizeAmount: Math.max(0, prizeNums[i] ?? 0),
      prizeCurrency: competition.prizeCurrency,
      prizeCredited: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
}

export async function adminDeleteCompetition(compId: string): Promise<void> {
  await deleteDoc(doc(db, 'competitions', compId));
}

export async function sendCompetitionChatMessage(params: {
  competitionId: string;
  player: PlayerProfile;
  text: string;
}): Promise<void> {
  const cleanText = params.text.trim().slice(0, 500);
  if (!cleanText) return;
  await setDoc(doc(db, 'competitions', params.competitionId, 'messages', newDocId('msg')), {
    competitionId: params.competitionId,
    senderId: params.player.userId,
    senderName: params.player.displayName.slice(0, 40),
    countryCode: params.player.countryCode.slice(0, 4),
    text: cleanText,
    createdAt: serverTimestamp(),
  });
}

export async function deleteCompetitionChatMessage(compId: string, msgId: string): Promise<void> {
  await deleteDoc(doc(db, 'competitions', compId, 'messages', msgId));
}

// --- Wagers (Duels 1 vs 1) ---

export async function createDuelWager(params: {
  creator: PlayerProfile;
  targetLabel: string;
  stakeCoins: number;
  feePercent: number;
  friend?: PlayerProfile | null;
  matchId?: string;
}): Promise<string> {
  const wagerId = newDocId('wag');
  const stake = params.stakeCoins === 0 ? 0 : Math.max(50, Math.min(10000, Math.round(params.stakeCoins)));
  const walletRef = doc(db, 'wallets', params.creator.userId);
  const wagerRef = doc(db, 'wagers', wagerId);

  await runTransaction(db, async (tx) => {
    const wSnap = await tx.get(walletRef);
    const currentCoins = wSnap.exists() ? asNum(wSnap.data().arenaCoins, 0) : 0;
    const totalWagered = wSnap.exists() ? asNum(wSnap.data().totalWageredCoins, 0) : 0;

    if (stake > currentCoins) {
      throw new Error('Saldo insuficiente de Moedas da Arena para este duelo.');
    }

    if (!wSnap.exists()) {
      tx.set(walletRef, {
        userId: params.creator.userId,
        arenaCoins: 0,
        totalWinningsCoins: 0,
        totalWageredCoins: 0,
        betsWon: 0,
        betsLost: 0,
        payoutMethod: 'NONE',
        payoutKey: '',
        accountHolderName: '',
        payoutNote: '',
        reserveCreditAmount: 0,
        reserveCreditCurrency: 'EUR',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (stake > 0) {
      tx.update(walletRef, {
        arenaCoins: currentCoins - stake,
        totalWageredCoins: totalWagered + stake,
        updatedAt: serverTimestamp(),
      });
    }

    tx.set(wagerRef, {
      creatorId: params.creator.userId,
      creatorName: params.creator.displayName.slice(0, 40),
      creatorCountry: params.creator.countryCode.slice(0, 4),
      opponentId: params.friend ? params.friend.userId : '',
      opponentName: params.friend ? params.friend.displayName.slice(0, 40) : '',
      opponentCountry: params.friend ? params.friend.countryCode.slice(0, 4) : '',
      participantUids: params.friend
        ? [params.creator.userId, params.friend.userId]
        : [params.creator.userId],
      visibility: params.friend ? 'PRIVATE' : 'OPEN',
      wagerMode: 'DUEL_MATCH',
      matchId: params.matchId ?? '',
      targetLabel: params.targetLabel.trim().slice(0, 120) || 'Duelo na Arena',
      creatorPick: 'CREATOR',
      opponentPick: 'OPPONENT',
      stakeCoins: stake,
      appFeePercent: Math.max(0, Math.min(30, Math.round(params.feePercent))),
      status: 'OPEN',
      winnerId: '',
      settledBy: '',
      claimedUids: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  return wagerId;
}

export async function acceptDuelWager(params: {
  wager: MatchWager;
  opponent: PlayerProfile;
}): Promise<string> {
  const { wager, opponent } = params;
  const matchId = wager.matchId || newDocId('dm');
  const wagerRef = doc(db, 'wagers', wager.id);
  const walletRef = doc(db, 'wallets', opponent.userId);
  const matchRef = doc(db, 'matches', matchId);

  await runTransaction(db, async (tx) => {
    const wagSnap = await tx.get(wagerRef);
    if (!wagSnap.exists()) throw new Error('Duelo não encontrado.');
    const curWager = mapWager(wagSnap.id, wagSnap.data());
    if (curWager.status !== 'OPEN') throw new Error('Este duelo não está mais disponível.');

    const wSnap = await tx.get(walletRef);
    const coins = wSnap.exists() ? asNum(wSnap.data().arenaCoins, 0) : 0;
    const totalWagered = wSnap.exists() ? asNum(wSnap.data().totalWageredCoins, 0) : 0;

    if (curWager.stakeCoins > coins) {
      throw new Error(`Você precisa de ${curWager.stakeCoins} Moedas da Arena para aceitar este duelo.`);
    }

    if (curWager.stakeCoins > 0) {
      tx.update(walletRef, {
        arenaCoins: coins - curWager.stakeCoins,
        totalWageredCoins: totalWagered + curWager.stakeCoins,
        updatedAt: serverTimestamp(),
      });
    }

    tx.update(wagerRef, {
      opponentId: opponent.userId,
      opponentName: opponent.displayName.slice(0, 40),
      opponentCountry: opponent.countryCode.slice(0, 4),
      participantUids: [curWager.creatorId, opponent.userId],
      status: 'ACCEPTED',
      updatedAt: serverTimestamp(),
    });

    if (!curWager.matchId) {
      tx.set(matchRef, {
        whiteId: curWager.creatorId,
        whiteName: curWager.creatorName.slice(0, 40),
        whiteCountry: curWager.creatorCountry.slice(0, 4),
        blackId: opponent.userId,
        blackName: opponent.displayName.slice(0, 40),
        blackCountry: opponent.countryCode.slice(0, 4),
        participantUids: [curWager.creatorId, opponent.userId],
        visibility: 'PRIVATE',
        matchType: 'RANKED',
        competitionId: '',
        fixtureId: curWager.id,
        groupName: '',
        phase: '',
        fen: INITIAL_FEN,
        moves: [],
        turn: 'WHITE',
        status: 'ACTIVE',
        winnerId: '',
        resultReason: '',
        baseSeconds: 300,
        incrementSeconds: 2,
        whiteTimeMs: 300000,
        blackTimeMs: 300000,
        drawOfferBy: '',
        lastMoveAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  });

  return matchId;
}

export async function cancelDuelWager(wager: MatchWager, uid: string): Promise<void> {
  const wagerRef = doc(db, 'wagers', wager.id);
  const walletRef = doc(db, 'wallets', uid);

  await runTransaction(db, async (tx) => {
    const wagSnap = await tx.get(wagerRef);
    if (!wagSnap.exists()) return;
    const cur = mapWager(wagSnap.id, wagSnap.data());
    if (cur.status !== 'OPEN') throw new Error('Apenas duelos abertos podem ser cancelados.');

    if (cur.stakeCoins > 0 && cur.creatorId === uid) {
      const wSnap = await tx.get(walletRef);
      if (wSnap.exists()) {
        const coins = asNum(wSnap.data().arenaCoins, 0);
        tx.update(walletRef, {
          arenaCoins: coins + cur.stakeCoins,
          updatedAt: serverTimestamp(),
        });
      }
    }

    tx.update(wagerRef, {
      status: 'CANCELLED',
      updatedAt: serverTimestamp(),
    });
  });
}

export async function settleAndClaimDuelWagersForMatch(
  match: OnlineMatch,
  wagers: MatchWager[],
  currentPlayer: PlayerProfile
): Promise<void> {
  if (match.status !== 'FINISHED') return;
  const uid = currentPlayer.userId;

  const related = wagers.filter(
    (w) =>
      (w.matchId === match.id || match.fixtureId === w.id) &&
      w.participantUids.includes(uid)
  );

  for (const w of related) {
    const wagerRef = doc(db, 'wagers', w.id);
    if (w.status === 'ACCEPTED') {
      try {
        await updateDoc(wagerRef, {
          status: 'SETTLED',
          winnerId: match.winnerId || 'DRAW',
          settledBy: uid,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Opponent may have settled concurrently
      }
    }

    // Re-read & claim if eligible
    const latestSnap = await getDoc(wagerRef);
    if (!latestSnap.exists()) continue;
    const latest = mapWager(latestSnap.id, latestSnap.data());
    if (latest.status !== 'SETTLED') continue;
    if (latest.claimedUids.includes(uid)) continue;

    const isDraw = latest.winnerId === 'DRAW';
    const amWinner = latest.winnerId === uid;
    if (!amWinner && !isDraw) continue;

    const totalPot = latest.stakeCoins * 2;
    const feeCoins = isDraw ? 0 : Math.floor((totalPot * latest.appFeePercent) / 100);
    const payout = isDraw ? latest.stakeCoins : Math.max(0, totalPot - feeCoins);

    const walletRef = doc(db, 'wallets', uid);
    await runTransaction(db, async (tx) => {
      const wSnap = await tx.get(walletRef);
      const curCoins = wSnap.exists() ? asNum(wSnap.data().arenaCoins, 0) : 0;
      const curWin = wSnap.exists() ? asNum(wSnap.data().totalWinningsCoins, 0) : 0;
      const betsWon = wSnap.exists() ? asNum(wSnap.data().betsWon, 0) : 0;

      if (payout > 0 && wSnap.exists()) {
        tx.update(walletRef, {
          arenaCoins: curCoins + payout,
          totalWinningsCoins: amWinner ? curWin + payout : curWin,
          betsWon: amWinner ? betsWon + 1 : betsWon,
          updatedAt: serverTimestamp(),
        });
      }
      tx.update(wagerRef, {
        claimedUids: [...latest.claimedUids, uid],
        updatedAt: serverTimestamp(),
      });
    });

    if (feeCoins > 0 && amWinner) {
      await setDoc(doc(db, 'platformRevenue', newDocId('rev_duel')), {
        category: 'DUEL_FEE',
        amountCoins: feeCoins,
        amountEurCents: feeCoins,
        currency: 'EUR',
        userId: uid,
        userName: currentPlayer.displayName.slice(0, 40),
        referenceId: latest.id,
        description: `Taxa de duelo (${latest.appFeePercent}%) — ${latest.targetLabel}`.slice(0, 200),
        createdAt: serverTimestamp(),
      }).catch(() => undefined);
    }
  }
}

// --- Payments, Stripe, Local Proofs, Subscriptions & Donations ---

export async function startStripeOrLocalPayment(params: {
  player: PlayerProfile;
  targetType: 'LEAGUE_ENTRY' | 'WALLET_DEPOSIT' | 'SUBSCRIPTION' | 'DONATION';
  competitionId: string; // compId or 'WALLET_DEPOSIT' | 'SUBSCRIPTION' | 'DONATION'
  competitionTitle: string;
  amount: number;
  currency: 'AOA' | 'BRL' | 'EUR' | 'USD';
  method: PaymentMethodCode;
  slotType?: 'ATIVO' | 'RESERVA';
  externalTokenHint?: string;
}): Promise<{
  txId: string;
  referenceCode: string;
  checkoutUrl?: string;
  clientSecret?: string;
  status: PaymentStatus;
}> {
  const txId = newDocId('tx');
  const referenceCode = generatePaymentReferenceCode('XM');

  const slotType: PaymentTransaction['targetSlotType'] =
    params.targetType === 'LEAGUE_ENTRY'
      ? params.slotType ?? 'ATIVO'
      : params.targetType;

  let providerId: PaymentProviderId = 'STRIPE_WEB';
  let status: PaymentStatus = 'PENDING_BACKEND_VALIDATION';
  let externalToken = params.externalTokenHint ?? '';
  let checkoutUrl: string | undefined;
  let clientSecret: string | undefined;

  if (params.method === 'MULTICAIXA_EXPRESS' || params.method === 'BANK_TRANSFER_IBAN') {
    providerId = 'LOCAL_ASSISTED';
    status = 'PENDING_PROOF';
  } else if (params.method === 'WALLET_COINS' || params.method === 'RESERVE_CREDIT') {
    providerId = 'PLATFORM_CREDIT';
    status = 'APPROVED';
  } else {
    // Stripe Web Checkout
    providerId = 'STRIPE_WEB';
    const stripeCurrency =
      params.currency === 'BRL' || params.currency === 'USD' || params.currency === 'EUR'
        ? params.currency
        : resolveStripeCurrencyForCountry(params.player.countryCode);

    const session = await createStripeCheckoutSession({
      userId: params.player.userId,
      competitionId: params.competitionId,
      competitionTitle: params.competitionTitle,
      amount: Math.max(1, Math.round(params.amount)),
      currency: stripeCurrency,
      countryCode: params.player.countryCode,
      paymentMethod: params.method,
      referenceCode,
    });
    externalToken = `${session.sessionId}${params.externalTokenHint ? `|${params.externalTokenHint}` : ''}`.slice(0, 512);
    checkoutUrl = session.checkoutUrl;
    clientSecret = session.clientSecret;
    status = 'PENDING_BACKEND_VALIDATION';
  }

  await setDoc(doc(db, 'paymentTransactions', txId), {
    referenceCode,
    competitionId: params.competitionId,
    competitionTitle: params.competitionTitle.slice(0, 80),
    userId: params.player.userId,
    displayName: params.player.displayName.slice(0, 40),
    countryCode: params.player.countryCode.slice(0, 4),
    currency: params.currency,
    amount: Math.max(0, Math.round(params.amount)),
    paymentMethod: params.method,
    providerId,
    status,
    proofUrl: '',
    proofFileName: '',
    proofMimeType: '',
    proofSizeBytes: 0,
    proofImageBase64: '',
    externalToken,
    targetSlotType: slotType,
    reserveRefundGuaranteed: slotType === 'RESERVA',
    walletCredited: false,
    adminNote: '',
    reviewedBy: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return { txId, referenceCode, checkoutUrl, clientSecret, status };
}

export async function submitPaymentProof(params: {
  txId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  base64Data: string;
}): Promise<void> {
  await updateDoc(doc(db, 'paymentTransactions', params.txId), {
    proofUrl: '',
    proofFileName: params.fileName.slice(0, 100),
    proofMimeType: params.mimeType.slice(0, 60),
    proofSizeBytes: Math.max(0, Math.round(params.sizeBytes)),
    proofImageBase64: params.base64Data.slice(0, 220000),
    status: 'AWAITING_ADMIN_APPROVAL',
    reviewedBy: '',
    updatedAt: serverTimestamp(),
  });
}

export async function reconcileStripeTransaction(params: {
  tx: PaymentTransaction;
  cancelIfUnpaid?: boolean;
}): Promise<{ status: PaymentStatus; message: string }> {
  const txRef = doc(db, 'paymentTransactions', params.tx.id);

  // 1. Check latest Firestore state first (Stripe Webhook may have already updated it)
  try {
    const latestSnap = await getDoc(txRef);
    if (latestSnap.exists()) {
      const latest = mapPayment(latestSnap.id, latestSnap.data());
      if (latest.status === 'APPROVED') {
        return {
          status: 'APPROVED',
          message: 'Pagamento confirmado automaticamente pela Stripe!',
        };
      }
      if (latest.status === 'REJECTED') {
        return {
          status: 'REJECTED',
          message: latest.adminNote || 'Pedido Stripe cancelado ou expirado.',
        };
      }
    }
  } catch {
    // Continue to backend verification
  }

  const sessionId = params.tx.externalToken.split('|')[0]?.trim() ?? '';
  if (!sessionId.startsWith('cs_')) {
    if (params.cancelIfUnpaid && params.tx.status === 'PENDING_BACKEND_VALIDATION') {
      await updateDoc(txRef, {
        status: 'REJECTED',
        adminNote: 'Pedido cancelado pelo usuário.',
        reviewedBy: 'stripe_auto',
        updatedAt: serverTimestamp(),
      });
      return { status: 'REJECTED', message: 'Pedido Stripe cancelado.' };
    }
    return { status: params.tx.status, message: 'Sessão Stripe sem identificador válido.' };
  }

  try {
    const res = await verifyStripeCheckoutSession({
      userId: params.tx.userId,
      sessionId,
      referenceCode: params.tx.referenceCode,
      cancelIfUnpaid: params.cancelIfUnpaid,
    });

    if (
      (res.status === 'APPROVED' || res.status === 'REJECTED') &&
      params.tx.status === 'PENDING_BACKEND_VALIDATION'
    ) {
      await updateDoc(txRef, {
        status: res.status,
        adminNote: res.message.slice(0, 200),
        reviewedBy: 'stripe_auto',
        updatedAt: serverTimestamp(),
      });
    }

    return { status: res.status, message: res.message };
  } catch (err) {
    const httpStatus = (err as { status?: number })?.status;
    const msg = String((err as Error)?.message || '');
    const isNotFoundEndpoint = httpStatus === 404 || /not\s*found/i.test(msg);

    // Graceful fallback when Cloud Run is still on a revision without /payments/stripe/verify-session
    if (isNotFoundEndpoint) {
      if (params.cancelIfUnpaid) {
        if (params.tx.status === 'PENDING_BACKEND_VALIDATION') {
          await updateDoc(txRef, {
            status: 'REJECTED',
            adminNote: 'Pedido cancelado pelo usuário antes de concluir na Stripe.',
            reviewedBy: 'stripe_auto',
            updatedAt: serverTimestamp(),
          });
        }
        return {
          status: 'REJECTED',
          message: 'Pedido Stripe cancelado com sucesso.',
        };
      }

      // Re-check Firestore in case the Stripe Webhook just approved it
      const snapAfter = await getDoc(txRef).catch(() => null);
      if (snapAfter?.exists()) {
        const latest = mapPayment(snapAfter.id, snapAfter.data());
        if (latest.status === 'APPROVED') {
          return {
            status: 'APPROVED',
            message: 'Pagamento confirmado automaticamente pela Stripe!',
          };
        }
      }

      return {
        status: 'PENDING_BACKEND_VALIDATION',
        message:
          'Aguardando confirmação do Webhook da Stripe. Assim que o pagamento for concluído, sua inscrição é liberada automaticamente em poucos segundos.',
      };
    }

    throw err;
  }
}

export async function reconcileStripeTransactionById(params: {
  txId: string;
  cancelIfUnpaid?: boolean;
}): Promise<{ status: PaymentStatus; message: string }> {
  const snap = await getDoc(doc(db, 'paymentTransactions', params.txId));
  if (!snap.exists()) {
    return { status: 'REJECTED', message: 'Pedido encerrado.' };
  }
  const tx = mapPayment(snap.id, snap.data());
  return reconcileStripeTransaction({ tx, cancelIfUnpaid: params.cancelIfUnpaid });
}

export async function claimApprovedPaymentSideEffects(params: {
  tx: PaymentTransaction;
  player: PlayerProfile;
  platformConfig: PlatformConfig;
  competitions: Competition[];
}): Promise<boolean> {
  const { tx, player, platformConfig, competitions } = params;
  if (tx.status !== 'APPROVED' || tx.walletCredited) return false;

  const isLeagueEntry =
    tx.targetSlotType !== 'WALLET_DEPOSIT' &&
    tx.competitionId !== 'WALLET_DEPOSIT' &&
    tx.targetSlotType !== 'SUBSCRIPTION' &&
    tx.competitionId !== 'SUBSCRIPTION' &&
    tx.targetSlotType !== 'DONATION' &&
    tx.competitionId !== 'DONATION';

  // Resolve target competition BEFORE setting walletCredited=true so reload races never skip enrollment
  let targetComp: Competition | null = null;
  if (isLeagueEntry) {
    targetComp = competitions.find((c) => c.id === tx.competitionId) ?? null;
    if (!targetComp) {
      const compSnap = await getDoc(doc(db, 'competitions', tx.competitionId));
      if (compSnap.exists()) {
        targetComp = mapCompetition(compSnap.id, compSnap.data());
      }
    }
    if (!targetComp) return false;
  }

  const txRef = doc(db, 'paymentTransactions', tx.id);

  // Guard atomically so a payment is never credited twice
  let acquired = false;
  await runTransaction(db, async (tr) => {
    const snap = await tr.get(txRef);
    if (!snap.exists()) return;
    const cur = mapPayment(snap.id, snap.data());
    if (cur.status !== 'APPROVED' || cur.walletCredited) return;
    tr.update(txRef, {
      walletCredited: true,
      updatedAt: serverTimestamp(),
    });
    acquired = true;
  });

  if (!acquired) return false;

  if (tx.targetSlotType === 'WALLET_DEPOSIT' || tx.competitionId === 'WALLET_DEPOSIT') {
    const coinsToCredit = parseCoinsFromToken(tx.externalToken) || tx.amount * ENTRY_FEE_COIN_RATE;
    await ensureWalletInitialized(player.userId);
    const wRef = doc(db, 'wallets', player.userId);
    await runTransaction(db, async (tr) => {
      const wSnap = await tr.get(wRef);
      const curCoins = wSnap.exists() ? asNum(wSnap.data().arenaCoins, 0) : 0;
      tr.update(wRef, {
        arenaCoins: curCoins + coinsToCredit,
        updatedAt: serverTimestamp(),
      });
    });
  } else if (tx.targetSlotType === 'SUBSCRIPTION' || tx.competitionId === 'SUBSCRIPTION') {
    const planId = parsePlanFromToken(tx.externalToken, tx.competitionTitle);
    const price =
      planId === 'OURO'
        ? platformConfig.goldPriceEur
        : planId === 'PRATA'
        ? platformConfig.silverPriceEur
        : platformConfig.bronzePriceEur;
    const coins =
      parseCoinsFromToken(tx.externalToken) ||
      computeClubPlanMonthlyCoins(price, planId).totalCoins;
    const now = Date.now();
    await setDoc(doc(db, 'subscriptions', player.userId), {
      userId: player.userId,
      displayName: player.displayName.slice(0, 40),
      planId,
      status: 'ACTIVE',
      priceEur: price,
      monthlyCoins: coins,
      adFree: true,
      startedAtMs: now,
      expiresAtMs: now + 30 * 24 * 60 * 60 * 1000,
      lastCoinGrantAtMs: now,
      paymentMethod: tx.paymentMethod,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await ensureWalletInitialized(player.userId);
    const wRef = doc(db, 'wallets', player.userId);
    await runTransaction(db, async (tr) => {
      const wSnap = await tr.get(wRef);
      const curCoins = wSnap.exists() ? asNum(wSnap.data().arenaCoins, 0) : 0;
      tr.update(wRef, {
        arenaCoins: curCoins + coins,
        updatedAt: serverTimestamp(),
      });
    });

    await setDoc(doc(db, 'platformRevenue', newDocId('rev_sub')), {
      category: 'SUBSCRIPTION',
      amountCoins: 0,
      amountEurCents: tx.amount * 100,
      currency: tx.currency,
      userId: player.userId,
      userName: player.displayName.slice(0, 40),
      referenceId: tx.referenceCode,
      description: `Assinatura Clube ${planId}`.slice(0, 200),
      createdAt: serverTimestamp(),
    }).catch(() => undefined);
  } else if (tx.targetSlotType === 'DONATION' || tx.competitionId === 'DONATION') {
    await setDoc(doc(db, 'platformRevenue', newDocId('rev_don')), {
      category: 'DONATION',
      amountCoins: 0,
      amountEurCents: tx.amount * 100,
      currency: tx.currency,
      userId: player.userId,
      userName: player.displayName.slice(0, 40),
      referenceId: tx.referenceCode,
      description: tx.competitionTitle.slice(0, 200),
      createdAt: serverTimestamp(),
    }).catch(() => undefined);
  } else if (targetComp) {
    // League Entry
    await joinCompetition({
      competition: targetComp,
      player,
      slotType: tx.targetSlotType === 'RESERVA' ? 'RESERVA' : 'ATIVO',
      paymentTransactionId: tx.id,
      entryPaymentStatus: 'PAID',
    });
    await setDoc(doc(db, 'platformRevenue', newDocId('rev_tourn')), {
      category: 'TOURNAMENT_FEE',
      amountCoins: 0,
      amountEurCents: tx.amount * 100,
      currency: tx.currency,
      userId: player.userId,
      userName: player.displayName.slice(0, 40),
      referenceId: tx.referenceCode,
      description: `Inscrição ${tx.competitionTitle}`.slice(0, 200),
      createdAt: serverTimestamp(),
    }).catch(() => undefined);
  }

  return true;
}

export async function payLeagueWithWalletCoins(params: {
  competition: Competition;
  player: PlayerProfile;
  coinsRequired: number;
  slotType: 'ATIVO' | 'RESERVA';
}): Promise<void> {
  const walletRef = doc(db, 'wallets', params.player.userId);
  await runTransaction(db, async (tx) => {
    const wSnap = await tx.get(walletRef);
    const coins = wSnap.exists() ? asNum(wSnap.data().arenaCoins, 0) : 0;
    if (coins < params.coinsRequired) {
      throw new Error('Moedas insuficientes na carteira.');
    }
    tx.update(walletRef, {
      arenaCoins: coins - params.coinsRequired,
      updatedAt: serverTimestamp(),
    });
  });

  const txId = newDocId('txcoin');
  const referenceCode = generatePaymentReferenceCode('COINS');
  await setDoc(doc(db, 'paymentTransactions', txId), {
    referenceCode,
    competitionId: params.competition.id,
    competitionTitle: params.competition.title.slice(0, 80),
    userId: params.player.userId,
    displayName: params.player.displayName.slice(0, 40),
    countryCode: params.player.countryCode.slice(0, 4),
    currency: params.competition.entryFeeCurrency,
    amount: params.competition.entryFeeAmount,
    paymentMethod: 'WALLET_COINS',
    providerId: 'PLATFORM_CREDIT',
    status: 'APPROVED',
    proofUrl: '',
    proofFileName: '',
    proofMimeType: '',
    proofSizeBytes: 0,
    proofImageBase64: '',
    externalToken: `coins:${params.coinsRequired}`,
    targetSlotType: params.slotType,
    reserveRefundGuaranteed: params.slotType === 'RESERVA',
    walletCredited: true,
    adminNote: 'Pago com Moedas da Arena',
    reviewedBy: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await joinCompetition({
    competition: params.competition,
    player: params.player,
    slotType: params.slotType,
    paymentTransactionId: txId,
    entryPaymentStatus: 'CREDIT_APPLIED',
  });
}

export async function payLeagueWithReserveCredit(params: {
  competition: Competition;
  player: PlayerProfile;
  creditUsed: number;
  slotType: 'ATIVO' | 'RESERVA';
}): Promise<void> {
  const walletRef = doc(db, 'wallets', params.player.userId);
  await runTransaction(db, async (tx) => {
    const wSnap = await tx.get(walletRef);
    const avail = wSnap.exists() ? asNum(wSnap.data().reserveCreditAmount, 0) : 0;
    if (avail < params.creditUsed) {
      throw new Error('Crédito de reserva insuficiente.');
    }
    tx.update(walletRef, {
      reserveCreditAmount: avail - params.creditUsed,
      updatedAt: serverTimestamp(),
    });
  });

  const txId = newDocId('txcred');
  const referenceCode = generatePaymentReferenceCode('CRED');
  await setDoc(doc(db, 'paymentTransactions', txId), {
    referenceCode,
    competitionId: params.competition.id,
    competitionTitle: params.competition.title.slice(0, 80),
    userId: params.player.userId,
    displayName: params.player.displayName.slice(0, 40),
    countryCode: params.player.countryCode.slice(0, 4),
    currency: params.competition.entryFeeCurrency,
    amount: params.creditUsed,
    paymentMethod: 'RESERVE_CREDIT',
    providerId: 'PLATFORM_CREDIT',
    status: 'APPROVED',
    proofUrl: '',
    proofFileName: '',
    proofMimeType: '',
    proofSizeBytes: 0,
    proofImageBase64: '',
    externalToken: 'reserve_credit',
    targetSlotType: params.slotType,
    reserveRefundGuaranteed: false,
    walletCredited: true,
    adminNote: 'Crédito de reserva aplicado',
    reviewedBy: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await joinCompetition({
    competition: params.competition,
    player: params.player,
    slotType: params.slotType,
    paymentTransactionId: txId,
    entryPaymentStatus: 'CREDIT_APPLIED',
  });
}

export async function adminReviewPaymentTransaction(params: {
  tx: PaymentTransaction;
  newStatus: 'APPROVED' | 'REJECTED' | 'REFUND_CREDIT_ISSUED';
  adminUid: string;
  adminNote: string;
}): Promise<void> {
  await updateDoc(doc(db, 'paymentTransactions', params.tx.id), {
    status: params.newStatus,
    adminNote: params.adminNote.trim().slice(0, 200),
    reviewedBy: params.adminUid,
    updatedAt: serverTimestamp(),
  });
}

// --- League Notifications & Subscriptions ---

export async function respondLeagueNotification(
  notifId: string,
  status: 'ACCEPTED_ACTIVE' | 'ACCEPTED_RESERVE' | 'DECLINED'
): Promise<void> {
  await updateDoc(doc(db, 'leagueNotifications', notifId), {
    status,
    updatedAt: serverTimestamp(),
  });
}

export async function cancelClubSubscription(uid: string): Promise<void> {
  await updateDoc(doc(db, 'subscriptions', uid), {
    status: 'CANCELLED',
    adFree: false,
    updatedAt: serverTimestamp(),
  });
}

// --- Admin Platform Config, Ads & Prize Payouts ---

export async function saveCoinExchangeRates(
  rates: CoinExchangeRates,
  adminUid: string
): Promise<void> {
  // Coins never have decimals -> always floor (por defeito)
  const eur = Math.max(1, Math.min(100000, Math.floor(rates.coinsPerEur)));
  const usd = Math.max(1, Math.min(100000, Math.floor(rates.coinsPerUsd)));
  const brl = Math.max(1, Math.min(100000, Math.floor(rates.coinsPerBrl)));
  const aoa1k = Math.max(1, Math.min(100000, Math.floor(rates.coinsPer1000Aoa)));
  const encoded = `EUR:${eur}|USD:${usd}|BRL:${brl}|AOA1K:${aoa1k}`.slice(0, 80);

  await setDoc(doc(db, 'platformConfig', 'coin_exchange'), {
    duelFeePercent: 0,
    bronzePriceEur: 1,
    bronzeMonthlyCoins: 100,
    silverPriceEur: 1,
    silverMonthlyCoins: 100,
    goldPriceEur: 1,
    goldMonthlyCoins: 100,
    ibanEnabled: false,
    multicaixaExpressEnabled: false,
    localAccountHolder: encoded,
    localBankIban: '',
    localMulticaixaNumber: '',
    updatedBy: adminUid,
    updatedAt: serverTimestamp(),
  });
  setDynamicCoinExchangeRates({
    coinsPerEur: eur,
    coinsPerUsd: usd,
    coinsPerBrl: brl,
    coinsPer1000Aoa: aoa1k,
  });
}

export async function savePlatformConfig(cfg: PlatformConfig, adminUid: string): Promise<void> {
  await setDoc(doc(db, 'platformConfig', 'global'), {
    duelFeePercent: Math.max(0, Math.min(30, Math.round(cfg.duelFeePercent))),
    bronzePriceEur: Math.max(1, Math.min(500, Math.round(cfg.bronzePriceEur))),
    bronzeMonthlyCoins: Math.max(50, Math.min(100000, Math.round(cfg.bronzeMonthlyCoins))),
    silverPriceEur: Math.max(1, Math.min(500, Math.round(cfg.silverPriceEur))),
    silverMonthlyCoins: Math.max(50, Math.min(100000, Math.round(cfg.silverMonthlyCoins))),
    goldPriceEur: Math.max(1, Math.min(500, Math.round(cfg.goldPriceEur))),
    goldMonthlyCoins: Math.max(50, Math.min(100000, Math.round(cfg.goldMonthlyCoins))),
    ibanEnabled: Boolean(cfg.ibanEnabled),
    multicaixaExpressEnabled: Boolean(cfg.multicaixaExpressEnabled),
    localAccountHolder: cfg.localAccountHolder.trim().slice(0, 80),
    localBankIban: cfg.localBankIban.trim().slice(0, 50),
    localMulticaixaNumber: cfg.localMulticaixaNumber.trim().slice(0, 30),
    updatedBy: adminUid,
    updatedAt: serverTimestamp(),
  });
}

export async function saveContactEmail(email: string, adminUid: string): Promise<string> {
  const clean = email.trim().slice(0, 80);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
    throw new Error('Informe um e-mail de contacto válido (ex.: suporte@seudominio.com).');
  }
  await setDoc(doc(db, 'platformConfig', 'contact_support'), {
    duelFeePercent: 0,
    bronzePriceEur: 1,
    bronzeMonthlyCoins: 100,
    silverPriceEur: 1,
    silverMonthlyCoins: 100,
    goldPriceEur: 1,
    goldMonthlyCoins: 100,
    ibanEnabled: false,
    multicaixaExpressEnabled: false,
    localAccountHolder: clean,
    localBankIban: '',
    localMulticaixaNumber: '',
    updatedBy: adminUid,
    updatedAt: serverTimestamp(),
  });
  saveCachedContactEmail(clean);
  return clean;
}

export async function createPartnerAd(params: {
  partnerName: string;
  title: string;
  subtitle: string;
  ctaText: string;
  targetUrl: string;
  badgeText: string;
  displayOrder: number;
  adminUid: string;
}): Promise<void> {
  await setDoc(doc(db, 'partnerAds', newDocId('ad')), {
    partnerName: params.partnerName.trim().slice(0, 60),
    title: params.title.trim().slice(0, 100),
    subtitle: params.subtitle.trim().slice(0, 200),
    ctaText: params.ctaText.trim().slice(0, 30) || 'Abrir',
    targetUrl: params.targetUrl.trim().slice(0, 500),
    badgeText: params.badgeText.trim().slice(0, 24) || 'PARCEIRO',
    active: true,
    displayOrder: Math.max(0, Math.min(10000, Math.round(params.displayOrder))),
    createdBy: params.adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function togglePartnerAdActive(ad: PartnerAd): Promise<void> {
  await updateDoc(doc(db, 'partnerAds', ad.id), {
    active: !ad.active,
    updatedAt: serverTimestamp(),
  });
}

export async function deletePartnerAd(adId: string): Promise<void> {
  await deleteDoc(doc(db, 'partnerAds', adId));
}

export async function fetchWinnerPayoutDetailsForAdmin(winnerUid: string): Promise<WalletAccount | null> {
  try {
    const snap = await getDoc(doc(db, 'wallets', winnerUid));
    return snap.exists() ? mapWallet(snap.id, snap.data()) : null;
  } catch {
    return null;
  }
}

export async function markWinnerPrizeCredited(winnerUid: string): Promise<void> {
  await updateDoc(doc(db, 'leagueWinners', winnerUid), {
    prizeCredited: true,
    updatedAt: serverTimestamp(),
  });
}

export async function fetchEntriesOnce(compId: string): Promise<CompetitionEntry[]> {
  const snap = await getDocs(
    query(collection(db, 'competitions', compId, 'entries'), where('competitionId', '==', compId))
  );
  return snap.docs.map((d) => mapEntry(d.id, d.data()));
}

export async function fetchFixturesOnce(compId: string): Promise<CompetitionFixture[]> {
  const snap = await getDocs(
    query(collection(db, 'competitions', compId, 'fixtures'), where('competitionId', '==', compId))
  );
  return snap.docs
    .map((d) => mapFixture(d.id, d.data()))
    .sort((a, b) => a.roundNumber - b.roundNumber);
}

function parseCoinsFromToken(token: string): number {
  const m = /coins:(\d+)/.exec(token);
  return m ? parseInt(m[1], 10) || 0 : 0;
}

function parsePlanFromToken(token: string, title: string): 'BRONZE' | 'PRATA' | 'OURO' {
  const combined = `${token} ${title}`.toUpperCase();
  if (combined.includes('OURO')) return 'OURO';
  if (combined.includes('PRATA')) return 'PRATA';
  return 'BRONZE';
}

/**
 * Deletes/anonymizes all user-owned data permitted by firestore.rules before
 * deleting the Firebase Auth account:
 * - Cancels any WAITING matches where the user is a participant
 * - Deletes friendships involving the user
 * - Clears personal payout info in wallets/{uid} (payoutMethod='NONE', etc.)
 * - Deletes players/{uid}
 */
export async function deleteOwnAccountData(uid: string): Promise<void> {
  // 1. Cancel waiting matches created by or inviting the user
  try {
    const waitingMatchesSnap = await getDocs(
      query(
        collection(db, 'matches'),
        where('participantUids', 'array-contains', uid)
      )
    );
    const waitingDocs = waitingMatchesSnap.docs.filter(
      (d) => d.data()?.status === 'WAITING'
    );
    for (const mDoc of waitingDocs) {
      await updateDoc(doc(db, 'matches', mDoc.id), {
        status: 'CANCELLED',
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    }
  } catch {
    // Best-effort cleanup
  }

  // 2. Delete friendships where the user is a participant
  try {
    const friendsSnap = await getDocs(
      query(
        collection(db, 'friendships'),
        where('participantUids', 'array-contains', uid)
      )
    );
    for (const fDoc of friendsSnap.docs) {
      await deleteDoc(doc(db, 'friendships', fDoc.id)).catch(() => undefined);
    }
  } catch {
    // Best-effort cleanup
  }

  // 3. Clear personal payout fields on wallets/{uid} (allowed by firestore.rules)
  try {
    const walletRef = doc(db, 'wallets', uid);
    const walletSnap = await getDoc(walletRef);
    if (walletSnap.exists()) {
      await updateDoc(walletRef, {
        payoutMethod: 'NONE',
        payoutKey: '',
        accountHolderName: '',
        payoutNote: '',
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    }
  } catch {
    // Best-effort cleanup
  }

  // 4. Delete public player profile players/{uid}
  await deleteDoc(doc(db, 'players', uid));
}

// --- Admin Subscription Access Control, Allowlist & Audit ---

function parsePlatformMirrorAccessConfig(raw: string): SubscriptionAccessConfig | null {
  if (!raw || !raw.includes('mode=')) return null;
  const parts = Object.fromEntries(
    raw.split('|').map((kv) => {
      const idx = kv.indexOf('=');
      return idx > 0 ? [kv.slice(0, idx), kv.slice(idx + 1)] : [kv, ''];
    })
  );
  return normalizeSubscriptionAccessConfig({
    subscriptions_mode: parts.mode as SubscriptionAccessMode,
    paywall_enabled: parts.paywall !== '0',
    updatedByEmail: parts.by || '',
  });
}

function mapAllowlistDoc(id: string, d: Record<string, unknown>): PremiumAllowlistEntry {
  return {
    id,
    identifier: asStr(d.identifier, ''),
    identifierType: asStr(d.identifierType, 'email') === 'uid' ? 'uid' : 'email',
    note: asStr(d.note, ''),
    expiresAtMs: asNum(d.expiresAtMs, 0),
    active: asBool(d.active, true),
    grantType: asStr(d.grantType, 'allowlist') === 'manual_override' ? 'manual_override' : 'allowlist',
    createdBy: asStr(d.createdBy, ''),
    createdByEmail: asStr(d.createdByEmail, ''),
    createdAtMs: tsToMs(d.createdAt),
    updatedAtMs: tsToMs(d.updatedAt),
  };
}

function mapAuditDoc(id: string, d: Record<string, unknown>): SubscriptionAccessAuditEntry {
  return {
    id,
    changedBy: asStr(d.changedBy, ''),
    changedByEmail: asStr(d.changedByEmail, ''),
    action: asStr(d.action, 'CONFIG_UPDATE'),
    previousValue: asStr(d.previousValue, ''),
    newValue: asStr(d.newValue, ''),
    note: asStr(d.note, ''),
    changedAtMs: tsToMs(d.changedAt),
  };
}

export function observeSubscriptionAccessConfig(
  onData: (cfg: SubscriptionAccessConfig) => void
): Unsubscribe {
  let primaryActive = false;
  const unsubPrimary = onSnapshot(
    doc(db, 'subscriptionAccessConfig', 'global'),
    (snap) => {
      if (snap.exists()) {
        primaryActive = true;
        const d = snap.data();
        onData(
          normalizeSubscriptionAccessConfig({
            subscriptions_mode: asStr(d.subscriptions_mode, 'enforced') as SubscriptionAccessMode,
            paywall_enabled: asBool(d.paywall_enabled, true),
            updatedBy: asStr(d.updatedBy, ''),
            updatedByEmail: asStr(d.updatedByEmail, ''),
            updatedAtMs: tsToMs(d.updatedAt),
          })
        );
      }
    },
    () => {
      // Fallback to mirror if new firestore.rules not yet deployed
    }
  );

  const unsubMirror = onSnapshot(
    doc(db, 'platformConfig', 'subscription_access'),
    (snap) => {
      if (primaryActive) return;
      if (snap.exists()) {
        const parsed = parsePlatformMirrorAccessConfig(asStr(snap.data().localAccountHolder, ''));
        if (parsed) {
          onData({ ...parsed, updatedAtMs: tsToMs(snap.data().updatedAt) });
          return;
        }
      }
      onData({ ...DEFAULT_SUBSCRIPTION_ACCESS_CONFIG });
    },
    () => {
      if (!primaryActive) onData({ ...DEFAULT_SUBSCRIPTION_ACCESS_CONFIG });
    }
  );

  return () => {
    unsubPrimary();
    unsubMirror();
  };
}

export function observePremiumAllowlist(
  user: { uid: string; email?: string | null },
  isAdmin: boolean,
  onData: (entries: PremiumAllowlistEntry[]) => void
): Unsubscribe {
  if (isAdmin) {
    return onSnapshot(
      collection(db, 'premiumAllowlist'),
      (snap) => {
        const list = snap.docs
          .map((d) => mapAllowlistDoc(d.id, d.data()))
          .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        onData(list);
      },
      () => onData([])
    );
  }

  const email = (user.email || '').trim().toLowerCase();
  const byUid = new Map<string, PremiumAllowlistEntry>();
  const byEmail = new Map<string, PremiumAllowlistEntry>();
  const emit = () => {
    const merged = new Map<string, PremiumAllowlistEntry>([...byUid, ...byEmail]);
    onData(Array.from(merged.values()));
  };

  const unsubs: Unsubscribe[] = [
    onSnapshot(
      query(collection(db, 'premiumAllowlist'), where('identifier', '==', user.uid)),
      (snap) => {
        byUid.clear();
        snap.docs.forEach((d) => byUid.set(d.id, mapAllowlistDoc(d.id, d.data())));
        emit();
      },
      () => undefined
    ),
  ];

  if (email) {
    unsubs.push(
      onSnapshot(
        query(collection(db, 'premiumAllowlist'), where('identifier', '==', email)),
        (snap) => {
          byEmail.clear();
          snap.docs.forEach((d) => byEmail.set(d.id, mapAllowlistDoc(d.id, d.data())));
          emit();
        },
        () => undefined
      )
    );
  }

  return () => unsubs.forEach((u) => u());
}

export function observeSubscriptionAccessAudit(
  onData: (entries: SubscriptionAccessAuditEntry[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'subscriptionAccessAudit'),
    (snap) => {
      const list = snap.docs
        .map((d) => mapAuditDoc(d.id, d.data()))
        .sort((a, b) => b.changedAtMs - a.changedAtMs)
        .slice(0, 30);
      onData(list);
    },
    () => onData([])
  );
}

async function appendSubscriptionAudit(params: {
  changedBy: string;
  changedByEmail: string;
  action: string;
  previousValue: string;
  newValue: string;
  note?: string;
}): Promise<void> {
  await setDoc(doc(db, 'subscriptionAccessAudit', newDocId('subaud')), {
    changedBy: params.changedBy.slice(0, 128),
    changedByEmail: params.changedByEmail.slice(0, 120),
    action: params.action.slice(0, 60),
    previousValue: params.previousValue.slice(0, 200),
    newValue: params.newValue.slice(0, 200),
    note: (params.note || '').trim().slice(0, 200),
    changedAt: serverTimestamp(),
  }).catch(() => undefined);
}

export async function saveSubscriptionAccessConfig(params: {
  subscriptions_mode: SubscriptionAccessMode;
  paywall_enabled: boolean;
  previousConfig: SubscriptionAccessConfig;
  adminUid: string;
  adminEmail: string;
  note?: string;
}): Promise<void> {
  const mirrorEncoded = `mode=${params.subscriptions_mode}|paywall=${params.paywall_enabled ? '1' : '0'}|by=${params.adminEmail}`.slice(0, 80);

  // Mirror in platformConfig/subscription_access so it works even before firestore.rules deploy
  await setDoc(doc(db, 'platformConfig', 'subscription_access'), {
    duelFeePercent: 0,
    bronzePriceEur: 1,
    bronzeMonthlyCoins: 100,
    silverPriceEur: 1,
    silverMonthlyCoins: 100,
    goldPriceEur: 1,
    goldMonthlyCoins: 100,
    ibanEnabled: false,
    multicaixaExpressEnabled: false,
    localAccountHolder: mirrorEncoded,
    localBankIban: '',
    localMulticaixaNumber: '',
    updatedBy: params.adminUid,
    updatedAt: serverTimestamp(),
  });

  // Primary canonical collection
  await setDoc(doc(db, 'subscriptionAccessConfig', 'global'), {
    subscriptions_mode: params.subscriptions_mode,
    paywall_enabled: Boolean(params.paywall_enabled),
    updatedBy: params.adminUid,
    updatedByEmail: params.adminEmail.slice(0, 120),
    updatedAt: serverTimestamp(),
  }).catch(() => undefined);

  await appendSubscriptionAudit({
    changedBy: params.adminUid,
    changedByEmail: params.adminEmail,
    action: 'CONFIG_UPDATE',
    previousValue: `${params.previousConfig.subscriptions_mode} (paywall=${params.previousConfig.paywall_enabled})`,
    newValue: `${params.subscriptions_mode} (paywall=${params.paywall_enabled})`,
    note: params.note,
  });
}

export async function upsertPremiumAllowlistEntry(params: {
  identifier: string;
  note: string;
  expiresAtMs: number;
  grantType: 'allowlist' | 'manual_override';
  adminUid: string;
  adminEmail: string;
}): Promise<void> {
  const trimmed = params.identifier.trim();
  const isEmail = trimmed.includes('@');
  const identifier = isEmail ? trimmed.toLowerCase() : trimmed;
  if (identifier.length < 3 || identifier.length > 128) {
    throw new Error('Informe um e-mail ou UID válido (mínimo 3 caracteres).');
  }
  const entryId = `al_${identifier.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80)}`;
  const ref = doc(db, 'premiumAllowlist', entryId);
  const existing = await getDoc(ref);

  if (existing.exists()) {
    await updateDoc(ref, {
      identifier,
      identifierType: isEmail ? 'email' : 'uid',
      note: params.note.trim().slice(0, 160),
      expiresAtMs: Math.max(0, Math.floor(params.expiresAtMs || 0)),
      active: true,
      grantType: params.grantType,
      createdBy: params.adminUid,
      createdByEmail: params.adminEmail.slice(0, 120),
      updatedAt: serverTimestamp(),
    });
  } else {
    await setDoc(ref, {
      identifier,
      identifierType: isEmail ? 'email' : 'uid',
      note: params.note.trim().slice(0, 160),
      expiresAtMs: Math.max(0, Math.floor(params.expiresAtMs || 0)),
      active: true,
      grantType: params.grantType,
      createdBy: params.adminUid,
      createdByEmail: params.adminEmail.slice(0, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  await appendSubscriptionAudit({
    changedBy: params.adminUid,
    changedByEmail: params.adminEmail,
    action: existing.exists() ? 'ALLOWLIST_UPDATE' : 'ALLOWLIST_ADD',
    previousValue: existing.exists() ? identifier : 'none',
    newValue: `${identifier} (${params.grantType}, exp=${params.expiresAtMs > 0 ? new Date(params.expiresAtMs).toISOString().slice(0, 10) : 'sem validade'})`,
    note: params.note,
  });
}

export async function removePremiumAllowlistEntry(params: {
  entry: PremiumAllowlistEntry;
  adminUid: string;
  adminEmail: string;
}): Promise<void> {
  await deleteDoc(doc(db, 'premiumAllowlist', params.entry.id));
  await appendSubscriptionAudit({
    changedBy: params.adminUid,
    changedByEmail: params.adminEmail,
    action: 'ALLOWLIST_REVOKE',
    previousValue: `${params.entry.identifier} (${params.entry.grantType})`,
    newValue: 'revoked',
    note: params.entry.note,
  });
}
