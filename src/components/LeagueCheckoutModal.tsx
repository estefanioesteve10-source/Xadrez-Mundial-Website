import React, { useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Copy,
  CreditCard,
  ExternalLink,
  Landmark,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import {
  Competition,
  ENTRY_FEE_COIN_RATE,
  PaymentMethodCode,
  PaymentTransaction,
  PlatformConfig,
  PlayerProfile,
  WalletAccount,
} from '../data/models';
import {
  computeEntryCoinsEquivalent,
  formatAmountForUser,
  formatAmountWithSettlementNote,
} from '../payment/localCurrency';
import { isCoinSurvivalLeague } from '../data/coinLeagueEngine';
import { resolveStripeCurrencyForCountry } from '../payment/paymentProvider';
import { processPaymentProofFile } from '../payment/proofHelper';
import { StripeEmbeddedForm } from './StripeEmbeddedForm';

export function LeagueCheckoutModal({
  open,
  competition,
  slotType,
  player,
  wallet,
  platformConfig,
  pendingStripeTx,
  pendingLocalTx,
  onClose,
  onPayWithCoins,
  onPayWithReserveCredit,
  onStartStripeCheckout,
  onStartLocalTransfer,
  onUploadProof,
  onVerifyStripeNow,
  onCancelStripePending,
  onOpenWallet,
}: {
  open: boolean;
  competition: Competition | null;
  slotType: 'ATIVO' | 'RESERVA';
  player: PlayerProfile;
  wallet: WalletAccount | null;
  platformConfig: PlatformConfig;
  pendingStripeTx: {
    txId: string;
    referenceCode: string;
    checkoutUrl?: string;
    clientSecret?: string;
  } | null;
  pendingLocalTx: PaymentTransaction | null;
  onClose: () => void;
  onPayWithCoins: (comp: Competition, coinsRequired: number, slotType: 'ATIVO' | 'RESERVA') => Promise<void>;
  onPayWithReserveCredit: (comp: Competition, amount: number, slotType: 'ATIVO' | 'RESERVA') => Promise<void>;
  onStartStripeCheckout: (
    comp: Competition,
    method: PaymentMethodCode,
    currency: 'EUR' | 'BRL' | 'USD',
    slotType: 'ATIVO' | 'RESERVA'
  ) => Promise<void>;
  onStartLocalTransfer: (
    comp: Competition,
    method: PaymentMethodCode,
    slotType: 'ATIVO' | 'RESERVA'
  ) => Promise<void>;
  onUploadProof: (
    txId: string,
    proof: { fileName: string; mimeType: string; sizeBytes: number; base64Data: string }
  ) => Promise<void>;
  onVerifyStripeNow: (txId: string) => Promise<void>;
  onCancelStripePending: (txId: string) => Promise<void>;
  onOpenWallet?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedText, setCopiedText] = useState('');

  if (!open || !competition) return null;

  const isCoinLeague = isCoinSurvivalLeague(competition);
  const displayFee = formatAmountWithSettlementNote(
    competition.entryFeeAmount,
    competition.entryFeeCurrency,
    player.countryCode
  );

  const coinsRequired = isCoinLeague
    ? Math.max(1, competition.startingBalance)
    : computeEntryCoinsEquivalent(
        competition.entryFeeAmount,
        competition.entryFeeCurrency,
        ENTRY_FEE_COIN_RATE
      );
  const myCoins = wallet?.arenaCoins ?? 0;
  const canUseCoins = myCoins >= coinsRequired && coinsRequired > 0;
  const missingCoins = Math.max(0, coinsRequired - myCoins);
  const canUseCredit =
    !isCoinLeague &&
    (wallet?.reserveCreditAmount ?? 0) >= competition.entryFeeAmount &&
    competition.entryFeeAmount > 0;

  const stripeCurrency =
    competition.entryFeeCurrency === 'BRL' ||
    competition.entryFeeCurrency === 'USD' ||
    competition.entryFeeCurrency === 'EUR'
      ? competition.entryFeeCurrency
      : resolveStripeCurrencyForCountry(player.countryCode);

  const stripeMethod: PaymentMethodCode =
    player.countryCode === 'PT'
      ? 'STRIPE_CHECKOUT_MBWAY'
      : player.countryCode === 'BR'
      ? 'STRIPE_CHECKOUT_PIX'
      : 'STRIPE_CHECKOUT_CARD';

  async function runAction(fn: () => Promise<void>) {
    setBusy(true);
    setErrorMsg('');
    try {
      await fn();
    } catch (e) {
      setErrorMsg((e as Error)?.message || 'Não foi possível processar o pagamento.');
    } finally {
      setBusy(false);
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !pendingLocalTx) return;
    await runAction(async () => {
      const processed = await processPaymentProofFile(file);
      await onUploadProof(pendingLocalTx.id, processed);
    });
  }

  function copyValue(label: string, text: string) {
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedText(label);
    setTimeout(() => setCopiedText(''), 2000);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div
        className={`w-full ${
          pendingStripeTx?.clientSecret ? 'max-w-2xl' : 'max-w-lg'
        } max-h-[92vh] overflow-y-auto rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-6 shadow-2xl space-y-5`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--gold-accent)]">
              Inscrição • Vaga {slotType === 'RESERVA' ? 'Lista de Reserva' : 'Ativa'}
            </span>
            <h2 className="font-display text-lg font-bold mt-0.5">{competition.title}</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {isCoinLeague ? (
                <>
                  Entrada em Moedas:{' '}
                  <strong className="text-[var(--gold-accent)]">
                    {coinsRequired.toLocaleString('pt-PT')} Moedas da Arena
                  </strong>
                </>
              ) : (
                <>
                  Valor oficial:{' '}
                  <strong className="text-[var(--emerald-accent)]">{displayFee.localText}</strong>
                  {displayFee.isConverted && (
                    <span className="ml-1.5 text-[11px] text-[var(--text-secondary)]">
                      (≈ {displayFee.originalText})
                    </span>
                  )}
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-[var(--danger-accent)]/50 bg-[var(--danger-accent)]/15 px-3.5 py-2.5 text-xs text-[var(--danger-accent)]">
            {errorMsg}
          </div>
        )}

        {pendingStripeTx ? (
          <div className="rounded-2xl border border-[var(--gold-accent)]/40 bg-[var(--gold-soft)]/50 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="text-xs font-bold text-[var(--gold-accent)]">
                Pagamento Seguro Stripe • Ref: {pendingStripeTx.referenceCode}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => runAction(() => onCancelStripePending(pendingStripeTx.txId))}
                className="px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] text-[11px] text-[var(--text-secondary)] cursor-pointer"
              >
                Cancelar Pedido
              </button>
            </div>

            {pendingStripeTx.clientSecret ? (
              <>
                <StripeEmbeddedForm
                  clientSecret={pendingStripeTx.clientSecret}
                  onComplete={() => runAction(() => onVerifyStripeNow(pendingStripeTx.txId))}
                />
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    Após concluir o pagamento acima, a vaga é liberada automaticamente.
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => runAction(() => onVerifyStripeNow(pendingStripeTx.txId))}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--emerald-accent)] text-[#0F1419] text-xs font-bold cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Verificar Pagamento</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-xs text-[var(--text-secondary)]">
                  Clique abaixo para concluir o pagamento na página segura da Stripe e depois
                  confirme a verificação.
                </p>
                <div className="flex flex-wrap gap-2">
                  {pendingStripeTx.checkoutUrl && (
                    <>
                      <a
                        href={pendingStripeTx.checkoutUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--gold-accent)] text-[#111318] text-xs font-bold"
                      >
                        <span>Abrir Checkout Stripe</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          copyValue('Link Stripe', pendingStripeTx.checkoutUrl || '')
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] text-xs font-semibold cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>{copiedText === 'Link Stripe' ? 'Copiado!' : 'Copiar Link'}</span>
                      </button>
                    </>
                  )}
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => runAction(() => onVerifyStripeNow(pendingStripeTx.txId))}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--emerald-accent)] text-[#0F1419] text-xs font-bold cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Já Paguei • Verificar Agora</span>
                  </button>
                </div>
              </>
            )}
          </div>
        ) : pendingLocalTx ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[var(--gold-accent)]">
                Transferência Local • Ref: {pendingLocalTx.referenceCode}
              </span>
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                {pendingLocalTx.status === 'AWAITING_ADMIN_APPROVAL'
                  ? 'Em Análise (Admin)'
                  : 'Aguardando Comprovativo'}
              </span>
            </div>

            <div className="rounded-xl bg-[var(--surface-charcoal)] p-3 text-xs space-y-1.5">
              <div>
                <span className="text-[var(--text-secondary)]">Titular: </span>
                <strong>{platformConfig.localAccountHolder}</strong>
              </div>
              {pendingLocalTx.paymentMethod === 'MULTICAIXA_EXPRESS' ? (
                <div className="flex items-center justify-between gap-2">
                  <span>
                    Multicaixa Express: <strong>{platformConfig.localMulticaixaNumber}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => copyValue('MCX', platformConfig.localMulticaixaNumber)}
                    className="text-[var(--gold-accent)] font-semibold cursor-pointer"
                  >
                    {copiedText === 'MCX' ? 'Copiado' : 'Copiar'}
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    IBAN: <strong>{platformConfig.localBankIban}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => copyValue('IBAN', platformConfig.localBankIban)}
                    className="text-[var(--gold-accent)] font-semibold shrink-0 cursor-pointer"
                  >
                    {copiedText === 'IBAN' ? 'Copiado' : 'Copiar'}
                  </button>
                </div>
              )}
            </div>

            {pendingLocalTx.status === 'PENDING_PROOF' ? (
              <label className="flex items-center justify-center gap-2 w-full py-3 rounded-xl border border-dashed border-[var(--gold-accent)] bg-[var(--gold-soft)] text-xs font-bold text-[var(--gold-accent)] cursor-pointer hover:opacity-90">
                <Upload className="w-4 h-4" />
                <span>{busy ? 'Enviando comprovativo...' : 'Anexar Comprovativo (Foto ou PDF)'}</span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  disabled={busy}
                  onChange={handleFileSelect}
                  className="hidden"
                />
              </label>
            ) : (
              <div className="flex items-center gap-2 text-xs text-[var(--emerald-accent)] font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                <span>Comprovativo enviado ({pendingLocalTx.proofFileName}). Aguardando aprovação.</span>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {coinsRequired > 0 && (
              <div
                className={`w-full rounded-2xl border p-4 space-y-2.5 transition ${
                  canUseCoins
                    ? 'border-[var(--gold-accent)]/60 bg-[var(--gold-soft)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-variant)]/60'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Coins className="w-5 h-5 text-[var(--gold-accent)] shrink-0" />
                    <div>
                      <div className="text-sm font-bold">
                        Pagar com Moedas da Arena ({coinsRequired.toLocaleString('pt-PT')} moedas)
                      </div>
                      <div className="text-xs text-[var(--text-secondary)]">
                        {canUseCoins
                          ? `Liberação instantânea • Seu saldo: ${myCoins.toLocaleString('pt-PT')} moedas`
                          : `Saldo atual: ${myCoins.toLocaleString('pt-PT')} moedas • faltam ${missingCoins.toLocaleString('pt-PT')} moedas`}
                      </div>
                    </div>
                  </div>
                  {canUseCoins ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runAction(() => onPayWithCoins(competition, coinsRequired, slotType))
                      }
                      className="px-3.5 py-2 rounded-xl bg-[var(--gold-accent)] text-[#111318] text-xs font-bold hover:opacity-90 shrink-0 cursor-pointer"
                    >
                      Usar Moedas
                    </button>
                  ) : onOpenWallet ? (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenWallet();
                      }}
                      className="px-3 py-1.5 rounded-xl border border-[var(--gold-accent)]/50 text-[var(--gold-accent)] text-xs font-bold hover:bg-[var(--gold-soft)] shrink-0 cursor-pointer"
                    >
                      Adquirir Moedas
                    </button>
                  ) : (
                    <span className="text-xs font-bold text-[var(--text-secondary)] shrink-0">
                      Sem saldo
                    </span>
                  )}
                </div>
              </div>
            )}

            {canUseCredit && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(() =>
                    onPayWithReserveCredit(competition, competition.entryFeeAmount, slotType)
                  )
                }
                className="w-full rounded-2xl border border-[var(--emerald-accent)]/50 bg-[var(--emerald-soft)] p-4 flex items-center justify-between text-left hover:opacity-95 cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[var(--emerald-accent)]" />
                  <div>
                    <div className="text-sm font-bold">Crédito de Reserva</div>
                    <div className="text-xs text-[var(--text-secondary)]">
                      Saldo disponível:{' '}
                      {formatAmountForUser(
                        wallet?.reserveCreditAmount ?? 0,
                        wallet?.reserveCreditCurrency ?? 'EUR',
                        player.countryCode
                      )}
                    </div>
                  </div>
                </div>
                <span className="text-xs font-bold text-[var(--emerald-accent)]">Aplicar</span>
              </button>
            )}

            {!isCoinLeague && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(() =>
                    onStartStripeCheckout(competition, stripeMethod, stripeCurrency, slotType)
                  )
                }
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] hover:border-[var(--gold-accent)] p-4 flex items-center justify-between text-left cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <CreditCard className="w-5 h-5 text-[var(--gold-accent)]" />
                  <div>
                    <div className="text-sm font-bold">
                      {player.countryCode === 'PT'
                        ? 'MB WAY / Multibanco / Cartão (Stripe)'
                        : player.countryCode === 'BR'
                        ? 'Pix / Cartão Internacional (Stripe)'
                        : 'Cartão / Apple Pay / Google Pay (Stripe)'}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)]">
                      Confirmação automática • {stripeCurrency}
                    </div>
                  </div>
                </div>
                <span className="text-xs font-bold text-[var(--gold-accent)]">Pagar</span>
              </button>
            )}

            {!isCoinLeague && platformConfig.multicaixaExpressEnabled && player.countryCode === 'AO' && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(() =>
                    onStartLocalTransfer(competition, 'MULTICAIXA_EXPRESS', slotType)
                  )
                }
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] hover:border-[var(--gold-accent)] p-4 flex items-center justify-between text-left cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <Landmark className="w-5 h-5 text-[var(--emerald-accent)]" />
                  <div>
                    <div className="text-sm font-bold">Multicaixa Express (Angola)</div>
                    <div className="text-xs text-[var(--text-secondary)]">
                      Envio de comprovativo no app
                    </div>
                  </div>
                </div>
                <span className="text-xs font-bold text-[var(--emerald-accent)]">Gerar Ref</span>
              </button>
            )}

            {!isCoinLeague && platformConfig.ibanEnabled && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(() =>
                    onStartLocalTransfer(competition, 'BANK_TRANSFER_IBAN', slotType)
                  )
                }
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] hover:border-[var(--gold-accent)] p-4 flex items-center justify-between text-left cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <Landmark className="w-5 h-5 text-[var(--text-secondary)]" />
                  <div>
                    <div className="text-sm font-bold">Transferência Bancária / IBAN</div>
                    <div className="text-xs text-[var(--text-secondary)]">
                      Comprovativo analisado pelo Admin
                    </div>
                  </div>
                </div>
                <span className="text-xs font-bold text-[var(--gold-accent)]">Gerar IBAN</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
