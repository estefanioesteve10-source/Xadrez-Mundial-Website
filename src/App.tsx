import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  Award,
  Cpu,
  Crown,
  ShieldCheck,
  Swords,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react';
import {
  APP_PACKAGE_ID,
  SUPPORT_EMAIL,
  auth,
  consumeGoogleRedirectResult,
  deleteCurrentFirebaseUser,
  signInWithGoogle,
  signOutGoogle,
} from './firebase/config';
import { mapFirebaseError } from './firebase/errorHandler';
import {
  DEFAULT_SUBSCRIPTION_ACCESS_CONFIG,
  PremiumAllowlistEntry,
  SubscriptionAccessAuditEntry,
  SubscriptionAccessConfig,
  getUserEntitlements,
} from './data/entitlements';
import {
  ClubSubscription,
  CoinExchangeRates,
  Competition,
  DEFAULT_COIN_EXCHANGE_RATES,
  DEFAULT_PLATFORM_CONFIG,
  FriendshipRecord,
  LeagueNotification,
  LeagueWinnerRecord,
  MatchWager,
  MonthlyRankingArchive,
  NavTab,
  OnlineMatch,
  PartnerAd,
  PaymentTransaction,
  PlatformConfig,
  PlatformRevenueEntry,
  PlayerProfile,
  ThemePreference,
  WalletAccount,
} from './data/models';
import {
  addProcessedMatchIds,
  getCachedContactEmail,
  getGdprAccepted,
  getProcessedMatchIds,
  getStoredTheme,
  saveStoredTheme,
  setGdprAccepted,
} from './data/localStore';
import {
  acceptDuelWager,
  acceptPrivateMatch,
  adminDeleteCompetition,
  adminFinishCompetitionAndAward,
  adminReviewPaymentTransaction,
  advanceWorldCupKnockout,
  applyMatchResultToPlayer,
  cancelClubSubscription,
  cancelDuelWager,
  cancelWaitingMatch,
  checkAndRolloverMonthlyRanking,
  checkInCoinLeagueFixture,
  checkIsAdmin,
  claimApprovedPaymentSideEffects,
  claimCoinLeagueFinalPayout,
  createCompetition,
  createDuelWager,
  createOpenMatch,
  createPartnerAd,
  createPlayerProfile,
  createPrivateFriendMatch,
  deleteCompetitionChatMessage,
  deleteOwnAccountData,
  deletePartnerAd,
  ensureWalletInitialized,
  extendDynamicLeague30Days,
  fetchEntriesOnce,
  fetchFixturesOnce,
  generateWorldCupGroupsAndFixtures,
  joinCompetition,
  joinOpenMatch,
  markWinnerPrizeCredited,
  observeAllPayments,
  observeAllPlayers,
  observeCoinExchangeRates,
  observeCompetitions,
  observeContactEmail,
  observeFriendships,
  observeLeagueWinners,
  observeMatches,
  observeMonthlyRankings,
  observeMyNotifications,
  observeMyPayments,
  observePartnerAds,
  observePlatformConfig,
  observePlatformRevenue,
  observePlayer,
  observePremiumAllowlist,
  observeSubscription,
  observeSubscriptionAccessAudit,
  observeSubscriptionAccessConfig,
  observeWagers,
  observeWallet,
  offerDraw,
  payLeagueWithReserveCredit,
  payLeagueWithWalletCoins,
  promoteTopNPerCountryToWorldCup,
  publishOrScheduleCompetition,
  reconcilePlayerMonthlyPoints,
  reconcileStripeTransaction,
  reconcileStripeTransactionById,
  removeFriendship,
  removePremiumAllowlistEntry,
  resignOnlineMatch,
  resolveExpiredCoinFixtureWO,
  respondDraw,
  respondFriendRequest,
  respondLeagueNotification,
  saveCoinExchangeRates,
  saveContactEmail,
  savePlatformConfig,
  saveSubscriptionAccessConfig,
  saveWalletPayoutConfig,
  sendCompetitionChatMessage,
  sendFriendRequest,
  settleAndClaimDuelWagersForMatch,
  startFixtureMatch,
  startStripeOrLocalPayment,
  submitOnlineMove,
  submitPaymentProof,
  togglePartnerAdActive,
  updateCompetition,
  updatePlayerProfile,
  upsertPremiumAllowlistEntry,
  claimOnlineTimeout,
} from './data/repository';
import { isCoinSurvivalLeague } from './data/coinLeagueEngine';
import {
  findLinkedQualifier,
  findLinkedWorldCup,
  isDraftCompetition,
} from './data/dynamicLeagueCalculator';
import { resolveStripeCurrencyForCountry } from './payment/paymentProvider';
import { GdprConsentModal } from './components/GdprConsentModal';
import { LeagueCheckoutModal } from './components/LeagueCheckoutModal';
import { PartnerAdCarousel } from './components/PartnerAdCarousel';
import { PlayerProfileModal } from './components/PlayerProfileModal';
import { ToastBanner, ToastMessage } from './components/ToastBanner';
import { AdminDashboardScreen } from './screens/AdminDashboardScreen';
import { ArenaHomeScreen } from './screens/ArenaHomeScreen';
import { AuthScreen } from './screens/AuthScreen';
import { CompetitionDetailScreen } from './screens/CompetitionDetailScreen';
import { CompetitionsScreen } from './screens/CompetitionsScreen';
import { FriendsScreen } from './screens/FriendsScreen';
import { OfflineTrainingScreen } from './screens/OfflineTrainingScreen';
import { OnlineMatchScreen } from './screens/OnlineMatchScreen';
import { PrivacyAndAboutScreen } from './screens/PrivacyAndAboutScreen';
import { RankingsScreen } from './screens/RankingsScreen';
import { RegistrationScreen } from './screens/RegistrationScreen';
import { WalletScreen } from './screens/WalletScreen';
import { useI18n } from './i18n';

export default function App() {
  const { t } = useI18n();
  const [theme, setTheme] = useState<ThemePreference>(() => getStoredTheme());
  const [gdprOpen, setGdprOpen] = useState<boolean>(() => !getGdprAccepted());
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showAdminPanel, setShowAdminPanel] = useState(false);

  // Guest routes before login
  const [guestRoute, setGuestRoute] = useState<'AUTH' | 'OFFLINE' | 'PRIVACY'>('AUTH');

  // Core Firestore synced state
  const [playerLoaded, setPlayerLoaded] = useState(false);
  const [player, setPlayer] = useState<PlayerProfile | null>(null);
  const [allPlayers, setAllPlayers] = useState<PlayerProfile[]>([]);
  const [monthlyArchives, setMonthlyArchives] = useState<MonthlyRankingArchive[]>([]);
  const [competitions, setCompetitions] = useState<Competition[]>([]);
  const [matches, setMatches] = useState<OnlineMatch[]>([]);
  const [matchesLoaded, setMatchesLoaded] = useState(false);
  const [friendships, setFriendships] = useState<FriendshipRecord[]>([]);
  const [wallet, setWallet] = useState<WalletAccount | null>(null);
  const [wagers, setWagers] = useState<MatchWager[]>([]);
  const [myPayments, setMyPayments] = useState<PaymentTransaction[]>([]);
  const [allPayments, setAllPayments] = useState<PaymentTransaction[]>([]);
  const [notifications, setNotifications] = useState<LeagueNotification[]>([]);
  const [platformConfig, setPlatformConfig] = useState<PlatformConfig>(DEFAULT_PLATFORM_CONFIG);
  const [coinExchangeRates, setCoinExchangeRates] = useState<CoinExchangeRates>(
    DEFAULT_COIN_EXCHANGE_RATES
  );
  const [contactEmail, setContactEmail] = useState<string>(() =>
    getCachedContactEmail(SUPPORT_EMAIL)
  );
  const [subscriptionAccessConfig, setSubscriptionAccessConfig] =
    useState<SubscriptionAccessConfig>(DEFAULT_SUBSCRIPTION_ACCESS_CONFIG);
  const [premiumAllowlist, setPremiumAllowlist] = useState<PremiumAllowlistEntry[]>([]);
  const [subscriptionAccessAudit, setSubscriptionAccessAudit] = useState<
    SubscriptionAccessAuditEntry[]
  >([]);
  const [subscription, setSubscription] = useState<ClubSubscription | null>(null);
  const [partnerAds, setPartnerAds] = useState<PartnerAd[]>([]);
  const [winners, setWinners] = useState<LeagueWinnerRecord[]>([]);
  const [revenueEntries, setRevenueEntries] = useState<PlatformRevenueEntry[]>([]);

  // Navigation & UI overlays
  const [activeTab, setActiveTab] = useState<NavTab>('ARENA');
  const [activeOverlay, setActiveOverlay] = useState<
    'NONE' | 'WALLET' | 'MATCH' | 'COMP_DETAIL' | 'PRIVACY' | 'EDIT_PROFILE'
  >('NONE');
  const [walletInitialTab, setWalletInitialTab] = useState<'DUELS' | 'WALLET' | 'CLUB'>('DUELS');
  const [activeMatchId, setActiveMatchId] = useState<string | null>(null);
  const [selectedCompetitionId, setSelectedCompetitionId] = useState<string | null>(null);
  const [inspectedPlayer, setInspectedPlayer] = useState<PlayerProfile | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  // Checkout Modal State
  const [checkoutTarget, setCheckoutTarget] = useState<{
    competition: Competition;
    slotType: 'ATIVO' | 'RESERVA';
  } | null>(null);
  const [pendingStripeCheckout, setPendingStripeCheckout] = useState<{
    txId: string;
    referenceCode: string;
    checkoutUrl?: string;
    clientSecret?: string;
  } | null>(null);
  const [pendingLocalTxId, setPendingLocalTxId] = useState<string | null>(null);

  // Guards for idempotent side effects
  const processedFinishedMatchesRef = useRef<Set<string>>(new Set());
  const seenNonFinishedMatchesRef = useRef<Set<string>>(new Set());
  const matchesHydratedRef = useRef(false);
  const sessionStartedAtRef = useRef<number>(Date.now());
  const reconciledPointsKeyRef = useRef<string>('');
  const autoScheduledQualifiersRef = useRef<Set<string>>(new Set());
  const autoPromotedQualifiersRef = useRef<Set<string>>(new Set());
  const reconciledStripeUrlRef = useRef(false);
  const rolloverCheckedRef = useRef(false);

  const showToast = useCallback((text: string, type: ToastMessage['type'] = 'info') => {
    setToast({ id: Date.now(), type, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  // Apply Dark / Light / System theme
  useEffect(() => {
    saveStoredTheme(theme);
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'DARK' || (theme === 'SYSTEM' && mq.matches);
      document.documentElement.classList.toggle('dark', dark);
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);

  // Firebase Auth listener
  useEffect(() => {
    consumeGoogleRedirectResult();
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      setAuthReady(true);
      if (u) {
        const admin = await checkIsAdmin(u.uid, u.email);
        setIsAdmin(admin);
      } else {
        setIsAdmin(false);
        setShowAdminPanel(false);
        setPlayer(null);
        setPlayerLoaded(false);
      }
    });
    return unsub;
  }, []);

  // Firestore Real-Time Listeners
  useEffect(() => {
    if (!user) return;
    setPlayerLoaded(false);
    setMatchesLoaded(false);
    matchesHydratedRef.current = false;
    seenNonFinishedMatchesRef.current = new Set();
    processedFinishedMatchesRef.current = getProcessedMatchIds(user.uid);
    sessionStartedAtRef.current = Date.now();
    reconciledPointsKeyRef.current = '';
    rolloverCheckedRef.current = false;

    const unsubs = [
      observePlayer(
        user.uid,
        (p) => {
          setPlayer(p);
          setPlayerLoaded(true);
        },
        (e) => showToast(mapFirebaseError(e), 'error')
      ),
      observeAllPlayers(setAllPlayers),
      observeMonthlyRankings(setMonthlyArchives),
      observeCompetitions(setCompetitions),
      observeMatches(user.uid, (list) => {
        setMatches(list);
        setMatchesLoaded(true);
      }),
      observeFriendships(user.uid, setFriendships),
      observeWallet(user.uid, setWallet),
      observeWagers(user.uid, setWagers),
      observeMyPayments(user.uid, setMyPayments),
      observeMyNotifications(user.uid, setNotifications),
      observePlatformConfig(setPlatformConfig),
      observeCoinExchangeRates(setCoinExchangeRates),
      observeContactEmail(setContactEmail),
      observeSubscriptionAccessConfig(setSubscriptionAccessConfig),
      observeSubscription(user.uid, setSubscription),
      observePartnerAds(setPartnerAds),
    ];

    ensureWalletInitialized(user.uid).catch(() => undefined);

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [user, showToast]);

  // Admin & Winners listeners
  useEffect(() => {
    if (!user) return;
    const unsubs = [
      observeLeagueWinners(user.uid, isAdmin, setWinners),
      observePremiumAllowlist({ uid: user.uid, email: user.email }, isAdmin, setPremiumAllowlist),
    ];
    if (isAdmin) {
      unsubs.push(observeAllPayments(setAllPayments));
      unsubs.push(observePlatformRevenue(setRevenueEntries));
      unsubs.push(observeSubscriptionAccessAudit(setSubscriptionAccessAudit));
    }
    return () => unsubs.forEach((u) => u());
  }, [user, isAdmin]);

  // Auto Monthly Ranking Rollover
  useEffect(() => {
    if (!player || allPlayers.length === 0 || rolloverCheckedRef.current) return;
    rolloverCheckedRef.current = true;
    checkAndRolloverMonthlyRanking(player, allPlayers).catch(() => undefined);
  }, [player, allPlayers]);

  // Auto-rectify monthly points if inflated beyond 3 pts/win + 1 pt/draw
  useEffect(() => {
    if (!player) return;
    const key = `${player.userId}:${player.worldCupPoints}:${player.wins}:${player.draws}`;
    if (reconciledPointsKeyRef.current === key) return;
    reconciledPointsKeyRef.current = key;
    reconcilePlayerMonthlyPoints(player).catch(() => undefined);
  }, [player]);

  // Auto-claim approved transactions (Deposits, Subscriptions, Donations, League Entries)
  useEffect(() => {
    if (!player) return;
    const unclaimed = myPayments.filter((tx) => tx.status === 'APPROVED' && !tx.walletCredited);
    unclaimed.forEach((tx) => {
      claimApprovedPaymentSideEffects({
        tx,
        player,
        platformConfig,
        competitions,
      })
        .then((claimed) => {
          if (!claimed) return;
          const isLeague =
            tx.targetSlotType !== 'WALLET_DEPOSIT' &&
            tx.competitionId !== 'WALLET_DEPOSIT' &&
            tx.targetSlotType !== 'SUBSCRIPTION' &&
            tx.competitionId !== 'SUBSCRIPTION' &&
            tx.targetSlotType !== 'DONATION' &&
            tx.competitionId !== 'DONATION';
          showToast(
            isLeague
              ? `Pagamento confirmado! Você está inscrito em ${tx.competitionTitle}.`
              : `Pagamento confirmado (${tx.competitionTitle})!`,
            'success'
          );
        })
        .catch(() => undefined);
    });
  }, [myPayments, player, platformConfig, competitions, showToast]);

  // Auto-close Stripe Checkout modal / banner as soon as the Stripe Webhook updates Firestore
  useEffect(() => {
    if (!pendingStripeCheckout) return;
    const liveTx = myPayments.find((t) => t.id === pendingStripeCheckout.txId);
    if (!liveTx) return;
    if (liveTx.status === 'APPROVED') {
      setPendingStripeCheckout(null);
      setCheckoutTarget(null);
    } else if (liveTx.status === 'REJECTED') {
      setPendingStripeCheckout(null);
    }
  }, [myPayments, pendingStripeCheckout]);

  // Auto-claim finished Coin Survival League wallet payouts (remaining coins minus app fee)
  useEffect(() => {
    if (!player || competitions.length === 0) return;
    const finishedCoinLeagues = competitions.filter(
      (c) => c.status === 'FINISHED' && isCoinSurvivalLeague(c)
    );
    finishedCoinLeagues.forEach((comp) => {
      claimCoinLeagueFinalPayout({ competition: comp, userId: player.userId })
        .then((res) => {
          if (res.claimed && res.netCoins > 0) {
            showToast(
              `Liga de Moedas encerrada! +${res.netCoins.toLocaleString('pt-PT')} moedas creditadas na sua carteira (taxa app: ${comp.retentionFeePercent}%).`,
              'success'
            );
          }
        })
        .catch(() => undefined);
    });
  }, [player, competitions, showToast]);

  // Auto-verify Stripe return URL (?ref=... or ?stripe_ref=...)
  useEffect(() => {
    if (!user || myPayments.length === 0 || reconciledStripeUrlRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const refParam = params.get('ref') || params.get('stripe_ref');
    if (!refParam) return;
    const matchTx = myPayments.find((t) => t.referenceCode === refParam);
    if (!matchTx) return;
    reconciledStripeUrlRef.current = true;
    reconcileStripeTransaction({ tx: matchTx })
      .then((res) => {
        showToast(res.message || 'Status Stripe atualizado.', res.status === 'APPROVED' ? 'success' : 'info');
        window.history.replaceState({}, document.title, window.location.pathname);
      })
      .catch((e) => showToast(mapFirebaseError(e), 'error'));
  }, [user, myPayments, showToast]);

  // Auto-apply finished online match stats & settle duel wagers once
  useEffect(() => {
    if (!player || !matchesLoaded) return;

    // On initial snapshot hydration, mark already-finished matches as processed
    // so historical matches (e.g. from Android or previous sessions) are never double-counted.
    if (!matchesHydratedRef.current) {
      matchesHydratedRef.current = true;
      const alreadyFinishedIds: string[] = [];
      for (const m of matches) {
        if (!m.participantUids.includes(player.userId)) continue;
        if (m.status === 'FINISHED') {
          processedFinishedMatchesRef.current.add(m.id);
          alreadyFinishedIds.push(m.id);
          settleAndClaimDuelWagersForMatch(m, wagers, player).catch(() => undefined);
        } else if (m.status === 'WAITING' || m.status === 'ACTIVE') {
          seenNonFinishedMatchesRef.current.add(m.id);
        }
      }
      addProcessedMatchIds(player.userId, alreadyFinishedIds);
      return;
    }

    for (const m of matches) {
      if (!m.participantUids.includes(player.userId)) continue;
      if (m.status === 'WAITING' || m.status === 'ACTIVE') {
        seenNonFinishedMatchesRef.current.add(m.id);
      }
    }

    const newlyFinished = matches.filter(
      (m) =>
        m.status === 'FINISHED' &&
        m.participantUids.includes(player.userId) &&
        !processedFinishedMatchesRef.current.has(m.id) &&
        (seenNonFinishedMatchesRef.current.has(m.id) ||
          m.createdAtMs >= sessionStartedAtRef.current)
    );
    for (const m of newlyFinished) {
      processedFinishedMatchesRef.current.add(m.id);
      seenNonFinishedMatchesRef.current.delete(m.id);
      addProcessedMatchIds(player.userId, [m.id]);
      const oppUid = m.whiteId === player.userId ? m.blackId : m.whiteId;
      const oppProfile = allPlayers.find((p) => p.userId === oppUid);
      applyMatchResultToPlayer({ match: m, currentPlayer: player, opponentProfile: oppProfile })
        .then(() => settleAndClaimDuelWagersForMatch(m, wagers, player))
        .catch(() => undefined);
    }
  }, [matches, matchesLoaded, player, allPlayers, wagers]);

  // Automatic Qualifier Calendar Generation (on scheduled startAtMs) & Top-N Auto-Promotion to World Cup
  useEffect(() => {
    if (!user || competitions.length === 0) return;

    const runQualifierLifecycle = async () => {
      const now = Date.now();
      for (const comp of competitions) {
        const linkedWc = findLinkedWorldCup(comp, competitions);
        if (!linkedWc || isDraftCompetition(comp)) continue;

        // 1. Auto-generate per-country 2-day round-robin calendar when startAtMs arrives
        if (
          comp.status === 'OPEN' &&
          !comp.scheduleGenerated &&
          comp.startAtMs > 0 &&
          now >= comp.startAtMs &&
          !autoScheduledQualifiersRef.current.has(comp.id)
        ) {
          try {
            const entries = await fetchEntriesOnce(comp.id);
            if (entries.length >= 2) {
              autoScheduledQualifiersRef.current.add(comp.id);
              await generateWorldCupGroupsAndFixtures(comp, entries, comp.startAtMs);
            }
          } catch {
            // Will retry on next tick if transient
          }
        }

        // 2. Auto-promote Top N per country to World Cup once all qualifier matches are completed
        if (
          isAdmin &&
          comp.scheduleGenerated &&
          comp.status !== 'FINISHED' &&
          !autoPromotedQualifiersRef.current.has(comp.id)
        ) {
          try {
            const fixtures = await fetchFixturesOnce(comp.id);
            const allDone =
              (fixtures.length > 0 &&
                fixtures.every((f) => f.status === 'COMPLETED' || f.status === 'BYE')) ||
              (fixtures.length === 0 && comp.activeParticipantCount > 0);
            if (allDone) {
              autoPromotedQualifiersRef.current.add(comp.id);
              const res = await promoteTopNPerCountryToWorldCup(comp, linkedWc);
              showToast(
                `Qualificação concluída! ${res.qualifiedCount} atleta(s) de ${res.countriesCount} país(es) avançaram automaticamente para o Mundial.`,
                'success'
              );
            }
          } catch {
            // ignore if already promoted
          }
        }
      }
    };

    runQualifierLifecycle();
    const timer = setInterval(runQualifierLifecycle, 30000);
    return () => clearInterval(timer);
  }, [user, isAdmin, competitions, showToast]);

  const publishedCompetitions = useMemo(
    () => competitions.filter((c) => !isDraftCompetition(c)),
    [competitions]
  );

  const activeMatch = useMemo(
    () => matches.find((m) => m.id === activeMatchId) ?? null,
    [matches, activeMatchId]
  );

  const selectedCompetition = useMemo(
    () => competitions.find((c) => c.id === selectedCompetitionId) ?? null,
    [competitions, selectedCompetitionId]
  );

  const pendingLocalTx = useMemo(
    () => myPayments.find((t) => t.id === pendingLocalTxId) ?? null,
    [myPayments, pendingLocalTxId]
  );

  const myWinnerRecord = useMemo(
    () => winners.find((w) => w.userId === player?.userId) ?? null,
    [winners, player?.userId]
  );

  // Handlers
  async function handleGoogleSignIn() {
    setAuthLoading(true);
    try {
      await signInWithGoogle();
    } catch (e) {
      showToast(mapFirebaseError(e), 'error');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignOut() {
    await signOutGoogle();
    setActiveOverlay('NONE');
    setActiveTab('ARENA');
    setGuestRoute('AUTH');
  }

  async function handleDeleteAccount() {
    if (!user || deletingAccount) return;
    setDeletingAccount(true);
    try {
      await deleteOwnAccountData(user.uid);
      await deleteCurrentFirebaseUser();
      setActiveOverlay('NONE');
      setActiveTab('ARENA');
      setGuestRoute('AUTH');
      showToast('Sua conta e seus dados foram excluídos permanentemente.', 'success');
    } catch (e) {
      showToast(mapFirebaseError(e), 'error');
    } finally {
      setDeletingAccount(false);
    }
  }

  // Render pre-auth / onboarding states
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-obsidian)] text-[var(--gold-accent)] font-display text-lg">
        {t('connectingArena')}
      </div>
    );
  }

  if (!user) {
    return (
      <>
        {guestRoute === 'OFFLINE' ? (
          <OfflineTrainingScreen showBackButton onBack={() => setGuestRoute('AUTH')} />
        ) : guestRoute === 'PRIVACY' ? (
          <PrivacyAndAboutScreen
            onBack={() => setGuestRoute('AUTH')}
            contactEmail={contactEmail}
          />
        ) : (
          <AuthScreen
            loading={authLoading}
            theme={theme}
            contactEmail={contactEmail}
            onChangeTheme={setTheme}
            onSignInGoogle={handleGoogleSignIn}
            onOpenOfflineTraining={() => setGuestRoute('OFFLINE')}
            onOpenPrivacy={() => setGuestRoute('PRIVACY')}
          />
        )}
        <GdprConsentModal
          open={gdprOpen}
          onAccept={() => {
            setGdprAccepted(true);
            setGdprOpen(false);
          }}
          onOpenPrivacy={() => {
            setGdprOpen(false);
            setGuestRoute('PRIVACY');
          }}
        />
        <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  if (!playerLoaded) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-obsidian)] text-[var(--gold-accent)] font-display text-base">
        {t('loadingProfile')}
      </div>
    );
  }

  if (!player || activeOverlay === 'EDIT_PROFILE') {
    return (
      <>
        <RegistrationScreen
          initialName={player?.displayName || user.displayName || ''}
          initialCountryCode={player?.countryCode || 'BR'}
          initialLocality={player?.locality || ''}
          isEditing={Boolean(player)}
          saving={savingProfile}
          onCancel={player ? () => setActiveOverlay('NONE') : undefined}
          onOpenPrivacy={player ? () => setActiveOverlay('PRIVACY') : undefined}
          onSubmit={async (form) => {
            setSavingProfile(true);
            try {
              if (player) {
                await updatePlayerProfile({
                  uid: user.uid,
                  displayName: form.displayName,
                  locality: form.locality,
                });
                setActiveOverlay('NONE');
                showToast(t('profileUpdatedToast'), 'success');
              } else {
                await createPlayerProfile({ uid: user.uid, ...form });
                await ensureWalletInitialized(user.uid);
                showToast('Bem-vindo ao Xadrez Mundial!', 'success');
              }
            } catch (e) {
              showToast(mapFirebaseError(e), 'error');
            } finally {
              setSavingProfile(false);
            }
          }}
        />
        <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  // Admin Dashboard Full View
  if (isAdmin && showAdminPanel) {
    return (
      <div className="min-h-screen bg-[var(--bg-obsidian)] text-[var(--text-primary)] pb-10">
        <AdminDashboardScreen
          adminUid={user.uid}
          competitions={competitions}
          allPlayers={allPlayers}
          payments={allPayments}
          archives={monthlyArchives}
          platformConfig={platformConfig}
          coinExchangeRates={coinExchangeRates}
          contactEmail={contactEmail}
          subscriptionAccessConfig={subscriptionAccessConfig}
          premiumAllowlist={premiumAllowlist}
          subscriptionAccessAudit={subscriptionAccessAudit}
          partnerAds={partnerAds}
          winners={winners}
          revenueEntries={revenueEntries}
          onSwitchToPlayerView={() => setShowAdminPanel(false)}
          onCreateCompetition={async (form) => {
            try {
              const res = await createCompetition(form);
              showToast(
                res.isDraft
                  ? res.qualifierId
                    ? 'Rascunho do Mundial + Qualificação salvo (não publicado). Edite e publique quando quiser!'
                    : 'Rascunho da liga salvo (não publicado). Edite e publique quando quiser!'
                  : res.qualifierId
                  ? 'Copa do Mundo e Qualificação automática publicadas!'
                  : 'Competição publicada com sucesso!',
                'success'
              );
            } catch (e) {
              showToast(mapFirebaseError(e), 'error');
            }
          }}
          onUpdateCompetition={async (params) => {
            try {
              await updateCompetition(params);
              showToast('Competição atualizada com sucesso!', 'success');
            } catch (e) {
              showToast(mapFirebaseError(e), 'error');
            }
          }}
          onPublishOrScheduleCompetition={async (comp, startAtMs, partner) => {
            try {
              await publishOrScheduleCompetition(comp, startAtMs, partner);
              showToast(
                startAtMs === 0
                  ? 'Liga movida para Rascunho (não publicada).'
                  : 'Liga publicada com sucesso!',
                'success'
              );
            } catch (e) {
              showToast(mapFirebaseError(e), 'error');
            }
          }}
          onGenerateSchedule={async (comp) => {
            try {
              const entries = await fetchEntriesOnce(comp.id);
              if (entries.length < 2) {
                showToast('São necessários pelo menos 2 inscritos para gerar jogos.', 'error');
                return;
              }
              const res = await generateWorldCupGroupsAndFixtures(comp, entries);
              if (res.isCountryQualifier && res.fixturesCreated === 0) {
                showToast(
                  'Cada país tem apenas 1 inscrito — você já pode classificar o Top N por país para o Mundial!',
                  'info'
                );
              } else if (res.isCountryQualifier) {
                showToast(
                  `Confrontos nacionais por país gerados (${res.fixturesCreated} jogos)!`,
                  'success'
                );
              } else {
                showToast('Grupos e tabela de confrontos gerados!', 'success');
              }
            } catch (e) {
              showToast(mapFirebaseError(e), 'error');
            }
          }}
          onAdvanceKnockout={async (comp) => {
            try {
              const entries = await fetchEntriesOnce(comp.id);
              await advanceWorldCupKnockout(comp, entries);
              showToast('Fase eliminatória avançada!', 'success');
            } catch (e) {
              showToast(mapFirebaseError(e), 'error');
            }
          }}
          onPromoteQualifierToWorldCup={async (qualifier, worldCup) => {
            try {
              const res = await promoteTopNPerCountryToWorldCup(qualifier, worldCup);
              showToast(
                `${res.qualifiedCount} atleta(s) de ${res.countriesCount} país(es) classificados para o Mundial!`,
                'success'
              );
            } catch (e) {
              showToast(mapFirebaseError(e), 'error');
            }
          }}
          onExtend30D={async (comp) => {
            try {
              await extendDynamicLeague30Days(comp);
              showToast('Prazo estendido em +30 dias!', 'success');
            } catch (e) {
              showToast(mapFirebaseError(e), 'error');
            }
          }}
          onFinishCompetition={async (comp) => {
            try {
              const entries = await fetchEntriesOnce(comp.id);
              const ranked = [...entries].sort((a, b) => b.points - a.points || b.wins - a.wins);
              const linkedQual = findLinkedQualifier(comp, competitions);
              await adminFinishCompetitionAndAward(comp, ranked, linkedQual);
              showToast('Competição encerrada e vencedores premiados!', 'success');
            } catch (e) {
              showToast(mapFirebaseError(e), 'error');
            }
          }}
          onDeleteCompetition={async (compId) => {
            try {
              await adminDeleteCompetition(compId);
              showToast('Competição removida.', 'info');
            } catch (e) {
              showToast(mapFirebaseError(e), 'error');
            }
          }}
          onReviewPayment={async (tx, status, note) => {
            try {
              await adminReviewPaymentTransaction({
                tx,
                newStatus: status,
                adminUid: user.uid,
                adminNote: note,
              });
              showToast('Transação atualizada com sucesso!', 'success');
            } catch (e) {
              showToast(mapFirebaseError(e), 'error');
            }
          }}
          onSavePlatformConfig={async (cfg) => {
            try {
              await savePlatformConfig(cfg, user.uid);
              showToast('Configurações globais salvas!', 'success');
            } catch (e) {
              showToast(mapFirebaseError(e), 'error');
            }
          }}
          onSaveCoinExchangeRates={async (rates) => {
            try {
              await saveCoinExchangeRates(rates, user.uid);
              showToast('Câmbio de moedas (EUR/USD/BRL/AOA) atualizado!', 'success');
            } catch (e) {
              showToast(mapFirebaseError(e), 'error');
            }
          }}
          onSaveContactEmail={async (email) => {
            try {
              const saved = await saveContactEmail(email, user.uid);
              setContactEmail(saved);
              showToast(`E-mail de contacto atualizado para ${saved}!`, 'success');
            } catch (e) {
              showToast(mapFirebaseError(e), 'error');
            }
          }}
          onSaveSubscriptionAccessConfig={async (params) => {
            try {
              await saveSubscriptionAccessConfig({
                ...params,
                previousConfig: subscriptionAccessConfig,
                adminUid: user.uid,
                adminEmail: user.email || '',
              });
              showToast(
                `Modo de assinaturas atualizado para "${params.subscriptions_mode}"!`,
                'success'
              );
            } catch (e) {
              showToast(mapFirebaseError(e), 'error');
            }
          }}
          onUpsertAllowlist={async (params) => {
            try {
              await upsertPremiumAllowlistEntry({
                ...params,
                adminUid: user.uid,
                adminEmail: user.email || '',
              });
              showToast(`Acesso Premium concedido para ${params.identifier}!`, 'success');
            } catch (e) {
              showToast(mapFirebaseError(e), 'error');
            }
          }}
          onRemoveAllowlist={async (entry) => {
            try {
              await removePremiumAllowlistEntry({
                entry,
                adminUid: user.uid,
                adminEmail: user.email || '',
              });
              showToast(`Acesso Premium revogado para ${entry.identifier}.`, 'info');
            } catch (e) {
              showToast(mapFirebaseError(e), 'error');
            }
          }}
          onCreateAd={async (ad) => {
            try {
              await createPartnerAd({ ...ad, adminUid: user.uid });
              showToast('Anúncio publicado!', 'success');
            } catch (e) {
              showToast(mapFirebaseError(e), 'error');
            }
          }}
          onToggleAd={async (ad) => {
            try {
              await togglePartnerAdActive(ad);
            } catch (e) {
              showToast(mapFirebaseError(e), 'error');
            }
          }}
          onDeleteAd={async (adId) => {
            try {
              await deletePartnerAd(adId);
            } catch (e) {
              showToast(mapFirebaseError(e), 'error');
            }
          }}
          onMarkWinnerPaid={async (winnerUid) => {
            try {
              await markWinnerPrizeCredited(winnerUid);
              showToast('Prêmio marcado como pago!', 'success');
            } catch (e) {
              showToast(mapFirebaseError(e), 'error');
            }
          }}
        />
        <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
      </div>
    );
  }

  // Main Responsive Player Application Shell (Desktop Sidebar + Mobile Bottom Nav)
  const navItems: { id: NavTab; label: string; icon: typeof Swords }[] = [
    { id: 'ARENA', label: t('navArena'), icon: Swords },
    { id: 'COMPETITIONS', label: t('navCompetitions'), icon: Trophy },
    { id: 'RANKING', label: t('navRanking'), icon: Award },
    { id: 'FRIENDS', label: t('navFriends'), icon: Users },
    { id: 'TRAINING', label: t('navTraining'), icon: Cpu },
  ];

  function selectNavTab(tab: NavTab) {
    setActiveOverlay('NONE');
    setActiveTab(tab);
  }

  function openWalletScreen(tab: 'DUELS' | 'WALLET' | 'CLUB' = 'DUELS') {
    setWalletInitialTab(tab);
    setActiveOverlay('WALLET');
  }

  function openSubscriptionScreen() {
    openWalletScreen('CLUB');
  }

  const entitlements = getUserEntitlements(
    { uid: user.uid, email: user.email },
    {
      config: subscriptionAccessConfig,
      allowlist: premiumAllowlist,
      subscription,
    }
  );
  const hasActiveSubscription = entitlements.isPremium;

  return (
    <div className="min-h-screen bg-[var(--bg-obsidian)] text-[var(--text-primary)] flex">
      {/* Desktop Sidebar Rail */}
      <aside className="hidden md:flex md:w-64 md:flex-col border-r border-[var(--border-subtle)] bg-[var(--surface-charcoal)] sticky top-0 h-screen p-4 justify-between shrink-0">
        <div className="space-y-6">
          <div className="flex items-center gap-3 px-2 pt-1">
            <img
              src={`${import.meta.env.BASE_URL}images/ic_launcher_art.jpg`}
              alt="Xadrez Mundial"
              className="w-9 h-9 rounded-xl object-cover border border-[var(--gold-accent)]/40"
            />
            <div>
              <div className="font-display text-sm font-bold text-[var(--gold-accent)]">
                Xadrez Mundial
              </div>
              <div className="text-[10px] text-[var(--text-secondary)]">{t('officialArena')}</div>
            </div>
          </div>

          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeOverlay === 'NONE' && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectNavTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    active
                      ? 'bg-[var(--gold-accent)] text-[#111318]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-variant)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => openWalletScreen('DUELS')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                activeOverlay === 'WALLET' && walletInitialTab !== 'CLUB'
                  ? 'bg-[var(--gold-accent)] text-[#111318]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-variant)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Wallet className="w-4 h-4" />
              <span>{t('navWallet')}</span>
            </button>

            <button
              type="button"
              onClick={openSubscriptionScreen}
              className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                activeOverlay === 'WALLET' && walletInitialTab === 'CLUB'
                  ? 'bg-[var(--gold-accent)] text-[#111318]'
                  : 'border border-[var(--gold-accent)]/35 bg-[var(--gold-soft)] text-[var(--gold-accent)] hover:opacity-90'
              }`}
            >
              <span className="flex items-center gap-3">
                <Crown className="w-4 h-4" />
                <span>Assinatura</span>
              </span>
              {hasActiveSubscription && (
                <span className="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-black/20">
                  {entitlements.source === 'global_override' ? 'PROMO' : 'VIP'}
                </span>
              )}
            </button>
          </nav>
        </div>

        <div className="space-y-3">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowAdminPanel(true)}
              className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border border-[var(--gold-accent)]/45 bg-[var(--gold-soft)] text-[var(--gold-accent)] text-xs font-bold hover:opacity-90 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{t('adminPanel')}</span>
            </button>
          )}
          <div className="pt-2 border-t border-[var(--border-subtle)]/70 flex flex-col gap-1 px-1 text-[11px] text-[var(--text-secondary)]">
            <a
              href={`${import.meta.env.BASE_URL}privacidade`}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--gold-accent)] hover:underline transition"
            >
              Política de Privacidade
            </a>
            <a
              href={`${import.meta.env.BASE_URL}termos`}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--gold-accent)] hover:underline transition"
            >
              Termos de Uso
            </a>
            <a
              href={`${import.meta.env.BASE_URL}excluir-conta`}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--gold-accent)] hover:underline transition"
            >
              Excluir Conta e Dados
            </a>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 pb-24 md:pb-8">
        {/* Mobile Quick Admin Floating Bar if Admin */}
        {isAdmin && (
          <div className="md:hidden px-4 pt-3 flex justify-end">
            <button
              type="button"
              onClick={() => setShowAdminPanel(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--gold-accent)]/50 bg-[var(--gold-soft)] text-[var(--gold-accent)] text-xs font-bold cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Painel Admin</span>
            </button>
          </div>
        )}

        {activeOverlay === 'PRIVACY' ? (
          <PrivacyAndAboutScreen
            onBack={() => setActiveOverlay('NONE')}
            contactEmail={contactEmail}
            isLoggedIn
            deletingAccount={deletingAccount}
            onDeleteAccount={handleDeleteAccount}
          />
        ) : activeOverlay === 'MATCH' ? (
          <OnlineMatchScreen
            match={activeMatch}
            currentPlayer={player}
            onBack={() => setActiveOverlay('NONE')}
            onSubmitMove={async (p) => {
              try {
                await submitOnlineMove(p);
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onOfferDraw={async (id) => {
              try {
                await offerDraw(id, player.userId);
                showToast('Proposta de empate enviada.', 'info');
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onRespondDraw={async (m, acc) => {
              try {
                await respondDraw(m, acc);
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onResign={async (m) => {
              try {
                await resignOnlineMatch(m, player.userId);
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onTimeout={async (m, loserColor) => {
              try {
                await claimOnlineTimeout(m, loserColor);
              } catch {
                // ignore duplicate timeout
              }
            }}
          />
        ) : activeOverlay === 'COMP_DETAIL' && selectedCompetition ? (
          <CompetitionDetailScreen
            competition={selectedCompetition}
            allCompetitions={publishedCompetitions}
            currentPlayer={player}
            subscription={subscription}
            entitlements={entitlements}
            isAdmin={isAdmin}
            allPlayers={allPlayers}
            onBack={() => setActiveOverlay('NONE')}
            onOpenCompetition={(compId) => setSelectedCompetitionId(compId)}
            onInspectPlayer={setInspectedPlayer}
            onJoinFree={async (comp) => {
              try {
                await joinCompetition({ competition: comp, player });
                showToast('Inscrição confirmada!', 'success');
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onOpenPaidCheckout={(comp, slotType) => {
              setPendingStripeCheckout(null);
              setPendingLocalTxId(null);
              setCheckoutTarget({ competition: comp, slotType });
            }}
            onStartFixtureMatch={async (comp, fix) => {
              try {
                const matchId = await startFixtureMatch({ competition: comp, fixture: fix });
                setActiveMatchId(matchId);
                setActiveOverlay('MATCH');
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onCheckInFixture={async (comp, fix) => {
              try {
                const res = await checkInCoinLeagueFixture({
                  competition: comp,
                  fixture: fix,
                  currentPlayer: player,
                });
                if (res.started) {
                  setActiveMatchId(res.matchId);
                  setActiveOverlay('MATCH');
                } else {
                  showToast(
                    'Presença confirmada! Aguardando adversário (tempo máximo de espera: 10 min).',
                    'success'
                  );
                }
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onResolveFixtureWO={async (comp, fix) => {
              try {
                const res = await resolveExpiredCoinFixtureWO({
                  competition: comp,
                  fixture: fix,
                  actingUserId: player.userId,
                  isAdmin,
                });
                showToast(res.message, res.outcome === 'SINGLE_WO' ? 'success' : 'info');
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onClaimCoinLeaguePayout={async (comp) => {
              try {
                const res = await claimCoinLeagueFinalPayout({
                  competition: comp,
                  userId: player.userId,
                });
                if (res.claimed) {
                  showToast(
                    `+${res.netCoins.toLocaleString('pt-PT')} moedas adicionadas à sua carteira!`,
                    'success'
                  );
                }
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onOpenMatch={(matchId) => {
              setActiveMatchId(matchId);
              setActiveOverlay('MATCH');
            }}
            onSendMessage={async (compId, text) => {
              try {
                await sendCompetitionChatMessage({ competitionId: compId, player, text });
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onDeleteMessage={async (compId, msgId) => {
              try {
                await deleteCompetitionChatMessage(compId, msgId);
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
          />
        ) : activeOverlay === 'WALLET' ? (
          <WalletScreen
            player={player}
            wallet={wallet}
            wagers={wagers}
            payments={myPayments}
            subscription={subscription}
            entitlements={entitlements}
            platformConfig={platformConfig}
            coinExchangeRates={coinExchangeRates}
            myWinnerRecord={myWinnerRecord}
            pendingCheckoutBanner={pendingStripeCheckout}
            initialTab={walletInitialTab}
            onBack={() => setActiveOverlay('NONE')}
            onCreateDuel={async (stake, label) => {
              try {
                await createDuelWager({
                  creator: player,
                  stakeCoins: stake,
                  targetLabel: label,
                  feePercent: platformConfig.duelFeePercent,
                });
                showToast('Duelo publicado na Arena!', 'success');
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onAcceptDuel={async (w) => {
              try {
                const matchId = await acceptDuelWager({ wager: w, opponent: player });
                setActiveMatchId(matchId);
                setActiveOverlay('MATCH');
                showToast('Duelo aceito! Bom jogo!', 'success');
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onCancelDuel={async (w) => {
              try {
                await cancelDuelWager(w, player.userId);
                showToast('Duelo cancelado e moedas devolvidas.', 'info');
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onSavePayoutConfig={async (cfg) => {
              try {
                await saveWalletPayoutConfig({ uid: player.userId, ...cfg });
                showToast('Dados para recebimento de prêmios salvos!', 'success');
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onStartCoinPurchase={async (pkg, method) => {
              try {
                const cur = resolveStripeCurrencyForCountry(player.countryCode);
                const res = await startStripeOrLocalPayment({
                  player,
                  targetType: 'WALLET_DEPOSIT',
                  competitionId: 'WALLET_DEPOSIT',
                  competitionTitle: `Depósito ${pkg.coins} Moedas`,
                  amount: pkg.priceEur,
                  currency: method.startsWith('LOCAL') || method === 'MULTICAIXA_EXPRESS' || method === 'BANK_TRANSFER_IBAN' ? 'EUR' : cur,
                  method,
                  externalTokenHint: `coins:${pkg.coins}`,
                });
                if (res.clientSecret || res.checkoutUrl) {
                  setPendingStripeCheckout({
                    txId: res.txId,
                    referenceCode: res.referenceCode,
                    checkoutUrl: res.checkoutUrl,
                    clientSecret: res.clientSecret,
                  });
                }
                showToast(`Pedido ${res.referenceCode} criado!`, 'success');
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onStartSubscriptionPurchase={async (planId, priceEur, coins, method) => {
              try {
                const cur = resolveStripeCurrencyForCountry(player.countryCode);
                const res = await startStripeOrLocalPayment({
                  player,
                  targetType: 'SUBSCRIPTION',
                  competitionId: 'SUBSCRIPTION',
                  competitionTitle: `Assinatura Clube ${planId}`,
                  amount: priceEur,
                  currency: method === 'MULTICAIXA_EXPRESS' || method === 'BANK_TRANSFER_IBAN' ? 'EUR' : cur,
                  method,
                  externalTokenHint: `plan:${planId}|coins:${coins}`,
                });
                if (res.clientSecret || res.checkoutUrl) {
                  setPendingStripeCheckout({
                    txId: res.txId,
                    referenceCode: res.referenceCode,
                    checkoutUrl: res.checkoutUrl,
                    clientSecret: res.clientSecret,
                  });
                }
                showToast(`Pedido Clube ${planId} criado!`, 'success');
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onStartDonation={async (amountEur, tierLabel, method) => {
              try {
                const cur = resolveStripeCurrencyForCountry(player.countryCode);
                const res = await startStripeOrLocalPayment({
                  player,
                  targetType: 'DONATION',
                  competitionId: 'DONATION',
                  competitionTitle: `Doação • ${tierLabel}`,
                  amount: amountEur,
                  currency: method === 'MULTICAIXA_EXPRESS' || method === 'BANK_TRANSFER_IBAN' ? 'EUR' : cur,
                  method,
                });
                if (res.clientSecret || res.checkoutUrl) {
                  setPendingStripeCheckout({
                    txId: res.txId,
                    referenceCode: res.referenceCode,
                    checkoutUrl: res.checkoutUrl,
                    clientSecret: res.clientSecret,
                  });
                }
                showToast('Obrigado pelo apoio! Pedido registrado.', 'success');
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onCancelSubscription={async () => {
              try {
                await cancelClubSubscription(player.userId);
                showToast('Assinatura cancelada.', 'info');
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onVerifyStripeTx={async (tx) => {
              try {
                const r = await reconcileStripeTransaction({ tx });
                showToast(r.message, r.status === 'APPROVED' ? 'success' : 'info');
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onUploadProofTx={async (txId, proof) => {
              try {
                await submitPaymentProof({ txId, ...proof });
                showToast('Comprovativo enviado para análise!', 'success');
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onClaimWinnerPrize={async (winner) => {
              try {
                await markWinnerPrizeCredited(winner.userId);
                showToast('Recebimento de prêmio confirmado!', 'success');
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
          />
        ) : activeTab === 'COMPETITIONS' ? (
          <CompetitionsScreen
            competitions={publishedCompetitions}
            currentPlayer={player}
            onSelectCompetition={(c) => {
              setSelectedCompetitionId(c.id);
              setActiveOverlay('COMP_DETAIL');
            }}
          />
        ) : activeTab === 'RANKING' ? (
          <RankingsScreen
            currentPlayer={player}
            allPlayers={allPlayers}
            archives={monthlyArchives}
            onInspectPlayer={setInspectedPlayer}
          />
        ) : activeTab === 'FRIENDS' ? (
          <FriendsScreen
            currentPlayer={player}
            allPlayers={allPlayers}
            friendships={friendships}
            onInspectPlayer={setInspectedPlayer}
            onSendFriendRequest={async (target) => {
              try {
                await sendFriendRequest(player, target);
                showToast(`Pedido enviado para ${target.displayName}!`, 'success');
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onRespondFriendRequest={async (id, status) => {
              try {
                await respondFriendRequest(id, status);
                showToast(status === 'ACCEPTED' ? 'Amizade aceita!' : 'Convite recusado.', 'info');
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onRemoveFriendship={async (id) => {
              try {
                await removeFriendship(id);
                showToast('Amizade removida.', 'info');
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onChallengeFriend={async (friend, tc, stakeCoins) => {
              try {
                if (stakeCoins > 0) {
                  await createDuelWager({
                    creator: player,
                    friend,
                    stakeCoins,
                    feePercent: platformConfig.duelFeePercent,
                    targetLabel: `Duelo Privado ${tc.label} • ${stakeCoins} moedas`,
                  });
                  showToast(
                    `Duelo de ${stakeCoins} moedas enviado para ${friend.displayName}!`,
                    'success'
                  );
                } else {
                  const matchId = await createPrivateFriendMatch({
                    creator: player,
                    friend,
                    baseSeconds: tc.baseSeconds,
                    incrementSeconds: tc.incrementSeconds,
                  });
                  setActiveMatchId(matchId);
                  setActiveOverlay('MATCH');
                  showToast(`Desafio enviado para ${friend.displayName}!`, 'success');
                }
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
          />
        ) : activeTab === 'TRAINING' ? (
          <OfflineTrainingScreen />
        ) : (
          <ArenaHomeScreen
            player={player}
            allPlayers={allPlayers}
            wallet={wallet}
            matches={matches}
            wagers={wagers}
            competitions={publishedCompetitions}
            notifications={notifications}
            partnerAds={partnerAds}
            subscription={subscription}
            entitlements={entitlements}
            theme={theme}
            onChangeTheme={setTheme}
            onCreateOpenMatch={async (tc) => {
              try {
                const id = await createOpenMatch({
                  player,
                  matchType: 'RANKED',
                  baseSeconds: tc.baseSeconds,
                  incrementSeconds: tc.incrementSeconds,
                });
                setActiveMatchId(id);
                setActiveOverlay('MATCH');
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onJoinOpenMatch={async (matchId) => {
              try {
                await joinOpenMatch(matchId, player);
                setActiveMatchId(matchId);
                setActiveOverlay('MATCH');
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onAcceptPrivateMatch={async (matchId) => {
              try {
                await acceptPrivateMatch(matchId);
                setActiveMatchId(matchId);
                setActiveOverlay('MATCH');
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onAcceptDuel={async (wager) => {
              try {
                const matchId = await acceptDuelWager({ wager, opponent: player });
                setActiveMatchId(matchId);
                setActiveOverlay('MATCH');
                showToast('Duelo com moedas iniciado!', 'success');
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onCancelMatch={async (matchId) => {
              try {
                await cancelWaitingMatch(matchId);
                showToast('Sala cancelada.', 'info');
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onOpenMatch={(matchId) => {
              setActiveMatchId(matchId);
              setActiveOverlay('MATCH');
            }}
            onOpenWallet={() => openWalletScreen('DUELS')}
            onOpenSubscription={openSubscriptionScreen}
            onOpenCompetitions={() => selectNavTab('COMPETITIONS')}
            onOpenOfflineTraining={() => selectNavTab('TRAINING')}
            onRespondNotification={async (notifId, status) => {
              try {
                await respondLeagueNotification(notifId, status);
                showToast('Resposta registrada!', 'success');
              } catch (e) {
                showToast(mapFirebaseError(e), 'error');
              }
            }}
            onEditProfile={() => setActiveOverlay('EDIT_PROFILE')}
            onOpenPrivacy={() => setActiveOverlay('PRIVACY')}
            onSignOut={handleSignOut}
          />
        )}

        {/* Free-tier Ads across non-Arena screens (hidden automatically for active Clube VIP subscribers and during live matches) */}
        {activeOverlay !== 'MATCH' &&
          !(activeOverlay === 'NONE' && activeTab === 'ARENA') &&
          !(activeOverlay === 'WALLET' && walletInitialTab === 'CLUB') && (
            <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-2">
              <PartnerAdCarousel
                ads={partnerAds}
                subscription={subscription}
                entitlements={entitlements}
                onOpenSubscription={openSubscriptionScreen}
              />
            </div>
          )}

        <footer className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-4 mt-4 border-t border-[var(--border-subtle)]/60 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
          <div>
            Xadrez Mundial ({APP_PACKAGE_ID}) • Moedas virtuais sem saque em dinheiro real
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => setActiveOverlay('PRIVACY')}
              className="hover:text-[var(--gold-accent)] hover:underline cursor-pointer"
            >
              Privacidade no App
            </button>
            <a
              href={`${import.meta.env.BASE_URL}privacidade`}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--gold-accent)] hover:underline"
            >
              Política de Privacidade
            </a>
            <a
              href={`${import.meta.env.BASE_URL}termos`}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--gold-accent)] hover:underline"
            >
              Termos de Uso
            </a>
            <a
              href={`${import.meta.env.BASE_URL}excluir-conta`}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--gold-accent)] hover:underline"
            >
              Excluir Conta e Dados
            </a>
            <a
              href={`mailto:${contactEmail}`}
              className="hover:text-[var(--gold-accent)] hover:underline"
            >
              {contactEmail}
            </a>
          </div>
        </footer>
      </main>

      {/* Mobile & Tablet Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--border-subtle)] bg-[var(--surface-charcoal)]/95 backdrop-blur-md px-1.5 py-1.5 flex items-center justify-around">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeOverlay === 'NONE' && activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectNavTab(item.id)}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-bold cursor-pointer ${
                active ? 'text-[var(--gold-accent)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={openSubscriptionScreen}
          className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-bold cursor-pointer ${
            activeOverlay === 'WALLET' && walletInitialTab === 'CLUB'
              ? 'text-[var(--gold-accent)]'
              : 'text-[var(--gold-accent)]/85'
          }`}
        >
          <Crown className="w-5 h-5" />
          <span>Assinar</span>
        </button>
      </nav>

      {/* Shared Modals */}
      <PlayerProfileModal
        player={inspectedPlayer}
        currentUserId={player.userId}
        friendships={friendships}
        onClose={() => setInspectedPlayer(null)}
        onAddFriend={async (target) => {
          try {
            await sendFriendRequest(player, target);
            showToast(`Pedido de amizade enviado para ${target.displayName}!`, 'success');
          } catch (e) {
            showToast(mapFirebaseError(e), 'error');
          }
        }}
        onChallengePrivate={async (target, stakeCoins) => {
          setInspectedPlayer(null);
          try {
            if (stakeCoins > 0) {
              await createDuelWager({
                creator: player,
                friend: target,
                stakeCoins,
                feePercent: platformConfig.duelFeePercent,
                targetLabel: `Duelo X1 Blitz 5+2 • ${stakeCoins} moedas`,
              });
              showToast(
                `Duelo de ${stakeCoins} moedas enviado para ${target.displayName}!`,
                'success'
              );
            } else {
              const matchId = await createPrivateFriendMatch({
                creator: player,
                friend: target,
                baseSeconds: 300,
                incrementSeconds: 2,
              });
              setActiveMatchId(matchId);
              setActiveOverlay('MATCH');
              showToast(`Desafio enviado para ${target.displayName}!`, 'success');
            }
          } catch (e) {
            showToast(mapFirebaseError(e), 'error');
          }
        }}
      />

      <LeagueCheckoutModal
        open={Boolean(checkoutTarget)}
        competition={checkoutTarget?.competition ?? null}
        slotType={checkoutTarget?.slotType ?? 'ATIVO'}
        player={player}
        wallet={wallet}
        platformConfig={platformConfig}
        pendingStripeTx={pendingStripeCheckout}
        pendingLocalTx={pendingLocalTx}
        onClose={() => {
          setCheckoutTarget(null);
          setPendingStripeCheckout(null);
          setPendingLocalTxId(null);
        }}
        onPayWithCoins={async (comp, coinsRequired, slotType) => {
          await payLeagueWithWalletCoins({
            competition: comp,
            player,
            coinsRequired,
            slotType,
          });
          setCheckoutTarget(null);
          showToast('Inscrição liberada com Moedas da Arena!', 'success');
        }}
        onPayWithReserveCredit={async (comp, amount, slotType) => {
          await payLeagueWithReserveCredit({
            competition: comp,
            player,
            creditUsed: amount,
            slotType,
          });
          setCheckoutTarget(null);
          showToast('Crédito de Reserva aplicado com sucesso!', 'success');
        }}
        onStartStripeCheckout={async (comp, method, currency, slotType) => {
          const res = await startStripeOrLocalPayment({
            player,
            targetType: 'LEAGUE_ENTRY',
            competitionId: comp.id,
            competitionTitle: comp.title,
            amount: comp.entryFeeAmount,
            currency,
            method,
            slotType,
          });
          if (res.clientSecret || res.checkoutUrl) {
            setPendingStripeCheckout({
              txId: res.txId,
              referenceCode: res.referenceCode,
              checkoutUrl: res.checkoutUrl,
              clientSecret: res.clientSecret,
            });
          }
        }}
        onStartLocalTransfer={async (comp, method, slotType) => {
          const res = await startStripeOrLocalPayment({
            player,
            targetType: 'LEAGUE_ENTRY',
            competitionId: comp.id,
            competitionTitle: comp.title,
            amount: comp.entryFeeAmount,
            currency: comp.entryFeeCurrency,
            method,
            slotType,
          });
          setPendingLocalTxId(res.txId);
        }}
        onUploadProof={async (txId, proof) => {
          await submitPaymentProof({ txId, ...proof });
          showToast('Comprovativo enviado para aprovação do Admin!', 'success');
        }}
        onVerifyStripeNow={async (txId) => {
          const tx = myPayments.find((t) => t.id === txId);
          const res = tx
            ? await reconcileStripeTransaction({ tx })
            : await reconcileStripeTransactionById({ txId });
          showToast(res.message, res.status === 'APPROVED' ? 'success' : 'info');
          if (res.status === 'APPROVED') {
            setCheckoutTarget(null);
            setPendingStripeCheckout(null);
          }
        }}
        onCancelStripePending={async (txId) => {
          const tx = myPayments.find((t) => t.id === txId);
          const res = tx
            ? await reconcileStripeTransaction({ tx, cancelIfUnpaid: true })
            : await reconcileStripeTransactionById({ txId, cancelIfUnpaid: true });
          setPendingStripeCheckout(null);
          showToast(res.message || 'Pedido Stripe cancelado.', 'info');
        }}
        onOpenWallet={() => setActiveOverlay('WALLET')}
      />

      <GdprConsentModal
        open={gdprOpen}
        onAccept={() => {
          setGdprAccepted(true);
          setGdprOpen(false);
        }}
        onOpenPrivacy={() => {
          setGdprOpen(false);
          setActiveOverlay('PRIVACY');
        }}
      />

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
