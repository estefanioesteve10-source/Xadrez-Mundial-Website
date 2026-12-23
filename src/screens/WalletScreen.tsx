import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Coins,
  Copy,
  CreditCard,
  Crown,
  ExternalLink,
  Heart,
  Landmark,
  RefreshCw,
  Shield,
  Swords,
  Trash2,
  Upload,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { CountryFlag } from '../components/CountryFlag';
import { StripeEmbeddedForm } from '../components/StripeEmbeddedForm';
import { useI18n } from '../i18n';
import { UserEntitlements } from '../data/entitlements';
import {
  ClubSubscription,
  CoinExchangeRates,
  DEFAULT_COIN_EXCHANGE_RATES,
  LeagueWinnerRecord,
  MatchWager,
  PaymentMethodCode,
  PaymentTransaction,
  PayoutMethod,
  PlatformConfig,
  PlayerProfile,
  WALLET_COIN_PACKAGES,
  WalletAccount,
} from '../data/models';
import {
  computeClubPlanMonthlyCoins,
  formatAmountForUser,
} from '../payment/localCurrency';
import { resolveStripeCurrencyForCountry } from '../payment/paymentProvider';
import { processPaymentProofFile } from '../payment/proofHelper';

export function WalletScreen({
  player,
  wallet,
  wagers,
  payments,
  subscription,
  entitlements,
  platformConfig,
  coinExchangeRates = DEFAULT_COIN_EXCHANGE_RATES,
  myWinnerRecord,
  pendingCheckoutBanner,
  initialTab = 'DUELS',
  onBack,
  onCreateDuel,
  onAcceptDuel,
  onCancelDuel,
  onSavePayoutConfig,
  onStartCoinPurchase,
  onStartSubscriptionPurchase,
  onStartDonation,
  onCancelSubscription,
  onVerifyStripeTx,
  onUploadProofTx,
  onClaimWinnerPrize,
}: {
  player: PlayerProfile;
  wallet: WalletAccount | null;
  wagers: MatchWager[];
  payments: PaymentTransaction[];
  subscription: ClubSubscription | null;
  entitlements?: UserEntitlements;
  platformConfig: PlatformConfig;
  coinExchangeRates?: CoinExchangeRates;
  myWinnerRecord: LeagueWinnerRecord | null;
  pendingCheckoutBanner: {
    txId: string;
    referenceCode: string;
    checkoutUrl?: string;
    clientSecret?: string;
  } | null;
  initialTab?: 'DUELS' | 'WALLET' | 'CLUB';
  onBack: () => void;
  onCreateDuel: (stakeCoins: number, label: string) => Promise<void>;
  onAcceptDuel: (wager: MatchWager) => Promise<void>;
  onCancelDuel: (wager: MatchWager) => Promise<void>;
  onSavePayoutConfig: (cfg: {
    payoutMethod: PayoutMethod;
    payoutKey: string;
    accountHolderName: string;
    payoutNote: string;
  }) => Promise<void>;
  onStartCoinPurchase: (
    pkg: (typeof WALLET_COIN_PACKAGES)[number],
    method: PaymentMethodCode
  ) => Promise<void>;
  onStartSubscriptionPurchase: (
    planId: 'BRONZE' | 'PRATA' | 'OURO',
    priceEur: number,
    coins: number,
    method: PaymentMethodCode
  ) => Promise<void>;
  onStartDonation: (amountEur: number, tierLabel: string, method: PaymentMethodCode) => Promise<void>;
  onCancelSubscription: () => Promise<void>;
  onVerifyStripeTx: (tx: PaymentTransaction) => Promise<void>;
  onUploadProofTx: (
    txId: string,
    proof: { fileName: string; mimeType: string; sizeBytes: number; base64Data: string }
  ) => Promise<void>;
  onClaimWinnerPrize: (winner: LeagueWinnerRecord) => Promise<void>;
}) {
  const { t } = useI18n();
  // STRICTLY 3 TABS: Duelos, Carteira, Clube (No odds/predictions tab, No coin withdrawal button)
  const [tab, setTab] = useState<'DUELS' | 'WALLET' | 'CLUB'>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);
  const [duelStake, setDuelStake] = useState(100);
  const [duelLabel, setDuelLabel] = useState('Desafio 5+2 na Arena');
  const [payoutMethod, setPayoutMethod] = useState<PayoutMethod>(wallet?.payoutMethod ?? 'NONE');
  const [payoutKey, setPayoutKey] = useState(wallet?.payoutKey ?? '');
  const [accountHolderName, setAccountHolderName] = useState(wallet?.accountHolderName ?? '');
  const [payoutNote, setPayoutNote] = useState(wallet?.payoutNote ?? '');
  const [payMethodChoice, setPayMethodChoice] = useState<'STRIPE' | 'IBAN' | 'MULTICAIXA'>('STRIPE');
  const [busy, setBusy] = useState(false);
  const [pendingAcceptDuel, setPendingAcceptDuel] = useState<MatchWager | null>(null);

  const stripeCurrency = resolveStripeCurrencyForCountry(player.countryCode);
  const stripeMethod: PaymentMethodCode =
    player.countryCode === 'PT'
      ? 'STRIPE_CHECKOUT_MBWAY'
      : player.countryCode === 'BR'
      ? 'STRIPE_CHECKOUT_PIX'
      : 'STRIPE_CHECKOUT_CARD';

  const resolvedMethod: PaymentMethodCode =
    payMethodChoice === 'MULTICAIXA'
      ? 'MULTICAIXA_EXPRESS'
      : payMethodChoice === 'IBAN'
      ? 'BANK_TRANSFER_IBAN'
      : stripeMethod;

  const openDuels = wagers.filter((w) => w.status === 'OPEN');

  async function runBusy(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  }

  async function handleProofFile(txId: string, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    await runBusy(async () => {
      const encoded = await processPaymentProofFile(file);
      await onUploadProofTx(txId, encoded);
    });
  }

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] hover:border-[var(--gold-accent)] cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="font-display text-2xl font-bold text-[var(--gold-accent)]">
              Carteira, Duelos & Clube
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Moedas virtuais sem valor monetário • Prêmios exclusivos de ligas de mérito
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-[var(--gold-accent)]/35 bg-[var(--gold-soft)] px-4 py-2.5">
          <Coins className="w-5 h-5 text-[var(--gold-accent)]" />
          <div>
            <div className="text-[10px] uppercase font-bold text-[var(--text-secondary)]">
              Saldo Arena
            </div>
            <div className="font-mono-clock text-lg font-bold text-[var(--gold-accent)]">
              {(wallet?.arenaCoins ?? 0).toLocaleString('pt-BR')}
            </div>
          </div>
        </div>
      </div>

      {/* Winner Prize Claim Card (if applicable) */}
      {myWinnerRecord && !myWinnerRecord.prizeCredited && (
        <div className="rounded-2xl border border-[var(--emerald-accent)]/50 bg-[var(--emerald-soft)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Crown className="w-6 h-6 text-[var(--gold-accent)] shrink-0" />
            <div>
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                Prêmio Oficial Conquistado: {myWinnerRecord.rank}º lugar em{' '}
                {myWinnerRecord.competitionTitle}
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Premiação:{' '}
                {formatAmountForUser(
                  myWinnerRecord.prizeAmount,
                  myWinnerRecord.prizeCurrency,
                  player.countryCode
                )}
                . Configure sua chave na aba Carteira e confirme a solicitação.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => runBusy(() => onClaimWinnerPrize(myWinnerRecord))}
            className="px-4 py-2 rounded-xl bg-[var(--emerald-accent)] text-[#0F1419] text-xs font-bold shrink-0 cursor-pointer"
          >
            Confirmar Recebimento
          </button>
        </div>
      )}

      {/* Pending Stripe Banner / In-App Embedded Checkout */}
      {pendingCheckoutBanner && (
        <div className="rounded-2xl border border-[var(--gold-accent)]/50 bg-[var(--gold-soft)]/50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-[var(--gold-accent)]">
                Pagamento Seguro Stripe • Ref: {pendingCheckoutBanner.referenceCode}
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                {pendingCheckoutBanner.clientSecret
                  ? 'Conclua o pagamento diretamente no formulário abaixo.'
                  : 'Conclua o pagamento na Stripe e clique em Verificar na lista de transações abaixo.'}
              </p>
            </div>
            {!pendingCheckoutBanner.clientSecret && pendingCheckoutBanner.checkoutUrl && (
              <div className="flex items-center gap-2">
                <a
                  href={pendingCheckoutBanner.checkoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--gold-accent)] text-[#111318] text-xs font-bold"
                >
                  <span>Abrir Stripe</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() =>
                    navigator.clipboard?.writeText(pendingCheckoutBanner.checkoutUrl || '')
                  }
                  className="p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] cursor-pointer"
                  title="Copiar link"
                >
                  <Copy className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {pendingCheckoutBanner.clientSecret && (
            <StripeEmbeddedForm
              clientSecret={pendingCheckoutBanner.clientSecret}
              onComplete={() => {
                const tx = payments.find((p) => p.id === pendingCheckoutBanner.txId);
                if (tx) runBusy(() => onVerifyStripeTx(tx));
              }}
            />
          )}
        </div>
      )}

      {/* Strictly 3 Tabs */}
      <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-1.5">
        {[
          { id: 'DUELS', label: t('tabDuels'), icon: Swords },
          { id: 'WALLET', label: t('tabWallet'), icon: CreditCard },
          { id: 'CLUB', label: t('tabClub'), icon: Shield },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`inline-flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                active
                  ? 'bg-[var(--gold-accent)] text-[#111318]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: DUELS */}
      {tab === 'DUELS' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-5 space-y-4">
            <h2 className="font-display text-base font-bold text-[var(--gold-accent)]">
              Lançar Desafio 1 vs 1
            </h2>
            <div className="space-y-2">
              <label className="text-xs font-semibold text-[var(--text-secondary)] block">
                Título / Ritmo do Duelo
              </label>
              <input
                type="text"
                value={duelLabel}
                maxLength={100}
                onChange={(e) => setDuelLabel(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3.5 py-2.5 text-xs"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-[var(--text-secondary)] block">
                Valor do Duelo (Moedas da Arena • Taxa: {platformConfig.duelFeePercent}%)
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {[0, 50, 100, 250, 500, 1000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setDuelStake(amt)}
                    className={`py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                      duelStake === amt
                        ? 'border-[var(--gold-accent)] bg-[var(--gold-soft)] text-[var(--gold-accent)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-variant)]'
                    }`}
                  >
                    {amt === 0 ? 'Amist.' : `${amt}`}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-[var(--text-secondary)]">
                  Personalizado (0 ou 50–10.000):
                </span>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  step={50}
                  value={duelStake}
                  onChange={(e) =>
                    setDuelStake(Math.max(0, Math.min(10000, Number(e.target.value) || 0)))
                  }
                  className="w-24 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-2.5 py-1.5 text-xs font-bold text-center text-[var(--gold-accent)]"
                />
              </div>
              {duelStake > 0 && (
                <p className="text-[11px] text-[var(--emerald-accent)] font-semibold">
                  Pote total: {(duelStake * 2).toLocaleString('pt-PT')} moedas • Prêmio do vencedor:{' '}
                  {Math.max(
                    0,
                    duelStake * 2 - Math.floor((duelStake * 2 * platformConfig.duelFeePercent) / 100)
                  ).toLocaleString('pt-PT')}{' '}
                  moedas
                </p>
              )}
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => runBusy(() => onCreateDuel(duelStake, duelLabel))}
              className="w-full py-3 rounded-xl bg-[var(--gold-accent)] text-[#111318] text-xs font-bold hover:opacity-90 cursor-pointer"
            >
              Publicar Duelo na Arena
            </button>
          </section>

          <section className="lg:col-span-7 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-5 space-y-3">
            <h2 className="font-display text-base font-bold">
              Duelos Abertos ({openDuels.length})
            </h2>
            {openDuels.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] py-6 text-center">
                Nenhum duelo aberto no momento. Crie um desafio ao lado!
              </p>
            ) : (
              <div className="space-y-2.5">
                {openDuels.map((w) => {
                  const isMine = w.creatorId === player.userId;
                  return (
                    <div
                      key={w.id}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] p-3.5 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-sm font-bold flex items-center gap-2">
                          <CountryFlag code={w.creatorCountry} size="sm" />
                          <span>{w.creatorName}</span>
                          <span className="px-2 py-0.5 rounded bg-[var(--gold-soft)] text-[var(--gold-accent)] text-[11px]">
                            {w.stakeCoins === 0 ? 'Amistoso' : `${w.stakeCoins} moedas`}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                          {w.targetLabel}
                        </p>
                      </div>
                      {isMine ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => runBusy(() => onCancelDuel(w))}
                          className="p-2 rounded-lg border border-[var(--border-subtle)] text-[var(--danger-accent)] cursor-pointer"
                          title="Cancelar duelo"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setPendingAcceptDuel(w)}
                          className="px-4 py-2 rounded-xl bg-[var(--emerald-accent)] text-[#0F1419] text-xs font-bold cursor-pointer"
                        >
                          Aceitar e Jogar
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: WALLET (Deposits + History + Prize Payout Settings — NO coin withdrawal button!) */}
      {tab === 'WALLET' && (
        <div className="space-y-6">
          {/* Payment Method Selector */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[var(--gold-accent)]">
                Adquirir Moedas da Arena
              </h2>
              <div className="flex items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setPayMethodChoice('STRIPE')}
                  className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                    payMethodChoice === 'STRIPE'
                      ? 'border-[var(--gold-accent)] bg-[var(--gold-soft)] text-[var(--gold-accent)]'
                      : 'border-[var(--border-subtle)]'
                  }`}
                >
                  Stripe ({stripeCurrency})
                </button>
                {platformConfig.ibanEnabled && (
                  <button
                    type="button"
                    onClick={() => setPayMethodChoice('IBAN')}
                    className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                      payMethodChoice === 'IBAN'
                        ? 'border-[var(--gold-accent)] bg-[var(--gold-soft)] text-[var(--gold-accent)]'
                        : 'border-[var(--border-subtle)]'
                    }`}
                  >
                    IBAN
                  </button>
                )}
                {platformConfig.multicaixaExpressEnabled && (
                  <button
                    type="button"
                    onClick={() => setPayMethodChoice('MULTICAIXA')}
                    className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                      payMethodChoice === 'MULTICAIXA'
                        ? 'border-[var(--gold-accent)] bg-[var(--gold-soft)] text-[var(--gold-accent)]'
                        : 'border-[var(--border-subtle)]'
                    }`}
                  >
                    Multicaixa
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {WALLET_COIN_PACKAGES.map((pkg) => {
                const baseCoins = Math.max(1, Math.floor(pkg.priceEur * coinExchangeRates.coinsPerEur));
                const bonusCoins = Math.floor((baseCoins * pkg.bonusPercent) / 100);
                const scaledCoins = baseCoins + bonusCoins;
                const effectivePkg = { ...pkg, coins: scaledCoins };
                return (
                <div
                  key={pkg.id}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] p-4 flex flex-col justify-between space-y-3"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold">{pkg.label}</span>
                      {pkg.bonusLabel && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--emerald-soft)] text-[var(--emerald-accent)]">
                          {pkg.bonusLabel}
                        </span>
                      )}
                    </div>
                    <div className="font-mono-clock text-2xl font-bold text-[var(--gold-accent)] mt-2">
                      {effectivePkg.coins.toLocaleString('pt-BR')}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)]">Moedas da Arena</div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => runBusy(() => onStartCoinPurchase(effectivePkg, resolvedMethod))}
                    className="w-full py-2.5 rounded-xl bg-[var(--gold-accent)] text-[#111318] text-xs font-bold hover:opacity-90 cursor-pointer"
                  >
                    {formatAmountForUser(pkg.priceEur, 'EUR', player.countryCode)}
                  </button>
                </div>
                );
              })}
            </div>
          </section>

          {/* Payout Method Config for Official Merit League Prizes ONLY */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Landmark className="w-5 h-5 text-[var(--emerald-accent)]" />
              <div>
                <h2 className="font-display text-base font-bold">
                  Dados para Premiações de Ligas
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Exclusivo para prêmios oficiais de ligas de mérito. Moedas da Arena não podem ser sacadas.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <select
                value={payoutMethod}
                onChange={(e) => setPayoutMethod(e.target.value as PayoutMethod)}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3.5 py-2.5"
              >
                <option value="NONE">Selecione o método...</option>
                <option value="PIX">PIX (Brasil)</option>
                <option value="MBWAY">MB WAY (Portugal)</option>
                <option value="MULTICAIXA">Multicaixa Express (Angola)</option>
                <option value="BANK_TRANSFER">IBAN / Transferência Bancária</option>
                <option value="PAYPAL">PayPal</option>
                <option value="DIGITAL_WALLET">Carteira Digital</option>
              </select>

              <input
                type="text"
                value={payoutKey}
                onChange={(e) => setPayoutKey(e.target.value)}
                placeholder="Chave PIX, telefone MB WAY/MCX, IBAN ou email..."
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3.5 py-2.5"
              />
              <input
                type="text"
                value={accountHolderName}
                onChange={(e) => setAccountHolderName(e.target.value)}
                placeholder="Nome completo do titular da conta"
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3.5 py-2.5"
              />
              <input
                type="text"
                value={payoutNote}
                onChange={(e) => setPayoutNote(e.target.value)}
                placeholder="Observação bancária (opcional)"
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3.5 py-2.5"
              />
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runBusy(() =>
                  onSavePayoutConfig({
                    payoutMethod,
                    payoutKey,
                    accountHolderName,
                    payoutNote,
                  })
                )
              }
              className="px-5 py-2.5 rounded-xl bg-[var(--emerald-accent)] text-[#0F1419] text-xs font-bold cursor-pointer"
            >
              Salvar Dados de Premiação
            </button>
          </section>

          {/* Payment History */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-5 space-y-3">
            <h2 className="font-display text-base font-bold">
              Histórico de Pagamentos ({payments.length})
            </h2>
            {payments.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">Nenhum pedido registrado ainda.</p>
            ) : (
              <div className="space-y-2.5">
                {payments.map((tx) => (
                  <div
                    key={tx.id}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs font-bold">
                        {tx.competitionTitle} •{' '}
                        {formatAmountForUser(tx.amount, tx.currency, player.countryCode)}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                        Ref: {tx.referenceCode} • Status: <strong>{tx.status}</strong>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {tx.providerId === 'STRIPE_WEB' && tx.status === 'PENDING_BACKEND_VALIDATION' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => runBusy(() => onVerifyStripeTx(tx))}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--gold-accent)] text-[#111318] text-xs font-bold cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Verificar</span>
                        </button>
                      )}
                      {tx.providerId === 'LOCAL_ASSISTED' &&
                        (tx.status === 'PENDING_PROOF' || tx.status === 'REJECTED') && (
                          <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--emerald-accent)] text-[#0F1419] text-xs font-bold cursor-pointer">
                            <Upload className="w-3.5 h-3.5" />
                            <span>Enviar Comprovativo</span>
                            <input
                              type="file"
                              accept="image/*,application/pdf"
                              onChange={(e) => handleProofFile(tx.id, e)}
                              className="hidden"
                            />
                          </label>
                        )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: CLUBE VIP & DONATIONS */}
      {tab === 'CLUB' && (
        <div className="space-y-6">
          {entitlements?.source === 'global_override' && (
            <div className="rounded-2xl border border-[var(--gold-accent)]/40 bg-[var(--gold-soft)] p-5 flex items-start gap-3">
              <Shield className="w-6 h-6 text-[var(--gold-accent)] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-[var(--gold-accent)]">
                  Acesso Premium Promocional / Temporário Ativo
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Todos os recursos do Clube Sem Anúncios e ligas exclusivas estão temporariamente
                  liberados para todos os jogadores. Não é necessário efetuar pagamento neste momento.
                </p>
              </div>
            </div>
          )}

          {entitlements?.source === 'allowlist' && (
            <div className="rounded-2xl border border-[var(--emerald-accent)]/40 bg-[var(--emerald-soft)] p-5 flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-[var(--emerald-accent)] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-[var(--emerald-accent)]">
                  Acesso Premium Autorizado ({entitlements.grantType === 'manual_override' ? 'Override Manual' : 'Allowlist'})
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Sua conta possui acesso Premium completo sem anúncios liberado pela administração
                  {entitlements.matchedNote ? ` (${entitlements.matchedNote})` : ''}
                  {entitlements.expiresAtMs
                    ? ` • Válido até ${new Date(entitlements.expiresAtMs).toLocaleDateString('pt-PT')}`
                    : ''}.
                </p>
              </div>
            </div>
          )}

          {subscription?.status === 'ACTIVE' && (
            <div className="rounded-2xl border border-[var(--emerald-accent)]/40 bg-[var(--emerald-soft)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-6 h-6 text-[var(--emerald-accent)]" />
                <div>
                  <h3 className="text-sm font-bold">
                    Assinatura Ativa: Clube {subscription.planId}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Experiência sem anúncios ativos • {subscription.monthlyCoins} moedas/mês
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => runBusy(onCancelSubscription)}
                className="px-4 py-2 rounded-xl border border-[var(--danger-accent)]/40 text-xs font-bold text-[var(--danger-accent)] cursor-pointer"
              >
                Cancelar Assinatura
              </button>
            </div>
          )}

          {entitlements?.source !== 'global_override' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                plan: 'BRONZE' as const,
                price: platformConfig.bronzePriceEur,
                extraPerk: 'Selo Bronze VIP',
              },
              {
                plan: 'PRATA' as const,
                price: platformConfig.silverPriceEur,
                extraPerk: 'Acesso a ligas Prata+',
              },
              {
                plan: 'OURO' as const,
                price: platformConfig.goldPriceEur,
                extraPerk: 'Todas as ligas VIP',
              },
            ].map((tier) => {
              const coinCalc = computeClubPlanMonthlyCoins(
                tier.price,
                tier.plan,
                coinExchangeRates.coinsPerEur
              );
              const perks = [
                'Zero anúncios de parceiros',
                `${coinCalc.totalCoins.toLocaleString('pt-PT')} moedas/mês (${coinCalc.baseCoins.toLocaleString('pt-PT')} + ${coinCalc.bonusPercent}% bônus)`,
                tier.extraPerk,
              ];
              return (
              <div
                key={tier.plan}
                className="rounded-2xl border border-[var(--gold-accent)]/35 bg-[var(--surface-charcoal)] p-5 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[var(--gold-accent)]">
                      Clube {tier.plan}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-[var(--emerald-soft)] text-[var(--emerald-accent)] text-[10px] font-bold">
                      +{coinCalc.bonusPercent}% bônus
                    </span>
                  </div>
                  <div className="font-mono-clock text-2xl font-bold">
                    {formatAmountForUser(tier.price, 'EUR', player.countryCode)}{' '}
                    <span className="text-xs font-sans text-[var(--text-secondary)]">/mês</span>
                  </div>
                  <ul className="text-xs text-[var(--text-secondary)] space-y-1.5 pt-2">
                    {perks.map((perk) => (
                      <li key={perk} className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[var(--emerald-accent)] shrink-0" />
                        <span>{perk}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runBusy(() =>
                      onStartSubscriptionPurchase(
                        tier.plan,
                        tier.price,
                        coinCalc.totalCoins,
                        resolvedMethod
                      )
                    )
                  }
                  className="w-full py-2.5 rounded-xl bg-[var(--gold-accent)] text-[#111318] text-xs font-bold hover:opacity-90 cursor-pointer"
                >
                  Assinar {tier.plan}
                </button>
              </div>
              );
            })}
          </div>
          )}

          {/* Donations */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Heart className="w-5 h-5 text-[var(--danger-accent)]" />
              <h2 className="font-display text-base font-bold">
                Apoiar o Desenvolvimento do Xadrez Mundial
              </h2>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Contribua para manter os servidores em tempo real e campeonatos gratuitos ativos.
            </p>
            <div className="flex flex-wrap gap-2.5">
              {[2, 5, 10, 25].map((eur) => (
                <button
                  key={eur}
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runBusy(() => onStartDonation(eur, `Apoio ${eur} EUR`, resolvedMethod))
                  }
                  className="px-4 py-2.5 rounded-xl border border-[var(--gold-accent)]/40 bg-[var(--gold-soft)] text-xs font-bold text-[var(--gold-accent)] hover:opacity-90 cursor-pointer"
                >
                  Doar {formatAmountForUser(eur, 'EUR', player.countryCode)}
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingAcceptDuel)}
        title="Aceitar duelo na Arena?"
        message={
          pendingAcceptDuel
            ? pendingAcceptDuel.stakeCoins > 0
              ? `Deseja aceitar o duelo "${pendingAcceptDuel.targetLabel}" contra ${pendingAcceptDuel.creatorName}? Serão debitadas ${pendingAcceptDuel.stakeCoins} Moedas da Arena da sua carteira ao iniciar a partida.`
              : `Deseja aceitar o duelo amistoso "${pendingAcceptDuel.targetLabel}" contra ${pendingAcceptDuel.creatorName} e iniciar a partida agora?`
            : ''
        }
        confirmLabel="Aceitar e jogar"
        cancelLabel="Cancelar"
        onCancel={() => setPendingAcceptDuel(null)}
        onConfirm={() => {
          if (!pendingAcceptDuel) return;
          const wager = pendingAcceptDuel;
          setPendingAcceptDuel(null);
          runBusy(() => onAcceptDuel(wager));
        }}
      />
    </div>
  );
}
