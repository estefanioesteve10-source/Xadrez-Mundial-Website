export interface PlayerProfile {
  userId: string;
  displayName: string;
  countryCode: string;
  countryName: string;
  locality: string;
  elo: number;
  bestElo: number;
  rankingMonth: string;
  monthlyFirstPlaces: number;
  monthlySecondPlaces: number;
  monthlyThirdPlaces: number;
  awardedTitleMonths: string[];
  worldCupPoints: number;
  wins: number;
  draws: number;
  losses: number;
  matchesPlayed: number;
  qualifiedGlobal: boolean;
  nationalChampion: boolean;
  visibility: string;
}

export interface MonthlyRankingArchive {
  id: string;
  monthKey: string;
  firstUserId: string;
  firstDisplayName: string;
  firstCountryCode: string;
  firstElo: number;
  firstPoints: number;
  secondUserId: string;
  secondDisplayName: string;
  secondCountryCode: string;
  secondElo: number;
  secondPoints: number;
  thirdUserId: string;
  thirdDisplayName: string;
  thirdCountryCode: string;
  thirdElo: number;
  thirdPoints: number;
  closedBy: string;
  closedAtMs: number;
}

export type CompetitionStatus = 'OPEN' | 'IN_PROGRESS' | 'FINISHED';
export type CompetitionType =
  | 'WORLD_CUP'
  | 'NATIONS_LEAGUE'
  | 'CONFEDERATIONS'
  | 'LOCAL_QUALIFIER'
  | 'CUSTOM_LEAGUE'
  | 'DYNAMIC_30D';

export type CompetitionPhase =
  | 'QUALIFIERS'
  | 'GROUP_STAGE'
  | 'ROUND_OF_16'
  | 'QUARTER_FINALS'
  | 'SEMI_FINALS'
  | 'FINAL';

export interface Competition {
  id: string;
  title: string;
  compType: CompetitionType;
  scope: 'GLOBAL' | 'LOCAL';
  countryCode: string;
  countryName: string;
  phase: CompetitionPhase;
  timeControlLabel: string;
  baseSeconds: number;
  incrementSeconds: number;
  status: CompetitionStatus;
  visibility: string;
  participantCount: number;
  activeParticipantCount: number;
  reserveCount: number;
  createdBy: string;
  winnerMode: 'MULTI_WINNER' | 'WINNER_TAKES_ALL' | 'TOP_RANKED_DEADLINE';
  startingBalance: number;
  matchStakeBalance: number;
  lossPointsPenalty: number;
  maxInactivityDays: number;
  startAtMs: number;
  endAtMs: number;
  prize1st: string;
  prize2nd: string;
  prize3rd: string;
  prizeCurrency: 'AOA' | 'BRL' | 'USD' | 'EUR' | 'FICHAS';
  totalPoolBalance: number;
  totalInvestment: number;
  guaranteedPrizePool: number;
  expectedParticipants: number;
  winnerPlaces: 1 | 2 | 3;
  phase1StakeBalance: number;
  phase2StakeBalance: number;
  sizingMode: 'BY_BUDGET' | 'BY_PLAYERS';
  eligibilityMode: 'OPEN' | 'MIN_SCORE' | 'TOP_COUNTRY' | 'COMBINED_AND' | 'COMBINED_OR';
  minScoreRequired: number;
  scoreMetric: 'ELO' | 'WORLD_CUP_POINTS';
  topCountryRankLimit: number;
  eligibleCountryCodes: string[];
  balanceSource: 'ADMIN_GRANTED' | 'USER_BALANCE';
  retentionFeePercent: number;
  entryType: 'FREE' | 'FIXED_TICKET';
  entryFeeAmount: number;
  entryFeeCurrency: 'AOA' | 'BRL' | 'EUR' | 'USD';
  googlePlayProductId: string;
  localBankIban: string;
  localMulticaixaNumber: string;
  localAccountHolder: string;
  scheduleMode: 'FREE_MATCHMAKING' | 'ROUND_ROBIN_2D';
  roundIntervalDays: number;
  scheduleGenerated: boolean;
  totalRounds: number;
  requiredSubscriptionPlan: 'NONE' | 'BRONZE' | 'PRATA' | 'OURO';
  worldAutoFillFromCountries: boolean;
  winnerUids: string[];
}

export interface CompetitionEntry {
  competitionId: string;
  userId: string;
  displayName: string;
  countryCode: string;
  countryName: string;
  locality: string;
  groupName: string;
  points: number;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  elo: number;
  qualified: boolean;
  leagueBalance: number;
  eliminated: boolean;
  eliminatedReason: string;
  lastChallengeActivityAtMs: number;
  winnerRank: number; // 0, 1, 2, 3
  participantStatus: 'ATIVO' | 'RESERVA' | 'ELIMINADO' | 'DESCLASSIFICADO_WO';
  reserveOrder: number;
  woCount: number;
  eligibilityReason: string;
  paymentTransactionId: string;
  entryPaymentStatus: 'FREE' | 'PAID' | 'CREDIT_APPLIED' | 'REFUND_CREDIT_ISSUED';
  reserveRefundGuaranteed: boolean;
}

export interface CompetitionFixture {
  id: string;
  competitionId: string;
  roundNumber: number;
  scheduledAtMs: number;
  dueAtMs: number;
  whiteUserId: string;
  whiteName: string;
  whiteCountry: string;
  blackUserId: string;
  blackName: string;
  blackCountry: string;
  matchId: string;
  status: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'BYE';
  winnerId: string;
  resultLabel: string;
}

export interface CompetitionMessage {
  id: string;
  competitionId: string;
  senderId: string;
  senderName: string;
  countryCode: string;
  text: string;
  createdAtMs: number;
}

export interface OnlineMatch {
  id: string;
  whiteId: string;
  whiteName: string;
  whiteCountry: string;
  blackId: string;
  blackName: string;
  blackCountry: string;
  participantUids: string[];
  visibility: 'OPEN' | 'PRIVATE';
  matchType: 'CHAMPIONSHIP' | 'LOCAL_QUALIFIER' | 'PRIVATE_FRIEND' | 'RANKED';
  competitionId: string;
  fixtureId: string;
  groupName: string;
  phase: string;
  fen: string;
  moves: string[];
  turn: 'WHITE' | 'BLACK';
  status: 'WAITING' | 'ACTIVE' | 'FINISHED' | 'CANCELLED';
  winnerId: string;
  resultReason: string;
  baseSeconds: number;
  incrementSeconds: number;
  whiteTimeMs: number;
  blackTimeMs: number;
  drawOfferBy: string;
  lastMoveAtMs: number;
  createdAtMs: number;
}

export interface FriendshipRecord {
  id: string;
  requesterId: string;
  requesterName: string;
  requesterCountry: string;
  addresseeId: string;
  addresseeName: string;
  addresseeCountry: string;
  participantUids: string[];
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED';
}

export type PayoutMethod =
  | 'NONE'
  | 'PIX'
  | 'MBWAY'
  | 'MULTICAIXA'
  | 'PAYPAL'
  | 'BANK_TRANSFER'
  | 'DIGITAL_WALLET';

export interface WalletAccount {
  userId: string;
  arenaCoins: number;
  totalWinningsCoins: number;
  totalWageredCoins: number;
  betsWon: number;
  betsLost: number;
  payoutMethod: PayoutMethod;
  payoutKey: string;
  accountHolderName: string;
  payoutNote: string;
  reserveCreditAmount: number;
  reserveCreditCurrency: 'AOA' | 'BRL' | 'EUR' | 'USD';
}

export interface MatchWager {
  id: string;
  creatorId: string;
  creatorName: string;
  creatorCountry: string;
  opponentId: string;
  opponentName: string;
  opponentCountry: string;
  participantUids: string[];
  visibility: 'OPEN' | 'PRIVATE';
  wagerMode: 'DUEL_MATCH' | 'MATCH_SIDE_P2P';
  matchId: string;
  targetLabel: string;
  creatorPick: 'CREATOR' | 'WHITE' | 'BLACK';
  opponentPick: 'OPPONENT' | 'WHITE' | 'BLACK';
  stakeCoins: number;
  appFeePercent: number;
  status: 'OPEN' | 'ACCEPTED' | 'SETTLED' | 'CANCELLED';
  winnerId: string;
  settledBy: string;
  claimedUids: string[];
  createdAtMs: number;
}

export type PaymentMethodCode =
  | 'GOOGLE_PLAY_BILLING'
  | 'STRIPE_CHECKOUT_MBWAY'
  | 'STRIPE_CHECKOUT_PIX'
  | 'STRIPE_CHECKOUT_CARD'
  | 'MULTICAIXA_EXPRESS'
  | 'BANK_TRANSFER_IBAN'
  | 'RESERVE_CREDIT'
  | 'WALLET_COINS';

export type PaymentProviderId = 'GOOGLE_PLAY' | 'STRIPE_WEB' | 'LOCAL_ASSISTED' | 'PLATFORM_CREDIT';

export type PaymentStatus =
  | 'PENDING_PROOF'
  | 'AWAITING_ADMIN_APPROVAL'
  | 'PENDING_BACKEND_VALIDATION'
  | 'APPROVED'
  | 'REJECTED'
  | 'REFUND_CREDIT_ISSUED'
  | 'REFUNDED';

export interface PaymentTransaction {
  id: string;
  referenceCode: string;
  competitionId: string; // compId or 'WALLET_DEPOSIT' | 'SUBSCRIPTION' | 'DONATION'
  competitionTitle: string;
  userId: string;
  displayName: string;
  countryCode: string;
  currency: 'AOA' | 'BRL' | 'EUR' | 'USD';
  amount: number;
  paymentMethod: PaymentMethodCode;
  providerId: PaymentProviderId;
  status: PaymentStatus;
  proofUrl: string;
  proofFileName: string;
  proofMimeType: string;
  proofSizeBytes: number;
  proofImageBase64: string;
  externalToken: string;
  targetSlotType: 'ATIVO' | 'RESERVA' | 'WALLET_DEPOSIT' | 'SUBSCRIPTION' | 'DONATION';
  reserveRefundGuaranteed: boolean;
  walletCredited: boolean;
  adminNote: string;
  reviewedBy: string;
  createdAtMs: number;
}

export interface LeagueNotification {
  id: string;
  competitionId: string;
  competitionTitle: string;
  userId: string;
  displayName: string;
  countryCode: string;
  countryRank: number;
  playerScore: number;
  eligibilityReason: string;
  status:
    | 'PENDING'
    | 'ACCEPTED_ACTIVE'
    | 'ACCEPTED_RESERVE'
    | 'DECLINED'
    | 'PAYMENT_APPROVED'
    | 'PAYMENT_REJECTED'
    | 'RESERVE_REFUND_CREDIT';
  winnerPlaces: 1 | 2 | 3;
  totalInvestment: number;
  startingBalance: number;
  prizeCurrency: 'AOA' | 'BRL' | 'USD' | 'EUR' | 'FICHAS';
  entryType: 'FREE' | 'FIXED_TICKET';
  entryFeeAmount: number;
  entryFeeCurrency: 'AOA' | 'BRL' | 'EUR' | 'USD';
  guaranteedPrizePool: number;
  createdAtMs: number;
}

export interface ClubSubscription {
  userId: string;
  displayName: string;
  planId: 'NONE' | 'BRONZE' | 'PRATA' | 'OURO';
  status: 'ACTIVE' | 'CANCELLED' | 'INACTIVE';
  priceEur: number;
  monthlyCoins: number;
  adFree: boolean;
  startedAtMs: number;
  expiresAtMs: number;
  lastCoinGrantAtMs: number;
  paymentMethod: string;
}

export interface CoinExchangeRates {
  coinsPerEur: number;
  coinsPerUsd: number;
  coinsPerBrl: number;
  coinsPer1000Aoa: number;
}

export const DEFAULT_COIN_EXCHANGE_RATES: CoinExchangeRates = {
  coinsPerEur: 100,
  coinsPerUsd: 92,
  coinsPerBrl: 16,
  coinsPer1000Aoa: 100,
};

export interface PlatformConfig {
  duelFeePercent: number;
  bronzePriceEur: number;
  bronzeMonthlyCoins: number;
  silverPriceEur: number;
  silverMonthlyCoins: number;
  goldPriceEur: number;
  goldMonthlyCoins: number;
  ibanEnabled: boolean;
  multicaixaExpressEnabled: boolean;
  localAccountHolder: string;
  localBankIban: string;
  localMulticaixaNumber: string;
  updatedBy: string;
}

export const DEFAULT_PLATFORM_CONFIG: PlatformConfig = {
  duelFeePercent: 5,
  bronzePriceEur: 3,
  bronzeMonthlyCoins: 330,
  silverPriceEur: 7,
  silverMonthlyCoins: 840,
  goldPriceEur: 15,
  goldMonthlyCoins: 1950,
  ibanEnabled: true,
  multicaixaExpressEnabled: true,
  localAccountHolder: 'Estefanio Esteve — Xadrez Mundial',
  localBankIban: 'AO06 0040 0000 1234 5678 9012 3',
  localMulticaixaNumber: '+244 923 000 000',
  updatedBy: '',
};

export interface PartnerAd {
  id: string;
  partnerName: string;
  title: string;
  subtitle: string;
  ctaText: string;
  targetUrl: string;
  badgeText: string;
  active: boolean;
  displayOrder: number;
  createdBy: string;
}

export interface LeagueWinnerRecord {
  userId: string;
  competitionId: string;
  competitionTitle: string;
  displayName: string;
  rank: 1 | 2 | 3;
  prizeAmount: number;
  prizeCurrency: 'AOA' | 'BRL' | 'USD' | 'EUR' | 'FICHAS';
  prizeCredited: boolean;
  wallet?: WalletAccount | null;
  player?: PlayerProfile | null;
}

export interface PlatformRevenueEntry {
  id: string;
  category: 'DUEL_FEE' | 'SUBSCRIPTION' | 'DONATION' | 'TOURNAMENT_FEE';
  amountCoins: number;
  amountEurCents: number;
  currency: 'AOA' | 'BRL' | 'EUR' | 'USD';
  userId: string;
  userName: string;
  referenceId: string;
  description: string;
  createdAtMs: number;
}

export type ThemePreference = 'SYSTEM' | 'DARK' | 'LIGHT';
export type NavTab = 'ARENA' | 'COMPETITIONS' | 'RANKING' | 'FRIENDS' | 'TRAINING';

export const WALLET_COIN_PACKAGES = [
  { id: 'coins_200', coins: 200, priceEur: 2, bonusPercent: 0, label: 'Pacote Inicial', bonusLabel: '' },
  { id: 'coins_600', coins: 550, priceEur: 5, bonusPercent: 10, label: 'Pacote Clube', bonusLabel: '+10% bônus' },
  { id: 'coins_1500', coins: 1150, priceEur: 10, bonusPercent: 15, label: 'Pacote Mestre', bonusLabel: '+15% bônus' },
  { id: 'coins_3500', coins: 2400, priceEur: 20, bonusPercent: 20, label: 'Pacote Mundial', bonusLabel: '+20% bônus' },
];

export const ENTRY_FEE_COIN_RATE = 100; // 1 EUR ~= 100 Arena Coins
