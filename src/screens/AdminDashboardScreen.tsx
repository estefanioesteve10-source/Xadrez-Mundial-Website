import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Calendar,
  Check,
  Coins,
  Crown,
  Edit3,
  Eye,
  GitBranch,
  Mail,
  Megaphone,
  Plus,
  Send,
  Settings,
  ShieldCheck,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { AdminSubscriptionsAccessPanel } from '../components/AdminSubscriptionsAccessPanel';
import { CountryFlag } from '../components/CountryFlag';
import { WorldCupSimulatorModal } from '../components/WorldCupSimulatorModal';
import {
  DEFAULT_SUBSCRIPTION_ACCESS_CONFIG,
  PremiumAllowlistEntry,
  SubscriptionAccessAuditEntry,
  SubscriptionAccessConfig,
  SubscriptionAccessMode,
} from '../data/entitlements';
import { findCountryByCode, WORLD_COUNTRIES } from '../data/countries';
import {
  getCoinLeagueRoundStake,
  isCoinSurvivalLeague,
} from '../data/coinLeagueEngine';
import {
  calculateDynamicLeagueMetrics,
  findLinkedQualifier,
  findLinkedWorldCup,
  isDraftCompetition,
  isScheduledFuture,
} from '../data/dynamicLeagueCalculator';
import {
  WORLD_CUP_SLOT_TIERS,
  computeProportionalTopN,
  normalizeWorldCupSlots,
} from '../data/leagueScheduler';
import {
  CoinExchangeRates,
  Competition,
  CompetitionType,
  DEFAULT_COIN_EXCHANGE_RATES,
  LeagueWinnerRecord,
  MonthlyRankingArchive,
  PartnerAd,
  PaymentTransaction,
  PlatformConfig,
  PlatformRevenueEntry,
  PlayerProfile,
  WalletAccount,
} from '../data/models';
import { sortMonthlyRanking } from '../data/monthlyRankingEngine';
import {
  fetchEntriesOnce,
  fetchWinnerPayoutDetailsForAdmin,
} from '../data/repository';
import {
  DEFAULT_MARKET_FX_PER_EUR,
  MarketFxPerEur,
  computeClubPlanMonthlyCoins,
  fetchLiveMarketFxPerEur,
  floorCoins,
  roundUserPayment,
  syncCoinRatesFromCurrency,
} from '../payment/localCurrency';
import { formatFiatAmount } from '../payment/paymentProvider';

type AdminTab =
  | 'LEAGUES'
  | 'DYNAMIC_30D'
  | 'APPROVALS'
  | 'RANKING'
  | 'PRIZES'
  | 'FINANCE'
  | 'ADS'
  | 'SUBSCRIPTIONS'
  | 'CONTACT';

export function AdminDashboardScreen({
  adminUid,
  competitions,
  allPlayers,
  payments,
  archives,
  platformConfig,
  coinExchangeRates = DEFAULT_COIN_EXCHANGE_RATES,
  contactEmail = '',
  subscriptionAccessConfig = DEFAULT_SUBSCRIPTION_ACCESS_CONFIG,
  premiumAllowlist = [],
  subscriptionAccessAudit = [],
  partnerAds,
  winners,
  revenueEntries,
  onSwitchToPlayerView,
  onCreateCompetition,
  onUpdateCompetition,
  onPublishOrScheduleCompetition,
  onGenerateSchedule,
  onAdvanceKnockout,
  onPromoteQualifierToWorldCup,
  onExtend30D,
  onFinishCompetition,
  onDeleteCompetition,
  onReviewPayment,
  onSavePlatformConfig,
  onSaveCoinExchangeRates,
  onSaveContactEmail,
  onSaveSubscriptionAccessConfig,
  onUpsertAllowlist,
  onRemoveAllowlist,
  onCreateAd,
  onToggleAd,
  onDeleteAd,
  onMarkWinnerPaid,
}: {
  adminUid: string;
  competitions: Competition[];
  allPlayers: PlayerProfile[];
  payments: PaymentTransaction[];
  archives: MonthlyRankingArchive[];
  platformConfig: PlatformConfig;
  coinExchangeRates?: CoinExchangeRates;
  contactEmail?: string;
  subscriptionAccessConfig?: SubscriptionAccessConfig;
  premiumAllowlist?: PremiumAllowlistEntry[];
  subscriptionAccessAudit?: SubscriptionAccessAuditEntry[];
  partnerAds: PartnerAd[];
  winners: LeagueWinnerRecord[];
  revenueEntries: PlatformRevenueEntry[];
  onSwitchToPlayerView: () => void;
  onCreateCompetition: (form: {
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
  }) => Promise<void>;
  onUpdateCompetition: (params: {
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
  }) => Promise<void>;
  onPublishOrScheduleCompetition: (
    comp: Competition,
    startAtMs: number,
    linkedPartner?: Competition | null
  ) => Promise<void>;
  onGenerateSchedule: (comp: Competition) => Promise<void>;
  onAdvanceKnockout: (comp: Competition) => Promise<void>;
  onPromoteQualifierToWorldCup: (qualifier: Competition, worldCup: Competition) => Promise<void>;
  onExtend30D: (comp: Competition) => Promise<void>;
  onFinishCompetition: (comp: Competition) => Promise<void>;
  onDeleteCompetition: (compId: string) => Promise<void>;
  onReviewPayment: (
    tx: PaymentTransaction,
    status: 'APPROVED' | 'REJECTED' | 'REFUND_CREDIT_ISSUED',
    note: string
  ) => Promise<void>;
  onSavePlatformConfig: (cfg: PlatformConfig) => Promise<void>;
  onSaveCoinExchangeRates?: (rates: CoinExchangeRates) => Promise<void>;
  onSaveContactEmail?: (email: string) => Promise<void>;
  onSaveSubscriptionAccessConfig?: (params: {
    subscriptions_mode: SubscriptionAccessMode;
    paywall_enabled: boolean;
    note?: string;
  }) => Promise<void>;
  onUpsertAllowlist?: (params: {
    identifier: string;
    note: string;
    expiresAtMs: number;
    grantType: 'allowlist' | 'manual_override';
  }) => Promise<void>;
  onRemoveAllowlist?: (entry: PremiumAllowlistEntry) => Promise<void>;
  onCreateAd: (ad: {
    partnerName: string;
    title: string;
    subtitle: string;
    ctaText: string;
    targetUrl: string;
    badgeText: string;
    displayOrder: number;
  }) => Promise<void>;
  onToggleAd: (ad: PartnerAd) => Promise<void>;
  onDeleteAd: (adId: string) => Promise<void>;
  onMarkWinnerPaid: (winnerUid: string) => Promise<void>;
}) {
  const [tab, setTab] = useState<AdminTab>('LEAGUES');
  const [busy, setBusy] = useState(false);

  // League Create / Edit Form
  const [editingComp, setEditingComp] = useState<Competition | null>(null);
  const [title, setTitle] = useState('Copa do Mundo • Temporada Oficial');
  const [compType, setCompType] = useState<CompetitionType>('WORLD_CUP');
  const [scope, setScope] = useState<'GLOBAL' | 'LOCAL'>('GLOBAL');
  const [countryCode, setCountryCode] = useState('AO');
  const [entryType, setEntryType] = useState<'FREE' | 'FIXED_TICKET'>('FIXED_TICKET');
  const [entryFeeAmount, setEntryFeeAmount] = useState(10);
  const [entryFeeCurrency, setEntryFeeCurrency] = useState<'AOA' | 'BRL' | 'EUR' | 'USD'>('EUR');
  const [expectedParticipants, setExpectedParticipants] = useState(32);
  const [winnerPlaces, setWinnerPlaces] = useState<1 | 2 | 3>(3);
  const [retentionFeePercent, setRetentionFeePercent] = useState(15);
  const [enableWorldCupQualifier, setEnableWorldCupQualifier] = useState(true);
  const [topCountryRankLimit, setTopCountryRankLimit] = useState(2);
  const [roundIntervalDays, setRoundIntervalDays] = useState(2);
  const [scheduledStartInput, setScheduledStartInput] = useState('');
  const [reqSubPlan, setReqSubPlan] = useState<'NONE' | 'BRONZE' | 'PRATA' | 'OURO'>('NONE');
  const [coinLeagueMode, setCoinLeagueMode] = useState(false);
  const [startingBalance, setStartingBalance] = useState(1000);

  // Optional sponsor prizes (never required to create any league)
  const [enableSponsorPrizes, setEnableSponsorPrizes] = useState(false);
  const [sponsorCashBonus, setSponsorCashBonus] = useState(0);
  const [sponsorPrize1st, setSponsorPrize1st] = useState('');
  const [sponsorPrize2nd, setSponsorPrize2nd] = useState('');
  const [sponsorPrize3rd, setSponsorPrize3rd] = useState('');

  // World Cup / League Group & Bracket Simulator modal
  const [simulatorOpen, setSimulatorOpen] = useState(false);

  function msToDateTimeLocal(ms: number): string {
    if (!ms || ms <= 0) return '';
    const d = new Date(ms);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
      d.getHours()
    )}:${pad(d.getMinutes())}`;
  }

  function parseDateTimeLocal(val: string): number {
    if (!val.trim()) return 0;
    const ms = new Date(val).getTime();
    return Number.isFinite(ms) && ms > 0 ? ms : 0;
  }

  function formatDateTimePt(ms: number): string {
    if (!ms || ms <= 0) return '—';
    return new Date(ms).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function startEditingCompetition(c: Competition) {
    setEditingComp(c);
    setTitle(c.title);
    setCompType(c.compType);
    setScope(c.scope);
    setCountryCode(c.countryCode || 'AO');
    setEntryType(c.entryType);
    setEntryFeeAmount(c.entryFeeAmount);
    setEntryFeeCurrency(c.entryFeeCurrency);
    setExpectedParticipants(c.expectedParticipants || 32);
    setWinnerPlaces(c.winnerPlaces || 3);
    setRetentionFeePercent(c.retentionFeePercent ?? 15);
    const hasLinkedQual = Boolean(findLinkedQualifier(c, competitions));
    setEnableWorldCupQualifier(hasLinkedQual);
    setTopCountryRankLimit(
      c.topCountryRankLimit || computeProportionalTopN(c.expectedParticipants || 32)
    );
    setRoundIntervalDays(c.roundIntervalDays || 2);
    setScheduledStartInput(msToDateTimeLocal(c.startAtMs));
    setReqSubPlan(c.requiredSubscriptionPlan || 'NONE');
    setCoinLeagueMode(isCoinSurvivalLeague(c));
    setStartingBalance(c.startingBalance || 1000);
    const hasSponsors = Boolean(
      c.guaranteedPrizePool > 0 || c.prize1st || c.prize2nd || c.prize3rd
    );
    setEnableSponsorPrizes(hasSponsors);
    setSponsorCashBonus(c.guaranteedPrizePool || 0);
    setSponsorPrize1st(c.prize1st || '');
    setSponsorPrize2nd(c.prize2nd || '');
    setSponsorPrize3rd(c.prize3rd || '');
  }

  function resetCreateForm() {
    setEditingComp(null);
    setTitle('Copa do Mundo • Temporada Oficial');
    setCompType('WORLD_CUP');
    setScope('GLOBAL');
    setEntryType('FIXED_TICKET');
    setEntryFeeAmount(10);
    setEntryFeeCurrency('EUR');
    setExpectedParticipants(32);
    setWinnerPlaces(3);
    setRetentionFeePercent(15);
    setEnableWorldCupQualifier(true);
    setTopCountryRankLimit(2);
    setRoundIntervalDays(2);
    setScheduledStartInput('');
    setReqSubPlan('NONE');
    setCoinLeagueMode(false);
    setStartingBalance(1000);
    setEnableSponsorPrizes(false);
    setSponsorCashBonus(0);
    setSponsorPrize1st('');
    setSponsorPrize2nd('');
    setSponsorPrize3rd('');
  }

  // Proof inspect & admin note
  const [proofPreviewTx, setProofPreviewTx] = useState<PaymentTransaction | null>(null);
  const [adminNote, setAdminNote] = useState('');

  // Config edit state
  const [cfgDraft, setCfgDraft] = useState<PlatformConfig>(platformConfig);
  const [ratesDraft, setRatesDraft] = useState<CoinExchangeRates>(coinExchangeRates);
  const [contactEmailDraft, setContactEmailDraft] = useState<string>(contactEmail);
  const [syncCoinParity, setSyncCoinParity] = useState(true);
  const [marketFx, setMarketFx] = useState<MarketFxPerEur>(DEFAULT_MARKET_FX_PER_EUR);
  const [fxStatusNote, setFxStatusNote] = useState('');

  useEffect(() => {
    setCfgDraft(platformConfig);
  }, [platformConfig]);

  useEffect(() => {
    setRatesDraft(coinExchangeRates);
  }, [coinExchangeRates]);

  useEffect(() => {
    setContactEmailDraft(contactEmail);
  }, [contactEmail]);

  function handleCoinRateChange(
    currency: 'EUR' | 'USD' | 'BRL' | 'AOA1K',
    rawVal: number
  ) {
    const val = floorCoins(rawVal);
    if (syncCoinParity) {
      setRatesDraft(syncCoinRatesFromCurrency(currency, val, marketFx));
      return;
    }
    if (currency === 'EUR') setRatesDraft({ ...ratesDraft, coinsPerEur: val });
    else if (currency === 'USD') setRatesDraft({ ...ratesDraft, coinsPerUsd: val });
    else if (currency === 'BRL') setRatesDraft({ ...ratesDraft, coinsPerBrl: val });
    else setRatesDraft({ ...ratesDraft, coinsPer1000Aoa: val });
  }

  async function handleRefreshMarketFx() {
    setBusy(true);
    try {
      const { fx, live } = await fetchLiveMarketFxPerEur();
      setMarketFx(fx);
      setRatesDraft(syncCoinRatesFromCurrency('EUR', ratesDraft.coinsPerEur, fx));
      setFxStatusNote(
        live
          ? `Cotação atualizada ao vivo: 1 EUR = $${fx.USD} • R$ ${fx.BRL} • ${fx.AOA.toLocaleString('pt-PT')} Kz`
          : 'Usando cotação de referência padrão.'
      );
    } finally {
      setBusy(false);
    }
  }

  // Partner Ad Create state
  const [adPartner, setAdPartner] = useState('');
  const [adTitle, setAdTitle] = useState('');
  const [adSub, setAdSub] = useState('');
  const [adUrl, setAdUrl] = useState('https://');
  const [adCta, setAdCta] = useState('Acessar');

  // Winner payout wallet details cache
  const [winnerWallets, setWinnerWallets] = useState<Record<string, WalletAccount | null>>({});

  async function runBusy(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  }

  async function submitLeagueForm(publishNow: boolean) {
    const country = findCountryByCode(countryCode);
    const isWorldCup = compType === 'WORLD_CUP';
    const effectiveScope = isWorldCup ? 'GLOBAL' : scope;
    const effectiveWinnerPlaces: 1 | 2 | 3 = isWorldCup ? 3 : winnerPlaces;
    const effectiveSponsorCash = enableSponsorPrizes ? Math.max(0, Math.round(sponsorCashBonus)) : 0;
    const scheduledMs = parseDateTimeLocal(scheduledStartInput);

    if (editingComp) {
      const partner =
        editingComp.compType === 'WORLD_CUP'
          ? findLinkedQualifier(editingComp, competitions)
          : findLinkedWorldCup(editingComp, competitions);
      const nextStartAtMs = !publishNow
        ? 0
        : scheduledMs > 0
        ? scheduledMs
        : editingComp.startAtMs > 0
        ? editingComp.startAtMs
        : Date.now();

      await runBusy(async () => {
        await onUpdateCompetition({
          competition: editingComp,
          linkedPartner: partner,
          title,
          timeControlLabel: editingComp.timeControlLabel || '5+2',
          baseSeconds: editingComp.baseSeconds || 300,
          incrementSeconds: editingComp.incrementSeconds ?? 2,
          expectedParticipants,
          winnerPlaces: effectiveWinnerPlaces,
          entryType: coinLeagueMode ? 'FIXED_TICKET' : entryType,
          entryFeeAmount: coinLeagueMode ? 0 : entryType === 'FREE' ? 0 : entryFeeAmount,
          entryFeeCurrency,
          guaranteedPrizePool: effectiveSponsorCash,
          prizeCurrency: coinLeagueMode ? 'FICHAS' : entryFeeCurrency,
          retentionFeePercent,
          roundIntervalDays: Math.max(1, roundIntervalDays),
          requiredSubscriptionPlan: reqSubPlan,
          prize1st: enableSponsorPrizes ? sponsorPrize1st.trim() : '',
          prize2nd: enableSponsorPrizes ? sponsorPrize2nd.trim() : '',
          prize3rd: enableSponsorPrizes ? sponsorPrize3rd.trim() : '',
          topCountryRankLimit: isWorldCup ? Math.max(1, topCountryRankLimit) : editingComp.topCountryRankLimit,
          startingBalance: coinLeagueMode ? Math.max(40, Math.round(startingBalance)) : undefined,
          startAtMs: nextStartAtMs,
        });
        resetCreateForm();
      });
      return;
    }

    await runBusy(async () => {
      await onCreateCompetition({
        createdBy: adminUid,
        title,
        compType,
        scope: effectiveScope,
        countryCode: effectiveScope === 'LOCAL' ? country.code : '',
        countryName: effectiveScope === 'LOCAL' ? country.name : 'Global',
        timeControlLabel: '5+2',
        baseSeconds: 300,
        incrementSeconds: 2,
        expectedParticipants,
        winnerPlaces: effectiveWinnerPlaces,
        entryType: coinLeagueMode ? 'FIXED_TICKET' : entryType,
        entryFeeAmount: coinLeagueMode ? 0 : entryType === 'FREE' ? 0 : entryFeeAmount,
        entryFeeCurrency,
        guaranteedPrizePool: effectiveSponsorCash,
        prizeCurrency: coinLeagueMode ? 'FICHAS' : entryFeeCurrency,
        retentionFeePercent,
        scheduleMode: 'ROUND_ROBIN_2D',
        roundIntervalDays: Math.max(1, roundIntervalDays),
        requiredSubscriptionPlan: reqSubPlan,
        prize1st: enableSponsorPrizes ? sponsorPrize1st.trim() : '',
        prize2nd: enableSponsorPrizes ? sponsorPrize2nd.trim() : '',
        prize3rd: enableSponsorPrizes ? sponsorPrize3rd.trim() : '',
        eligibilityMode: isWorldCup && enableWorldCupQualifier ? 'TOP_COUNTRY' : 'OPEN',
        minScoreRequired: 0,
        topCountryRankLimit:
          isWorldCup && enableWorldCupQualifier
            ? Math.max(1, topCountryRankLimit)
            : 0,
        startingBalance: coinLeagueMode ? Math.max(40, Math.round(startingBalance)) : 1000,
        balanceSource: coinLeagueMode ? 'USER_BALANCE' : 'ADMIN_GRANTED',
        createQualifier: isWorldCup ? enableWorldCupQualifier : false,
        publishNow,
        scheduledStartAtMs: scheduledMs > 0 ? scheduledMs : undefined,
      });
      resetCreateForm();
    });
  }

  async function handleCreateLeague(e: React.FormEvent) {
    e.preventDefault();
    await submitLeagueForm(true);
  }

  const previewGross =
    entryType === 'FIXED_TICKET' && entryFeeAmount > 0
      ? Math.max(0, expectedParticipants) * Math.max(0, entryFeeAmount)
      : 0;
  const previewAppFee = Math.round(
    previewGross * (Math.min(50, Math.max(0, retentionFeePercent)) / 100)
  );
  const previewSponsorCash = enableSponsorPrizes ? Math.max(0, Math.round(sponsorCashBonus)) : 0;
  const previewNetPool = Math.max(0, previewGross - previewAppFee) + previewSponsorCash;
  const preview1st = Math.round(previewNetPool * 0.55);
  const preview2nd = Math.round(previewNetPool * 0.30);
  const preview3rd = Math.max(0, previewNetPool - preview1st - preview2nd);

  const manualLocalPayments = payments.filter((p) => p.providerId === 'LOCAL_ASSISTED');
  const automaticProviderPayments = payments.filter((p) => p.providerId !== 'LOCAL_ASSISTED');
  const pendingApprovals = manualLocalPayments.filter(
    (p) => p.status === 'AWAITING_ADMIN_APPROVAL'
  );
  const rankedMonthly = useMemo(() => sortMonthlyRanking(allPlayers), [allPlayers]);

  const totalRevenueEurCents = revenueEntries.reduce((acc, r) => acc + r.amountEurCents, 0);

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
      <header className="rounded-3xl border border-[var(--gold-accent)]/40 bg-[var(--surface-charcoal)] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[var(--gold-soft)] text-[var(--gold-accent)] flex items-center justify-center">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-[var(--gold-accent)]">
              Painel Administrativo • Xadrez Mundial
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Controle completo de Ligas, Aprovações, Premiações, Receitas & Anúncios
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onSwitchToPlayerView}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--gold-accent)] text-[#111318] text-xs font-bold hover:opacity-90 cursor-pointer"
        >
          <Eye className="w-4 h-4" />
          <span>Ver como Jogador</span>
        </button>
      </header>

      {/* 9 Admin Tabs */}
      <nav className="flex flex-wrap gap-2">
        {[
          { id: 'LEAGUES', label: 'Ligas', icon: Trophy },
          { id: 'DYNAMIC_30D', label: 'Dinâmica 30D', icon: BarChart3 },
          { id: 'APPROVALS', label: `Aprovações (${pendingApprovals.length})`, icon: Check },
          { id: 'RANKING', label: 'Ranking', icon: Award },
          { id: 'PRIZES', label: `Prêmios (${winners.length})`, icon: Crown },
          { id: 'FINANCE', label: 'Financeiro', icon: Settings },
          { id: 'ADS', label: `Anúncios (${partnerAds.length})`, icon: Megaphone },
          {
            id: 'SUBSCRIPTIONS',
            label:
              subscriptionAccessConfig.subscriptions_mode !== 'enforced' ||
              !subscriptionAccessConfig.paywall_enabled
                ? 'Assinaturas & Acesso ⚠'
                : 'Assinaturas & Acesso',
            icon: ShieldCheck,
          },
          { id: 'CONTACT', label: 'Contacto', icon: Mail },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as AdminTab)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                active
                  ? 'bg-[var(--gold-accent)] text-[#111318]'
                  : 'bg-[var(--surface-charcoal)] border border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* TAB 1: LEAGUES */}
      {tab === 'LEAGUES' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreateLeague}
            className="lg:col-span-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[var(--gold-accent)]">
                {editingComp ? 'Editar Competição / Liga' : 'Criar Competição / Liga'}
              </h2>
              {editingComp && (
                <button
                  type="button"
                  onClick={resetCreateForm}
                  className="text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Cancelar edição
                </button>
              )}
            </div>
            <input
              type="text"
              required
              value={title}
              maxLength={80}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Título do torneio"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3.5 py-2.5 text-xs"
            />
            <div className="grid grid-cols-2 gap-2 text-xs">
              <select
                value={compType}
                disabled={Boolean(editingComp)}
                onChange={(e) => {
                  const next = e.target.value as CompetitionType;
                  setCompType(next);
                  if (next === 'WORLD_CUP') {
                    setCoinLeagueMode(false);
                    setScope('GLOBAL');
                    setWinnerPlaces(3);
                    const norm = normalizeWorldCupSlots(expectedParticipants);
                    setExpectedParticipants(norm);
                    setTopCountryRankLimit(computeProportionalTopN(norm));
                  } else if (next === 'DYNAMIC_30D') {
                    setCoinLeagueMode(true);
                    if (title.includes('Copa do Mundo')) {
                      setTitle('Liga de Moedas • Sobrevivência 30D');
                    }
                  } else {
                    setCoinLeagueMode(false);
                  }
                }}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3 py-2.5 disabled:opacity-60"
              >
                <option value="WORLD_CUP">Copa do Mundo</option>
                <option value="DYNAMIC_30D">Liga de Moedas • Sobrevivência 30D</option>
                <option value="LOCAL_QUALIFIER">Classificatória Nacional</option>
                <option value="NATIONS_LEAGUE">Liga das Nações</option>
                <option value="CUSTOM_LEAGUE">Liga Personalizada</option>
              </select>
              <select
                value={compType === 'WORLD_CUP' ? 'GLOBAL' : scope}
                disabled={compType === 'WORLD_CUP' || Boolean(editingComp)}
                onChange={(e) => setScope(e.target.value as 'GLOBAL' | 'LOCAL')}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3 py-2.5 disabled:opacity-60"
              >
                <option value="GLOBAL">Global</option>
                <option value="LOCAL">País Específico</option>
              </select>
            </div>

            {compType === 'WORLD_CUP' && (
              <div className="rounded-xl border border-[var(--gold-accent)]/40 bg-[var(--gold-soft)]/50 p-3 space-y-2.5">
                <label className="flex items-center justify-between gap-2 text-xs font-bold text-[var(--gold-accent)] cursor-pointer">
                  <span>Criar Qualificação por País antes do Mundial (Opcional)</span>
                  <input
                    type="checkbox"
                    disabled={Boolean(editingComp)}
                    checked={enableWorldCupQualifier}
                    onChange={(e) => setEnableWorldCupQualifier(e.target.checked)}
                    className="w-4 h-4 accent-[var(--gold-accent)] cursor-pointer disabled:opacity-50"
                  />
                </label>

                {enableWorldCupQualifier ? (
                  <>
                    <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                      Será criada uma <strong>Qualificação</strong> aberta a todos com pagamento na
                      inscrição. Cada inscrito joga no próprio país e os{' '}
                      <strong>Top {topCountryRankLimit} de cada país</strong> (proporcional às{' '}
                      <strong>{expectedParticipants} vagas</strong>) avançam para o Mundial.
                    </p>
                    <div className="flex items-center justify-between gap-3">
                      <label className="text-xs font-semibold text-[var(--text-primary)]">
                        Classificados por país (Top N • proporcional):
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={64}
                        value={topCountryRankLimit}
                        onChange={(e) =>
                          setTopCountryRankLimit(Math.max(1, Math.min(64, Number(e.target.value) || 1)))
                        }
                        className="w-20 rounded-xl border border-[var(--gold-accent)]/50 bg-[var(--surface-charcoal)] px-3 py-1.5 text-xs font-bold text-center"
                      />
                    </div>
                  </>
                ) : (
                  <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                    <strong>Sem Qualificação:</strong> os jogadores se inscrevem e pagam diretamente
                    nesta Copa do Mundo (8 grupos de {Math.max(4, Math.floor(expectedParticipants / 8))},
                    passando metade de cada grupo para o mata-mata).
                  </p>
                )}
              </div>
            )}

            {scope === 'LOCAL' && compType !== 'WORLD_CUP' && (
              <select
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3 py-2.5 text-xs"
              >
                {WORLD_COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            )}

            {compType !== 'WORLD_CUP' && (
              <div className="rounded-xl border border-[var(--gold-accent)]/40 bg-[var(--gold-soft)]/45 p-3 space-y-2.5">
                <label className="flex items-center justify-between gap-2 text-xs font-bold text-[var(--gold-accent)] cursor-pointer">
                  <span>Liga Baseada em Moedas (25% → 75% → Escalonada 30D)</span>
                  <input
                    type="checkbox"
                    disabled={Boolean(editingComp)}
                    checked={coinLeagueMode}
                    onChange={(e) => setCoinLeagueMode(e.target.checked)}
                    className="w-4 h-4 accent-[var(--gold-accent)] cursor-pointer disabled:opacity-50"
                  />
                </label>

                {coinLeagueMode && (
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <label className="text-xs font-semibold text-[var(--text-primary)]">
                        Moedas iniciais por jogador:
                      </label>
                      <input
                        type="number"
                        min={40}
                        step={20}
                        value={startingBalance}
                        onChange={(e) =>
                          setStartingBalance(Math.max(40, Number(e.target.value) || 40))
                        }
                        className="w-28 rounded-xl border border-[var(--gold-accent)]/50 bg-[var(--surface-charcoal)] px-3 py-1.5 text-xs font-bold text-center text-[var(--gold-accent)]"
                      />
                    </div>
                    <div className="rounded-lg bg-[var(--surface-charcoal)]/80 p-2.5 text-[11px] text-[var(--text-secondary)] space-y-1">
                      <div>
                        • <strong>Rodada 1 (25%):</strong>{' '}
                        <strong className="text-[var(--gold-accent)]">
                          {Math.round(startingBalance * 0.25).toLocaleString('pt-PT')} moedas
                        </strong>{' '}
                        • <strong>Rodada 2 (75%):</strong>{' '}
                        <strong className="text-[var(--gold-accent)]">
                          {(startingBalance - Math.round(startingBalance * 0.25)).toLocaleString('pt-PT')} moedas
                        </strong>
                      </div>
                      <div>
                        • <strong>Rodada 3+:</strong> valor em jogo dobra a cada fase (
                        {startingBalance.toLocaleString('pt-PT')} →{' '}
                        {(startingBalance * 2).toLocaleString('pt-PT')}...) eliminando metade por
                        falta de moedas até completar <strong>30 dias</strong>.
                      </div>
                      <div>
                        • <strong>Espera de 10 min:</strong> presente vence W.O.; ausência dupla faz
                        ambos perderem as moedas. No final do mês, quem tiver moedas recebe na
                        carteira descontando a taxa do app ({retentionFeePercent}%).
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {!coinLeagueMode && (
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div>
                  <label className="text-[10px] text-[var(--text-secondary)]">Inscrição</label>
                  <select
                    value={entryType}
                    onChange={(e) => setEntryType(e.target.value as 'FREE' | 'FIXED_TICKET')}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-2.5 py-2"
                  >
                    <option value="FIXED_TICKET">Paga</option>
                    <option value="FREE">Gratuita</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-[var(--text-secondary)]">Valor Inscrição</label>
                  <input
                    type="number"
                    min={0}
                    disabled={entryType === 'FREE'}
                    value={entryType === 'FREE' ? 0 : entryFeeAmount}
                    onChange={(e) => setEntryFeeAmount(Math.max(0, Number(e.target.value)))}
                    placeholder="Valor"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3 py-2 disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-[var(--text-secondary)]">Moeda</label>
                  <select
                    value={entryFeeCurrency}
                    onChange={(e) =>
                      setEntryFeeCurrency(e.target.value as 'EUR' | 'BRL' | 'USD' | 'AOA')
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-2.5 py-2"
                  >
                    <option value="EUR">EUR (€)</option>
                    <option value="AOA">AOA (Kz)</option>
                    <option value="BRL">BRL (R$)</option>
                    <option value="USD">USD ($)</option>
                  </select>
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div>
                <label className="text-[10px] text-[var(--text-secondary)]">
                  Vagas Previstas {compType === 'WORLD_CUP' ? '(×2 • 8 grupos)' : ''}
                </label>
                {compType === 'WORLD_CUP' ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={expectedParticipants <= 32}
                      onClick={() => {
                        const next = Math.max(32, normalizeWorldCupSlots(expectedParticipants) / 2);
                        setExpectedParticipants(next);
                        setTopCountryRankLimit(computeProportionalTopN(next));
                      }}
                      className="px-2 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] text-[11px] font-bold disabled:opacity-40 cursor-pointer"
                      title="Dividir vagas por 2"
                    >
                      ÷2
                    </button>
                    <select
                      value={normalizeWorldCupSlots(expectedParticipants)}
                      onChange={(e) => {
                        const next = normalizeWorldCupSlots(Number(e.target.value));
                        setExpectedParticipants(next);
                        setTopCountryRankLimit(computeProportionalTopN(next));
                      }}
                      className="flex-1 min-w-0 rounded-xl border border-[var(--gold-accent)]/40 bg-[var(--surface-variant)] px-1.5 py-2 text-xs font-bold text-center"
                    >
                      {WORLD_CUP_SLOT_TIERS.map((tier) => (
                        <option key={tier} value={tier}>
                          {tier}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={expectedParticipants >= 512}
                      onClick={() => {
                        const next = Math.min(512, normalizeWorldCupSlots(expectedParticipants) * 2);
                        setExpectedParticipants(next);
                        setTopCountryRankLimit(computeProportionalTopN(next));
                      }}
                      className="px-2 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] text-[11px] font-bold disabled:opacity-40 cursor-pointer"
                      title="Dobrar vagas (×2)"
                    >
                      ×2
                    </button>
                  </div>
                ) : (
                  <input
                    type="number"
                    min={2}
                    value={expectedParticipants}
                    onChange={(e) => setExpectedParticipants(Math.max(2, Number(e.target.value)))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3 py-2"
                  />
                )}
              </div>
              <div>
                <label className="text-[10px] text-[var(--text-secondary)]">Taxa do App %</label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={retentionFeePercent}
                  onChange={(e) =>
                    setRetentionFeePercent(Math.min(50, Math.max(0, Number(e.target.value))))
                  }
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3 py-2"
                />
              </div>
              <div>
                <label className="text-[10px] text-[var(--text-secondary)]">Pódio</label>
                <select
                  value={compType === 'WORLD_CUP' ? 3 : winnerPlaces}
                  disabled={compType === 'WORLD_CUP'}
                  onChange={(e) => setWinnerPlaces(Number(e.target.value) as 1 | 2 | 3)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-2.5 py-2 disabled:opacity-60"
                >
                  <option value={1}>1 Vencedor</option>
                  <option value={2}>Top 2</option>
                  <option value={3}>Top 3 Pódio</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="text-[10px] text-[var(--text-secondary)]">Clube exigido</label>
                <select
                  value={reqSubPlan}
                  onChange={(e) =>
                    setReqSubPlan(e.target.value as 'NONE' | 'BRONZE' | 'PRATA' | 'OURO')
                  }
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3 py-2"
                >
                  <option value="NONE">Aberta (Sem Clube)</option>
                  <option value="BRONZE">Clube Bronze+</option>
                  <option value="PRATA">Clube Prata+</option>
                  <option value="OURO">Clube Ouro</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] text-[var(--text-secondary)]">
                  Rodadas a cada (dias)
                </label>
                <input
                  type="number"
                  min={1}
                  max={14}
                  value={roundIntervalDays}
                  onChange={(e) =>
                    setRoundIntervalDays(Math.min(14, Math.max(1, Number(e.target.value))))
                  }
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3 py-2"
                />
              </div>
            </div>

            <div className="text-xs space-y-1">
              <label className="text-[10px] text-[var(--text-secondary)] flex items-center gap-1">
                <Calendar className="w-3 h-3 text-[var(--gold-accent)]" />
                <span>
                  Data e hora de início{' '}
                  {compType === 'WORLD_CUP' && enableWorldCupQualifier ? 'da Qualificação ' : ''}
                  (opcional — deixe vazio para iniciar agora)
                </span>
              </label>
              <input
                type="datetime-local"
                value={scheduledStartInput}
                onChange={(e) => setScheduledStartInput(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3 py-2 text-xs text-[var(--text-primary)]"
              />
            </div>

            {/* Optional Sponsor Prizes (available for World Cup and any other league, never required) */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)]/50 p-3 space-y-2.5">
              <label className="flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer">
                <span>Prêmios de Patrocinadores (Opcional)</span>
                <input
                  type="checkbox"
                  checked={enableSponsorPrizes}
                  onChange={(e) => setEnableSponsorPrizes(e.target.checked)}
                  className="w-4 h-4 accent-[var(--gold-accent)] cursor-pointer"
                />
              </label>

              {enableSponsorPrizes && (
                <div className="space-y-2 text-xs pt-1">
                  <div>
                    <label className="text-[10px] text-[var(--text-secondary)]">
                      Bônus extra em dinheiro do patrocinador ({entryFeeCurrency})
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={sponsorCashBonus}
                      onChange={(e) => setSponsorCashBonus(Math.max(0, Number(e.target.value)))}
                      placeholder="0 (opcional)"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] px-3 py-2"
                    />
                  </div>
                  <input
                    type="text"
                    maxLength={80}
                    value={sponsorPrize1st}
                    onChange={(e) => setSponsorPrize1st(e.target.value)}
                    placeholder="Prêmio extra 1º lugar (ex.: Troféu + Relógio — opcional)"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] px-3 py-2"
                  />
                  <input
                    type="text"
                    maxLength={80}
                    value={sponsorPrize2nd}
                    onChange={(e) => setSponsorPrize2nd(e.target.value)}
                    placeholder="Prêmio extra 2º lugar (opcional)"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] px-3 py-2"
                  />
                  <input
                    type="text"
                    maxLength={80}
                    value={sponsorPrize3rd}
                    onChange={(e) => setSponsorPrize3rd(e.target.value)}
                    placeholder="Prêmio extra 3º lugar (opcional)"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] px-3 py-2"
                  />
                </div>
              )}
            </div>

            {/* Real-time Pool Formula Preview */}
            {(compType === 'WORLD_CUP' || entryType === 'FIXED_TICKET' || previewSponsorCash > 0) && (
              <div className="rounded-xl border border-[var(--emerald-accent)]/30 bg-[var(--surface-variant)]/70 p-3 space-y-1.5 text-[11px]">
                <div className="font-bold text-[var(--emerald-accent)]">
                  Simulação do Pote ({expectedParticipants} inscritos ×{' '}
                  {formatFiatAmount(entryType === 'FREE' ? 0 : entryFeeAmount, entryFeeCurrency)} −{' '}
                  {retentionFeePercent}% app)
                </div>
                <div className="text-[var(--text-secondary)]">
                  Líquido estimado:{' '}
                  <strong className="text-[var(--text-primary)]">
                    {formatFiatAmount(previewNetPool, entryFeeCurrency)}
                  </strong>{' '}
                  • 1º: <strong>{formatFiatAmount(preview1st, entryFeeCurrency)}</strong> • 2º:{' '}
                  <strong>{formatFiatAmount(preview2nd, entryFeeCurrency)}</strong> • 3º:{' '}
                  <strong>{formatFiatAmount(preview3rd, entryFeeCurrency)}</strong>
                </div>
                <div className="text-[10px] text-[var(--text-secondary)]">
                  *O valor real pago no encerramento será calculado pelo número real de inscritos.
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setSimulatorOpen(true)}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-[#D4AF37]/60 bg-[#D4AF37]/12 text-[#F5D061] hover:bg-[#D4AF37]/20 text-xs font-bold transition cursor-pointer"
            >
              <GitBranch className="w-4 h-4" />
              <span>Simular Grupos & Chaveamento até a Final</span>
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(!editingComp || isDraftCompetition(editingComp)) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => submitLeagueForm(false)}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] text-[var(--text-primary)] hover:border-[var(--gold-accent)] text-xs font-bold cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{editingComp ? 'Salvar Rascunho' : 'Criar sem Publicar'}</span>
                </button>
              )}
              <button
                type="submit"
                disabled={busy}
                className={`w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[var(--gold-accent)] text-[#111318] text-xs font-bold cursor-pointer ${
                  editingComp && !isDraftCompetition(editingComp) ? 'sm:col-span-2' : ''
                }`}
              >
                {editingComp ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                <span>
                  {editingComp
                    ? isDraftCompetition(editingComp)
                      ? scheduledStartInput
                        ? 'Salvar e Agendar'
                        : 'Salvar e Publicar'
                      : 'Salvar Alterações'
                    : scheduledStartInput
                    ? 'Agendar e Publicar'
                    : compType === 'WORLD_CUP'
                    ? enableWorldCupQualifier
                      ? 'Publicar Mundial + Qualif.'
                      : 'Publicar Mundial'
                    : 'Publicar Agora'}
                </span>
              </button>
            </div>
          </form>

          <section className="lg:col-span-7 space-y-3">
            {competitions.map((c) => {
              const linkedWc = findLinkedWorldCup(c, competitions);
              const linkedQual = findLinkedQualifier(c, competitions);
              const isDraft = isDraftCompetition(c);
              const isScheduled = isScheduledFuture(c);
              const liveMetrics = calculateDynamicLeagueMetrics(
                c,
                linkedQual ? linkedQual.activeParticipantCount : c.activeParticipantCount,
                Date.now(),
                linkedQual
              );
              return (
              <div
                key={c.id}
                className={`rounded-2xl border p-4 space-y-3 ${
                  isDraft
                    ? 'border-dashed border-amber-500/50 bg-[var(--surface-charcoal)]/80'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-charcoal)]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-display text-sm font-bold">{c.title}</h3>
                      {isDraft ? (
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-400 text-[10px] font-bold">
                          Rascunho • Não publicada
                        </span>
                      ) : isScheduled ? (
                        <span className="px-2 py-0.5 rounded-md bg-sky-500/20 text-sky-400 text-[10px] font-bold">
                          Agendada • {formatDateTimePt(c.startAtMs)}
                        </span>
                      ) : null}
                      {linkedWc && (
                        <span className="px-2 py-0.5 rounded-md bg-[var(--gold-soft)] text-[var(--gold-accent)] text-[10px] font-bold">
                          Qualificação • Top {c.topCountryRankLimit || 1}/país → Mundial
                        </span>
                      )}
                      {c.compType === 'WORLD_CUP' && (
                        <span className="px-2 py-0.5 rounded-md bg-[var(--emerald-soft)] text-[var(--emerald-accent)] text-[10px] font-bold">
                          {linkedQual
                            ? `Mundial • Top ${c.topCountryRankLimit || 1}/país`
                            : 'Mundial • 8 Grupos'}
                        </span>
                      )}
                      {isCoinSurvivalLeague(c) && (
                        <span className="px-2 py-0.5 rounded-md bg-[var(--gold-soft)] text-[var(--gold-accent)] text-[10px] font-bold">
                          Liga de Moedas • {c.startingBalance}m (R{(c.totalRounds || 0) + 1}:{' '}
                          {getCoinLeagueRoundStake(c, (c.totalRounds || 0) + 1)}m)
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                      {c.compType} • {c.status} • {c.activeParticipantCount}/{c.expectedParticipants}{' '}
                      atletas • Taxa app: {c.retentionFeePercent}% • Rodadas: {c.roundIntervalDays || 2}d
                      {c.entryFeeAmount > 0 &&
                        ` • Entrada: ${formatFiatAmount(c.entryFeeAmount, c.entryFeeCurrency)}`}
                    </p>
                    {(c.compType === 'WORLD_CUP' || liveMetrics.netPrizePool > 0) && (
                      <p className="text-[11px] text-[var(--emerald-accent)] font-semibold mt-0.5">
                        Pote real ({liveMetrics.paidRegistrations} inscritos):{' '}
                        {formatFiatAmount(liveMetrics.netPrizePool, c.prizeCurrency)} (1º{' '}
                        {formatFiatAmount(liveMetrics.firstPlacePrize, c.prizeCurrency)} • 2º{' '}
                        {formatFiatAmount(liveMetrics.secondPlacePrize, c.prizeCurrency)} • 3º{' '}
                        {formatFiatAmount(liveMetrics.thirdPlacePrize, c.prizeCurrency)})
                      </p>
                    )}
                    {(c.prize1st || c.prize2nd || c.prize3rd) && !linkedWc && (
                      <p className="text-[10px] text-[var(--gold-accent)] mt-0.5">
                        Patrocinadores:{' '}
                        {[
                          c.prize1st && `1º: ${c.prize1st}`,
                          c.prize2nd && `2º: ${c.prize2nd}`,
                          c.prize3rd && `3º: ${c.prize3rd}`,
                        ]
                          .filter(Boolean)
                          .join(' • ')}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {c.status !== 'FINISHED' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => startEditingCompetition(c)}
                        className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--gold-accent)] hover:border-[var(--gold-accent)] cursor-pointer"
                        title="Editar liga / agendar data"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => runBusy(() => onDeleteCompetition(c.id))}
                      className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--danger-accent)] cursor-pointer"
                      title="Excluir competição"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {c.status !== 'FINISHED' && (
                  <div className="flex flex-wrap gap-2">
                    {isDraft && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runBusy(() =>
                              onPublishOrScheduleCompetition(
                                c,
                                Date.now(),
                                c.compType === 'WORLD_CUP' ? linkedQual : linkedWc
                              )
                            )
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--emerald-accent)] text-[#0F1419] text-xs font-bold cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Publicar Agora</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => startEditingCompetition(c)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--gold-accent)]/50 text-[var(--gold-accent)] text-xs font-bold cursor-pointer"
                        >
                          <Calendar className="w-3.5 h-3.5" />
                          <span>Editar / Agendar Data</span>
                        </button>
                      </>
                    )}
                    {!isDraft && (
                      <>
                        {c.status === 'OPEN' && c.activeParticipantCount === 0 && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runBusy(() =>
                                onPublishOrScheduleCompetition(
                                  c,
                                  0,
                                  c.compType === 'WORLD_CUP' ? linkedQual : linkedWc
                                )
                              )
                            }
                            className="px-3 py-1.5 rounded-lg border border-amber-500/50 text-amber-400 text-xs font-semibold cursor-pointer"
                          >
                            Voltar para Rascunho
                          </button>
                        )}
                        {linkedWc && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => runBusy(() => onPromoteQualifierToWorldCup(c, linkedWc))}
                            className="px-3 py-1.5 rounded-lg bg-[var(--gold-accent)] text-[#111318] text-xs font-bold cursor-pointer"
                          >
                            Classificar Top {c.topCountryRankLimit || 1}/País → Mundial
                          </button>
                        )}
                        {isCoinSurvivalLeague(c) ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => runBusy(() => onGenerateSchedule(c))}
                            className="px-3 py-1.5 rounded-lg bg-[var(--emerald-accent)] text-[#0F1419] text-xs font-bold cursor-pointer"
                          >
                            Gerar Rodada {(c.totalRounds || 0) + 1} (
                            {getCoinLeagueRoundStake(c, (c.totalRounds || 0) + 1)} moedas • Horários Aleatórios)
                          </button>
                        ) : (
                          !c.scheduleGenerated && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => runBusy(() => onGenerateSchedule(c))}
                              className="px-3 py-1.5 rounded-lg bg-[var(--emerald-accent)] text-[#0F1419] text-xs font-bold cursor-pointer"
                            >
                              {linkedWc
                                ? 'Gerar Jogos por País (2 em 2d)'
                                : 'Gerar Grupos Aleatórios até a Final'}
                            </button>
                          )
                        )}
                        {!isCoinSurvivalLeague(c) && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => runBusy(() => onAdvanceKnockout(c))}
                            className="px-3 py-1.5 rounded-lg border border-[var(--gold-accent)]/50 text-xs font-bold text-[var(--gold-accent)] cursor-pointer"
                          >
                            Avançar Mata-Mata
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => runBusy(() => onExtend30D(c))}
                          className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-semibold cursor-pointer"
                        >
                          Estender +30D
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => runBusy(() => onFinishCompetition(c))}
                          className="px-3 py-1.5 rounded-lg bg-[var(--gold-accent)] text-[#111318] text-xs font-bold cursor-pointer"
                        >
                          {isCoinSurvivalLeague(c)
                            ? 'Encerrar Mês & Liberar Moedas'
                            : `Encerrar & Premiar Top ${c.winnerPlaces}`}
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
              );
            })}
          </section>
        </div>
      )}

      {/* TAB 2: DYNAMIC 30D */}
      {tab === 'DYNAMIC_30D' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {competitions.map((c) => {
            const linkedQual = findLinkedQualifier(c, competitions);
            const m = calculateDynamicLeagueMetrics(
              c,
              linkedQual ? linkedQual.activeParticipantCount : c.activeParticipantCount,
              Date.now(),
              linkedQual
            );
            return (
              <div
                key={c.id}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold text-[var(--gold-accent)]">
                    {c.title}
                  </h3>
                  <span className="text-xs font-semibold">
                    {m.daysRemaining}d restantes
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-xl bg-[var(--surface-variant)] p-2.5">
                    <div className="text-[10px] text-[var(--text-secondary)]">Bruto</div>
                    <div className="font-bold">{formatFiatAmount(m.grossPool, c.prizeCurrency)}</div>
                  </div>
                  <div className="rounded-xl bg-[var(--surface-variant)] p-2.5">
                    <div className="text-[10px] text-[var(--text-secondary)]">Retenção</div>
                    <div className="font-bold text-[var(--emerald-accent)]">
                      {formatFiatAmount(m.retentionAmount, c.prizeCurrency)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[var(--surface-variant)] p-2.5">
                    <div className="text-[10px] text-[var(--text-secondary)]">Prêmio Líq.</div>
                    <div className="font-bold text-[var(--gold-accent)]">
                      {formatFiatAmount(m.netPrizePool, c.prizeCurrency)}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: PAYMENT APPROVALS (Only Local Transfers need Admin Approval; Stripe/Google Play are auto-validated) */}
      {tab === 'APPROVALS' && (
        <div className="space-y-6">
          <div className="space-y-3">
            <div>
              <h2 className="font-display text-base font-bold text-[var(--gold-accent)]">
                Transferências Locais & Comprovativos ({manualLocalPayments.length})
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Apenas depósitos/inscrições por Multicaixa Express ou IBAN precisam da aprovação
                manual do Admin. Pagamentos na Stripe são validados automaticamente pelo Webhook.
              </p>
            </div>

            {manualLocalPayments.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-8 text-center text-sm text-[var(--text-secondary)]">
                Nenhuma transferência local aguardando aprovação manual.
              </div>
            ) : (
              manualLocalPayments.map((tx) => (
                <div
                  key={tx.id}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold inline-flex items-center gap-1.5">
                        <CountryFlag code={tx.countryCode} size="sm" />
                        <span>{tx.displayName}</span>
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[var(--gold-soft)] text-[var(--gold-accent)] text-[10px] font-bold">
                        {tx.status}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {tx.competitionTitle} • {formatFiatAmount(tx.amount, tx.currency)} • Ref:{' '}
                      <strong>{tx.referenceCode}</strong> ({tx.paymentMethod})
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {tx.proofImageBase64 && (
                      <button
                        type="button"
                        onClick={() => setProofPreviewTx(tx)}
                        className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-semibold cursor-pointer"
                      >
                        Ver Comprovativo
                      </button>
                    )}
                    {(tx.status === 'AWAITING_ADMIN_APPROVAL' || tx.status === 'PENDING_PROOF') && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runBusy(() =>
                              onReviewPayment(tx, 'APPROVED', adminNote || 'Aprovado pelo Admin')
                            )
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--emerald-accent)] text-[#0F1419] text-xs font-bold cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Aprovar</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runBusy(() =>
                              onReviewPayment(tx, 'REJECTED', adminNote || 'Recusado na conferência')
                            )
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--danger-accent)] text-white text-xs font-bold cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Recusar</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {automaticProviderPayments.length > 0 && (
            <div className="space-y-3 pt-2 border-t border-[var(--border-subtle)]/60">
              <div>
                <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                  Histórico Automático — Stripe / Google Play / Moedas ({automaticProviderPayments.length})
                </h3>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Somente leitura: validados automaticamente pelo provedor (Stripe Webhook / Google Play). Nenhuma ação manual do Admin é necessária.
                </p>
              </div>
              <div className="space-y-2">
                {automaticProviderPayments.slice(0, 30).map((tx) => (
                  <div
                    key={tx.id}
                    className="rounded-xl border border-[var(--border-subtle)]/70 bg-[var(--surface-charcoal)]/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold inline-flex items-center gap-1.5">
                          <CountryFlag code={tx.countryCode} size="xs" />
                          <span>{tx.displayName}</span>
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            tx.status === 'APPROVED'
                              ? 'bg-[var(--emerald-soft)] text-[var(--emerald-accent)]'
                              : tx.status === 'REJECTED'
                              ? 'bg-[var(--danger-accent)]/15 text-[var(--danger-accent)]'
                              : 'bg-sky-500/15 text-sky-400'
                          }`}
                        >
                          {tx.status === 'PENDING_BACKEND_VALIDATION'
                            ? 'Aguardando Webhook Stripe'
                            : tx.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {tx.competitionTitle} • {formatFiatAmount(tx.amount, tx.currency)} • Ref:{' '}
                        <strong>{tx.referenceCode}</strong> ({tx.providerId})
                      </p>
                    </div>
                    <span className="text-[10px] font-semibold text-[var(--text-secondary)] shrink-0">
                      Validação Automática
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: RANKING */}
      {tab === 'RANKING' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-5 space-y-3">
          <h2 className="font-display text-base font-bold text-[var(--gold-accent)]">
            Classificação Geral do Mês ({rankedMonthly.length} jogadores • {archives.length} meses arquivados)
          </h2>
          <div className="divide-y divide-[var(--border-subtle)]/50">
            {rankedMonthly.slice(0, 30).map((p, idx) => (
              <div key={p.userId} className="py-2.5 flex items-center justify-between text-xs">
                <span className="font-semibold inline-flex items-center gap-1.5">
                  <span>#{idx + 1}</span>
                  <CountryFlag code={p.countryCode} size="xs" />
                  <span>{p.displayName} (ELO {p.elo})</span>
                </span>
                <span className="font-mono-clock font-bold text-[var(--emerald-accent)]">
                  {p.worldCupPoints} pts
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: PRIZES & WINNERS */}
      {tab === 'PRIZES' && (
        <div className="space-y-3">
          {winners.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-8 text-center text-sm text-[var(--text-secondary)]">
              Nenhum vencedor oficial registrado ainda. Encerre uma liga na aba Ligas para gerar os vencedores.
            </div>
          ) : (
            winners.map((w) => {
              const cachedWallet = winnerWallets[w.userId];
              return (
                <div
                  key={w.userId}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-bold">
                      {w.rank}º Lugar • {w.displayName} — {w.competitionTitle}
                    </div>
                    <div className="text-xs text-[var(--gold-accent)] font-semibold">
                      Prêmio: {w.prizeAmount} {w.prizeCurrency} •{' '}
                      {w.prizeCredited ? 'Pago / Entregue' : 'Pendente'}
                    </div>
                    {cachedWallet && (
                      <div className="text-xs text-[var(--text-secondary)] mt-1">
                        Conta: <strong>{cachedWallet.payoutMethod}</strong> •{' '}
                        {cachedWallet.payoutKey || 'Sem chave'} ({cachedWallet.accountHolderName})
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await fetchWinnerPayoutDetailsForAdmin(w.userId);
                        setWinnerWallets((prev) => ({ ...prev, [w.userId]: res }));
                      }}
                      className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-semibold cursor-pointer"
                    >
                      Ver Conta de Recebimento
                    </button>
                    {!w.prizeCredited && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => runBusy(() => onMarkWinnerPaid(w.userId))}
                        className="px-3.5 py-1.5 rounded-lg bg-[var(--emerald-accent)] text-[#0F1419] text-xs font-bold cursor-pointer"
                      >
                        Marcar Pago
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 6: FINANCE & PLATFORM CONFIG */}
      {tab === 'FINANCE' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-5 space-y-4">
            <h2 className="font-display text-base font-bold text-[var(--gold-accent)]">
              Configurações Globais & Transferências Locais
            </h2>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-[10px] text-[var(--text-secondary)]">Taxa Duelos (%)</label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={cfgDraft.duelFeePercent}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, duelFeePercent: Number(e.target.value) })}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3 py-2"
                />
              </div>
              <div>
                <label className="text-[10px] text-[var(--text-secondary)]">Titular IBAN/MCX</label>
                <input
                  type="text"
                  value={cfgDraft.localAccountHolder}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, localAccountHolder: e.target.value })}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3 py-2"
                />
              </div>
              <div>
                <label className="text-[10px] text-[var(--text-secondary)]">IBAN Oficial</label>
                <input
                  type="text"
                  value={cfgDraft.localBankIban}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, localBankIban: e.target.value })}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3 py-2"
                />
              </div>
              <div>
                <label className="text-[10px] text-[var(--text-secondary)]">Multicaixa Express</label>
                <input
                  type="text"
                  value={cfgDraft.localMulticaixaNumber}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, localMulticaixaNumber: e.target.value })}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3 py-2"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfgDraft.ibanEnabled}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, ibanEnabled: e.target.checked })}
                />
                <span>Ativar Pagamento IBAN</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfgDraft.multicaixaExpressEnabled}
                  onChange={(e) =>
                    setCfgDraft({ ...cfgDraft, multicaixaExpressEnabled: e.target.checked })
                  }
                />
                <span>Ativar Multicaixa Express (AO)</span>
              </label>
            </div>

            <div className="pt-3 border-t border-[var(--border-subtle)]/70 space-y-3">
              <div>
                <h3 className="font-display text-sm font-bold text-[var(--gold-accent)] flex items-center gap-1.5">
                  <Crown className="w-4 h-4" />
                  <span>Valores dos Planos de Assinatura (Clube VIP)</span>
                </h3>
                <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                  Defina o valor mensal base em EUR de cada plano. Cada usuário verá o preço
                  convertido na moeda do seu país, e as moedas acompanham o câmbio atual + bônus VIP.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                {(
                  [
                    {
                      plan: 'BRONZE' as const,
                      label: 'Clube Bronze (€ / mês)',
                      priceKey: 'bronzePriceEur' as const,
                      coinsKey: 'bronzeMonthlyCoins' as const,
                    },
                    {
                      plan: 'PRATA' as const,
                      label: 'Clube Prata (€ / mês)',
                      priceKey: 'silverPriceEur' as const,
                      coinsKey: 'silverMonthlyCoins' as const,
                    },
                    {
                      plan: 'OURO' as const,
                      label: 'Clube Ouro (€ / mês)',
                      priceKey: 'goldPriceEur' as const,
                      coinsKey: 'goldMonthlyCoins' as const,
                    },
                  ] as const
                ).map((item) => {
                  const calc = computeClubPlanMonthlyCoins(
                    cfgDraft[item.priceKey],
                    item.plan,
                    ratesDraft.coinsPerEur
                  );
                  return (
                    <div
                      key={item.plan}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)]/70 p-2.5 space-y-1.5"
                    >
                      <label className="text-[10px] font-bold text-[var(--gold-accent)] block">
                        {item.label}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={500}
                        step={1}
                        value={cfgDraft[item.priceKey]}
                        onChange={(e) => {
                          const nextPrice = Math.max(1, Math.min(500, Math.floor(Number(e.target.value) || 1)));
                          const nextCoins = computeClubPlanMonthlyCoins(
                            nextPrice,
                            item.plan,
                            ratesDraft.coinsPerEur
                          ).totalCoins;
                          setCfgDraft({
                            ...cfgDraft,
                            [item.priceKey]: nextPrice,
                            [item.coinsKey]: nextCoins,
                          });
                        }}
                        className="w-full rounded-lg border border-[var(--gold-accent)]/40 bg-[var(--surface-charcoal)] px-2.5 py-1.5 text-xs font-bold"
                      />
                      <div className="text-[10px] text-[var(--emerald-accent)] font-semibold">
                        {calc.totalCoins.toLocaleString('pt-PT')} moedas/mês (+{calc.bonusPercent}% bônus)
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const syncedCfg: PlatformConfig = {
                  ...cfgDraft,
                  bronzeMonthlyCoins: computeClubPlanMonthlyCoins(
                    cfgDraft.bronzePriceEur,
                    'BRONZE',
                    ratesDraft.coinsPerEur
                  ).totalCoins,
                  silverMonthlyCoins: computeClubPlanMonthlyCoins(
                    cfgDraft.silverPriceEur,
                    'PRATA',
                    ratesDraft.coinsPerEur
                  ).totalCoins,
                  goldMonthlyCoins: computeClubPlanMonthlyCoins(
                    cfgDraft.goldPriceEur,
                    'OURO',
                    ratesDraft.coinsPerEur
                  ).totalCoins,
                };
                runBusy(() => onSavePlatformConfig(syncedCfg));
              }}
              className="px-5 py-2.5 rounded-xl bg-[var(--gold-accent)] text-[#111318] text-xs font-bold cursor-pointer"
            >
              Salvar Configurações & Planos
            </button>

            {/* Official Support / Contact Email (Admin Configurable) */}
            {onSaveContactEmail && (
              <div className="pt-4 border-t border-[var(--border-subtle)]/70 space-y-2.5">
                <div>
                  <h3 className="font-display text-sm font-bold text-[var(--gold-accent)] flex items-center gap-1.5">
                    <Mail className="w-4 h-4" />
                    <span>E-mail Oficial de Contacto & Suporte (LGPD / GDPR)</span>
                  </h3>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                    Exibido no rodapé do site, na tela de login e na página de Privacidade &amp;
                    Exclusão de Conta para todos os jogadores.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="email"
                    maxLength={80}
                    value={contactEmailDraft}
                    onChange={(e) => setContactEmailDraft(e.target.value)}
                    placeholder="suporte@seudominio.com"
                    className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--gold-accent)]"
                  />
                  <button
                    type="button"
                    disabled={busy || !contactEmailDraft.trim()}
                    onClick={() => runBusy(() => onSaveContactEmail(contactEmailDraft))}
                    className="px-4 py-2 rounded-xl bg-[var(--gold-accent)] text-[#111318] text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    Salvar E-mail de Contacto
                  </button>
                </div>
              </div>
            )}

            {/* Official Arena Coin Exchange Rates (EUR, USD, BRL, AOA) */}
            <div className="pt-4 border-t border-[var(--border-subtle)]/70 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-[var(--gold-accent)] flex items-center gap-1.5">
                    <Coins className="w-4 h-4" />
                    <span>Câmbio Oficial de Moedas da Arena</span>
                  </h3>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                    As 4 moedas andam sincronizadas pela diferença real de câmbio (1 EUR = $
                    {marketFx.USD} • R$ {marketFx.BRL} • {marketFx.AOA.toLocaleString('pt-PT')} Kz).
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRefreshMarketFx}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--gold-accent)]/50 text-[11px] font-bold text-[var(--gold-accent)] hover:bg-[var(--gold-soft)] cursor-pointer shrink-0"
                >
                  Atualizar Cotação Real
                </button>
              </div>

              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncCoinParity}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setSyncCoinParity(checked);
                    if (checked) {
                      setRatesDraft(
                        syncCoinRatesFromCurrency('EUR', ratesDraft.coinsPerEur, marketFx)
                      );
                    }
                  }}
                  className="accent-[var(--gold-accent)]"
                />
                <span className="text-[11px] font-semibold text-[var(--text-primary)]">
                  Sincronizar automaticamente EUR, USD, BRL e Kz pela diferença cambial
                </span>
              </label>

              {fxStatusNote && (
                <div className="text-[11px] text-[var(--emerald-accent)] font-semibold">
                  {fxStatusNote}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="text-[10px] text-[var(--text-secondary)]">
                    1 Euro (€) = quantas moedas
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    step={1}
                    value={ratesDraft.coinsPerEur}
                    onChange={(e) => handleCoinRateChange('EUR', Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--gold-accent)]/40 bg-[var(--surface-variant)] px-3 py-2 font-bold"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-[var(--text-secondary)]">
                    1 Dólar ($) = quantas moedas
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    step={1}
                    value={ratesDraft.coinsPerUsd}
                    onChange={(e) => handleCoinRateChange('USD', Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--gold-accent)]/40 bg-[var(--surface-variant)] px-3 py-2 font-bold"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-[var(--text-secondary)]">
                    1 Real (R$) = quantas moedas
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    step={1}
                    value={ratesDraft.coinsPerBrl}
                    onChange={(e) => handleCoinRateChange('BRL', Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--gold-accent)]/40 bg-[var(--surface-variant)] px-3 py-2 font-bold"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-[var(--text-secondary)]">
                    1.000 Kwanzas (Kz) = quantas moedas
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    step={1}
                    value={ratesDraft.coinsPer1000Aoa}
                    onChange={(e) => handleCoinRateChange('AOA1K', Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--gold-accent)]/40 bg-[var(--surface-variant)] px-3 py-2 font-bold"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-[var(--surface-variant)]/80 border border-[var(--border-subtle)] px-3 py-2 text-[11px] text-[var(--text-secondary)]">
                Paridade real: <strong className="text-[var(--gold-accent)]">1.000 moedas</strong> ={' '}
                <strong>€{(1000 / Math.max(1, ratesDraft.coinsPerEur)).toFixed(2)}</strong> ≈{' '}
                <strong>${(1000 / Math.max(1, ratesDraft.coinsPerUsd)).toFixed(2)}</strong> ≈{' '}
                <strong>R$ {(1000 / Math.max(1, ratesDraft.coinsPerBrl)).toFixed(2)}</strong> ≈{' '}
                <strong>
                  {roundUserPayment(
                    (1000 / Math.max(1, ratesDraft.coinsPer1000Aoa)) * 1000
                  ).toLocaleString('pt-PT')}{' '}
                  Kz
                </strong>
              </div>

              {onSaveCoinExchangeRates && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => runBusy(() => onSaveCoinExchangeRates(ratesDraft))}
                  className="px-5 py-2.5 rounded-xl bg-[var(--emerald-accent)] text-[#0F1419] text-xs font-bold cursor-pointer"
                >
                  Salvar Câmbio de Moedas
                </button>
              )}
            </div>
          </section>

          <section className="lg:col-span-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold">Receitas da Plataforma</h2>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--emerald-accent)]">
                <Coins className="w-4 h-4" />
                {formatFiatAmount(Math.round(totalRevenueEurCents / 100), 'EUR')}
              </span>
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-subtle)]/50">
              {revenueEntries.map((r) => (
                <div key={r.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold">{r.description}</div>
                    <div className="text-[10px] text-[var(--text-secondary)]">
                      {r.category} • {r.userName}
                    </div>
                  </div>
                  <span className="font-mono-clock font-bold text-[var(--gold-accent)]">
                    {r.amountCoins > 0
                      ? `${r.amountCoins} moedas`
                      : formatFiatAmount(Math.round(r.amountEurCents / 100), r.currency)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 7: PARTNER ADS */}
      {tab === 'ADS' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runBusy(async () => {
                await onCreateAd({
                  partnerName: adPartner,
                  title: adTitle,
                  subtitle: adSub,
                  ctaText: adCta,
                  targetUrl: adUrl,
                  badgeText: 'PARCEIRO',
                  displayOrder: partnerAds.length + 1,
                });
                setAdPartner('');
                setAdTitle('');
                setAdSub('');
              });
            }}
            className="lg:col-span-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-5 space-y-3"
          >
            <h2 className="font-display text-base font-bold text-[var(--gold-accent)]">
              Novo Anúncio de Parceiro
            </h2>
            <input
              type="text"
              required
              value={adPartner}
              onChange={(e) => setAdPartner(e.target.value)}
              placeholder="Nome do parceiro"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3 py-2 text-xs"
            />
            <input
              type="text"
              required
              value={adTitle}
              onChange={(e) => setAdTitle(e.target.value)}
              placeholder="Título da campanha"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={adSub}
              onChange={(e) => setAdSub(e.target.value)}
              placeholder="Descrição curta"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3 py-2 text-xs"
            />
            <input
              type="url"
              required
              value={adUrl}
              onChange={(e) => setAdUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={adCta}
              onChange={(e) => setAdCta(e.target.value)}
              placeholder="Texto do botão (ex.: Conhecer)"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-[var(--gold-accent)] text-[#111318] text-xs font-bold cursor-pointer"
            >
              Publicar Anúncio
            </button>
          </form>

          <section className="lg:col-span-7 space-y-2.5">
            {partnerAds.map((ad) => (
              <div
                key={ad.id}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-4 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-bold">
                    {ad.partnerName} — {ad.title}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)]">{ad.targetUrl}</div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => runBusy(() => onToggleAd(ad))}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      ad.active
                        ? 'bg-[var(--emerald-soft)] text-[var(--emerald-accent)]'
                        : 'bg-[var(--surface-variant)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {ad.active ? 'Ativo' : 'Pausado'}
                  </button>
                  <button
                    type="button"
                    onClick={() => runBusy(() => onDeleteAd(ad.id))}
                    className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--danger-accent)] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </section>
        </div>
      )}

      {/* TAB 8: SUBSCRIPTIONS & ACCESS CONTROL */}
      {tab === 'SUBSCRIPTIONS' &&
        onSaveSubscriptionAccessConfig &&
        onUpsertAllowlist &&
        onRemoveAllowlist && (
          <AdminSubscriptionsAccessPanel
            config={subscriptionAccessConfig}
            allowlist={premiumAllowlist}
            auditLog={subscriptionAccessAudit}
            allPlayers={allPlayers}
            busy={busy}
            onSaveConfig={(p) => runBusy(() => onSaveSubscriptionAccessConfig(p))}
            onAddAllowlist={(p) => runBusy(() => onUpsertAllowlist(p))}
            onRemoveAllowlist={(entry) => runBusy(() => onRemoveAllowlist(entry))}
          />
        )}

      {/* TAB 9: CONTACT EMAIL */}
      {tab === 'CONTACT' && (
        <section className="max-w-2xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--gold-soft)] text-[var(--gold-accent)] flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[var(--gold-accent)]">
                E-mail Oficial de Contacto & Suporte (LGPD / GDPR)
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Defina ou altere o e-mail exibido no rodapé do site, tela de login e página de
                Privacidade &amp; Exclusão de Conta.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)]/60 p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
            <span className="text-[var(--text-secondary)]">E-mail ativo atualmente:</span>
            <span className="font-semibold text-[var(--gold-accent)]">
              {contactEmail || 'Não configurado'}
            </span>
          </div>

          {onSaveContactEmail && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!contactEmailDraft.trim()) return;
                runBusy(() => onSaveContactEmail(contactEmailDraft));
              }}
              className="space-y-3"
            >
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                  Novo e-mail de contacto
                </label>
                <input
                  type="email"
                  required
                  maxLength={80}
                  value={contactEmailDraft}
                  onChange={(e) => setContactEmailDraft(e.target.value)}
                  placeholder="ex.: suporte@seudominio.com"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--gold-accent)]"
                />
              </div>
              <button
                type="submit"
                disabled={busy || !contactEmailDraft.trim()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--gold-accent)] text-[#111318] text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                <Mail className="w-4 h-4" />
                <span>Salvar E-mail de Contacto</span>
              </button>
            </form>
          )}
        </section>
      )}

      {/* Proof Image Modal */}
      {proofPreviewTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">
                Comprovativo • {proofPreviewTx.referenceCode}
              </h3>
              <button
                type="button"
                onClick={() => setProofPreviewTx(null)}
                className="p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {proofPreviewTx.proofMimeType === 'application/pdf' ? (
              <a
                href={`data:application/pdf;base64,${proofPreviewTx.proofImageBase64}`}
                download={proofPreviewTx.proofFileName || 'comprovativo.pdf'}
                className="block text-center py-4 rounded-xl bg-[var(--gold-soft)] text-[var(--gold-accent)] text-xs font-bold"
              >
                Baixar PDF ({proofPreviewTx.proofFileName})
              </a>
            ) : (
              <img
                src={`data:${proofPreviewTx.proofMimeType || 'image/jpeg'};base64,${proofPreviewTx.proofImageBase64}`}
                alt="Comprovativo"
                className="w-full max-h-96 object-contain rounded-xl bg-black/40"
              />
            )}
            <input
              type="text"
              value={adminNote}
              onChange={(e) => setAdminNote(e.target.value)}
              placeholder="Nota do admin (opcional)"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3 py-2 text-xs"
            />
          </div>
        </div>
      )}
      <WorldCupSimulatorModal
        open={simulatorOpen}
        initialParticipants={expectedParticipants}
        initialRoundIntervalDays={roundIntervalDays}
        initialStartAtMs={parseDateTimeLocal(scheduledStartInput) || Date.now()}
        title={title}
        compType={compType}
        scope={compType === 'WORLD_CUP' ? 'GLOBAL' : scope}
        countryCode={countryCode}
        topCountryRankLimit={topCountryRankLimit}
        realPlayers={allPlayers}
        onClose={() => setSimulatorOpen(false)}
        onApplyToForm={(nextParticipants, nextIntervalDays) => {
          const norm =
            compType === 'WORLD_CUP'
              ? normalizeWorldCupSlots(nextParticipants)
              : nextParticipants;
          setExpectedParticipants(norm);
          setTopCountryRankLimit(computeProportionalTopN(norm));
          setRoundIntervalDays(nextIntervalDays);
        }}
      />
    </div>
  );
}

// Re-export helper so TypeScript sees unused check if needed
export { fetchEntriesOnce };
