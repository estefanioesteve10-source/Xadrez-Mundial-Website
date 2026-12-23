import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Crown,
  FlaskConical,
  History,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {
  PremiumAllowlistEntry,
  SubscriptionAccessAuditEntry,
  SubscriptionAccessConfig,
  SubscriptionAccessMode,
  getUserEntitlements,
  isAllowlistEntryActive,
} from '../data/entitlements';
import { PlayerProfile } from '../data/models';

export function AdminSubscriptionsAccessPanel({
  config,
  allowlist,
  auditLog,
  allPlayers,
  busy,
  onSaveConfig,
  onAddAllowlist,
  onRemoveAllowlist,
}: {
  config: SubscriptionAccessConfig;
  allowlist: PremiumAllowlistEntry[];
  auditLog: SubscriptionAccessAuditEntry[];
  allPlayers: PlayerProfile[];
  busy: boolean;
  onSaveConfig: (params: {
    subscriptions_mode: SubscriptionAccessMode;
    paywall_enabled: boolean;
    note?: string;
  }) => Promise<void>;
  onAddAllowlist: (params: {
    identifier: string;
    note: string;
    expiresAtMs: number;
    grantType: 'allowlist' | 'manual_override';
  }) => Promise<void>;
  onRemoveAllowlist: (entry: PremiumAllowlistEntry) => Promise<void>;
}) {
  const [modeDraft, setModeDraft] = useState<SubscriptionAccessMode>(config.subscriptions_mode);
  const [paywallDraft, setPaywallDraft] = useState<boolean>(config.paywall_enabled);
  const [changeNote, setChangeNote] = useState('');

  // Allowlist form
  const [identifier, setIdentifier] = useState('');
  const [entryNote, setEntryNote] = useState('Revisão Google Play');
  const [grantType, setGrantType] = useState<'allowlist' | 'manual_override'>('allowlist');
  const [expiryDateInput, setExpiryDateInput] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Quick simulator
  const [simInput, setSimInput] = useState('');

  useEffect(() => {
    setModeDraft(config.subscriptions_mode);
    setPaywallDraft(config.paywall_enabled);
  }, [config]);

  const isNonEnforced =
    config.subscriptions_mode !== 'enforced' || config.paywall_enabled === false;

  const simulatedResult = useMemo(() => {
    const clean = simInput.trim();
    if (!clean) return null;
    const isEmail = clean.includes('@');
    return getUserEntitlements(
      {
        uid: isEmail ? '' : clean,
        email: isEmail ? clean : '',
      },
      {
        config: {
          subscriptions_mode: modeDraft,
          paywall_enabled: paywallDraft,
        },
        allowlist,
        subscription: null,
      }
    );
  }, [simInput, modeDraft, paywallDraft, allowlist]);

  function applyExpiryPresetDays(days: number) {
    if (days <= 0) {
      setExpiryDateInput('');
      return;
    }
    const target = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    setExpiryDateInput(
      `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}T${pad(target.getHours())}:${pad(target.getMinutes())}`
    );
  }

  async function handleSubmitAllowlist(e: React.FormEvent) {
    e.preventDefault();
    if (!identifier.trim()) return;
    const expMs = expiryDateInput ? new Date(expiryDateInput).getTime() : 0;
    await onAddAllowlist({
      identifier: identifier.trim(),
      note: entryNote.trim(),
      expiresAtMs: Number.isFinite(expMs) && expMs > 0 ? expMs : 0,
      grantType,
    });
    setIdentifier('');
    setExpiryDateInput('');
  }

  function handleCopy(id: string, text: string) {
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  }

  return (
    <div className="space-y-6">
      {/* Prominent Warning when NOT in enforced production mode */}
      {isNonEnforced && (
        <div className="rounded-2xl border border-amber-500/50 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-bold text-amber-300">
                Atenção: Paywall NÃO está em modo de produção (&quot;enforced&quot;)
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Modo ativo:{' '}
                <strong className="text-[var(--text-primary)]">{config.subscriptions_mode}</strong>{' '}
                • Paywall:{' '}
                <strong className="text-[var(--text-primary)]">
                  {config.paywall_enabled ? 'Ativo' : 'Desativado'}
                </strong>
                . Lembre-se de reverter para <strong>enforced</strong> após a revisão do Google
                Play ou período promocional.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              onSaveConfig({
                subscriptions_mode: 'enforced',
                paywall_enabled: true,
                note: 'Reversão rápida para produção (enforced)',
              })
            }
            className="px-4 py-2 rounded-xl bg-amber-400 text-[#111318] text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer shrink-0"
          >
            Reverter para Produção (enforced)
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Global Access Mode & Paywall Shortcut */}
        <section className="lg:col-span-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Crown className="w-5 h-5 text-[var(--gold-accent)]" />
              <h2 className="font-display text-base font-bold text-[var(--gold-accent)]">
                Controlo Global de Assinaturas
              </h2>
            </div>
            <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg bg-[var(--surface-variant)] text-[var(--text-secondary)]">
              Atual: {config.subscriptions_mode}
            </span>
          </div>

          <div className="space-y-2">
            {(
              [
                {
                  id: 'enforced' as const,
                  title: 'Enforced (Padrão Produção)',
                  desc: 'Paywall ativo. Apenas assinantes reais ou contas na allowlist têm acesso Premium.',
                },
                {
                  id: 'free_for_all' as const,
                  title: 'Free For All (Livre para Todos)',
                  desc: 'Desbloqueia acesso Premium para todos os utilizadores (sem anúncios, modo promocional/revisão).',
                },
                {
                  id: 'allowlist_only' as const,
                  title: 'Allowlist Only (Revisão / Testers)',
                  desc: 'Apenas contas na allowlist (ou assinantes reais) recebem acesso Premium sem pagar.',
                },
              ] as const
            ).map((opt) => {
              const selected = modeDraft === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setModeDraft(opt.id);
                    setPaywallDraft(opt.id !== 'free_for_all');
                  }}
                  className={`w-full text-left rounded-xl border p-3 transition cursor-pointer ${
                    selected
                      ? 'border-[var(--gold-accent)] bg-[var(--gold-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-variant)]/50 hover:border-[var(--gold-accent)]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--text-primary)]">{opt.title}</span>
                    {selected && <Check className="w-4 h-4 text-[var(--gold-accent)]" />}
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">{opt.desc}</p>
                </button>
              );
            })}
          </div>

          {/* Quick paywall_enabled toggle */}
          <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)]/50 px-3.5 py-3 cursor-pointer">
            <div>
              <div className="text-xs font-bold text-[var(--text-primary)]">
                Paywall Ativo (<code>paywall_enabled</code>)
              </div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                Atalho rápido: desativar libera Premium globalmente sem alterar a allowlist.
              </div>
            </div>
            <input
              type="checkbox"
              checked={paywallDraft}
              onChange={(e) => setPaywallDraft(e.target.checked)}
              className="w-4 h-4 accent-[var(--gold-accent)]"
            />
          </label>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Nota para auditoria (opcional)
            </label>
            <input
              type="text"
              maxLength={200}
              value={changeNote}
              onChange={(e) => setChangeNote(e.target.value)}
              placeholder="Ex.: Liberado para revisão Google Play v1.2"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3 py-2 text-xs"
            />
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              await onSaveConfig({
                subscriptions_mode: modeDraft,
                paywall_enabled: paywallDraft,
                note: changeNote,
              });
              setChangeNote('');
            }}
            className="w-full py-2.5 rounded-xl bg-[var(--gold-accent)] text-[#111318] text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            Salvar Configuração de Assinaturas
          </button>
        </section>

        {/* Quick Simulator & Audit Log */}
        <div className="lg:col-span-6 space-y-6">
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-5 space-y-3">
            <div className="flex items-center gap-2 text-[var(--gold-accent)] font-bold text-sm">
              <FlaskConical className="w-4 h-4" />
              <h3>Simulador Rápido de Entitlements</h3>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Digite um e-mail ou UID para simular exatamente o que{' '}
              <code>getUserEntitlements(user)</code> devolverá com o modo e allowlist atuais.
            </p>
            <input
              type="text"
              value={simInput}
              onChange={(e) => setSimInput(e.target.value)}
              placeholder="ex.: reviewer@play.google.com ou UID do jogador"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)] px-3 py-2 text-xs"
            />
            {simulatedResult && (
              <div
                className={`rounded-xl border p-3 text-xs space-y-1 ${
                  simulatedResult.isPremium
                    ? 'border-[var(--emerald-accent)]/40 bg-[var(--emerald-soft)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-variant)]'
                }`}
              >
                <div className="font-bold flex items-center justify-between">
                  <span>
                    isPremium:{' '}
                    <span
                      className={
                        simulatedResult.isPremium
                          ? 'text-[var(--emerald-accent)]'
                          : 'text-[var(--danger-accent)]'
                      }
                    >
                      {simulatedResult.isPremium ? 'TRUE (Premium)' : 'FALSE (Gratuito)'}
                    </span>
                  </span>
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-black/20">
                    source: {simulatedResult.source}
                  </span>
                </div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  mode: <strong>{simulatedResult.mode}</strong> • paywallEnabled:{' '}
                  <strong>{String(simulatedResult.paywallEnabled)}</strong>
                  {simulatedResult.matchedNote ? ` • nota: ${simulatedResult.matchedNote}` : ''}
                </div>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-5 space-y-3">
            <div className="flex items-center gap-2 text-[var(--text-primary)] font-bold text-sm">
              <History className="w-4 h-4 text-[var(--gold-accent)]" />
              <h3>Registo de Auditoria ({auditLog.length})</h3>
            </div>
            {auditLog.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">
                Nenhuma alteração registada ainda.
              </p>
            ) : (
              <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                {auditLog.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)]/50 p-2.5 text-[11px] space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[var(--gold-accent)]">{a.action}</span>
                      <span className="text-[10px] text-[var(--text-secondary)]">
                        {a.changedAtMs > 0
                          ? new Date(a.changedAtMs).toLocaleString('pt-PT')
                          : 'agora'}
                      </span>
                    </div>
                    <div className="text-[var(--text-primary)]">
                      {a.previousValue} → <strong>{a.newValue}</strong>
                    </div>
                    <div className="text-[10px] text-[var(--text-secondary)]">
                      Por: {a.changedByEmail || a.changedBy}
                      {a.note ? ` • "${a.note}"` : ''}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Premium Allowlist & Manual User Overrides */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[var(--emerald-accent)]" />
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              Allowlist Premium &amp; Overrides Manuais ({allowlist.length})
            </h2>
          </div>
          <span className="text-[11px] text-[var(--text-secondary)]">
            Adicione e-mails (ex.: Revisão Google Play) ou UIDs de jogadores para liberar acesso
            Premium sem pagamento.
          </span>
        </div>

        <form
          onSubmit={handleSubmitAllowlist}
          className="grid grid-cols-1 md:grid-cols-12 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-variant)]/40 p-4"
        >
          <div className="md:col-span-4 space-y-1">
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              E-mail Google ou UID do Utilizador
            </label>
            <input
              type="text"
              required
              maxLength={128}
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="reviewer@play.google.com ou UID"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] px-3 py-2 text-xs"
            />
            {allPlayers.length > 0 && (
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) {
                    setIdentifier(e.target.value);
                    setGrantType('manual_override');
                  }
                }}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] px-2 py-1 text-[11px] text-[var(--text-secondary)]"
              >
                <option value="">Ou escolher jogador cadastrado (UID)...</option>
                {allPlayers.slice(0, 80).map((p) => (
                  <option key={p.userId} value={p.userId}>
                    {p.displayName} ({p.countryCode}) — {p.userId.slice(0, 10)}...
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="md:col-span-3 space-y-1">
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Nota / Motivo
            </label>
            <input
              type="text"
              maxLength={160}
              value={entryNote}
              onChange={(e) => setEntryNote(e.target.value)}
              placeholder="Ex.: Revisão Google Play"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] px-3 py-2 text-xs"
            />
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setGrantType('allowlist')}
                className={`flex-1 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                  grantType === 'allowlist'
                    ? 'border-[var(--gold-accent)] bg-[var(--gold-soft)] text-[var(--gold-accent)]'
                    : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                Allowlist
              </button>
              <button
                type="button"
                onClick={() => setGrantType('manual_override')}
                className={`flex-1 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                  grantType === 'manual_override'
                    ? 'border-[var(--emerald-accent)] bg-[var(--emerald-soft)] text-[var(--emerald-accent)]'
                    : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                Override Manual
              </button>
            </div>
          </div>

          <div className="md:col-span-3 space-y-1">
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Expiração (opcional)
            </label>
            <input
              type="datetime-local"
              value={expiryDateInput}
              onChange={(e) => setExpiryDateInput(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-charcoal)] px-3 py-2 text-xs"
            />
            <div className="flex gap-1 text-[10px]">
              <button
                type="button"
                onClick={() => applyExpiryPresetDays(0)}
                className="px-2 py-0.5 rounded bg-[var(--surface-charcoal)] border border-[var(--border-subtle)] cursor-pointer"
              >
                Sem prazo
              </button>
              <button
                type="button"
                onClick={() => applyExpiryPresetDays(7)}
                className="px-2 py-0.5 rounded bg-[var(--surface-charcoal)] border border-[var(--border-subtle)] cursor-pointer"
              >
                +7d
              </button>
              <button
                type="button"
                onClick={() => applyExpiryPresetDays(30)}
                className="px-2 py-0.5 rounded bg-[var(--surface-charcoal)] border border-[var(--border-subtle)] cursor-pointer"
              >
                +30d
              </button>
            </div>
          </div>

          <div className="md:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={busy || !identifier.trim()}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[var(--gold-accent)] text-[#111318] text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Conceder</span>
            </button>
          </div>
        </form>

        {/* Allowlist Table */}
        {allowlist.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)] py-2">
            Nenhuma conta na allowlist ou override manual no momento.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)]">
                  <th className="py-2 pr-3">Conta (E-mail / UID)</th>
                  <th className="py-2 pr-3">Tipo</th>
                  <th className="py-2 pr-3">Nota</th>
                  <th className="py-2 pr-3">Validade</th>
                  <th className="py-2 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]/50">
                {allowlist.map((entry) => {
                  const activeNow = isAllowlistEntryActive(entry);
                  return (
                    <tr key={entry.id} className="hover:bg-[var(--surface-variant)]/30">
                      <td className="py-2.5 pr-3 font-medium text-[var(--text-primary)]">
                        <div className="flex items-center gap-2">
                          <UserCheck className="w-3.5 h-3.5 text-[var(--gold-accent)] shrink-0" />
                          <span className="break-all">{entry.identifier}</span>
                          <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-[var(--surface-variant)] text-[var(--text-secondary)]">
                            {entry.identifierType}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                            entry.grantType === 'manual_override'
                              ? 'bg-[var(--emerald-soft)] text-[var(--emerald-accent)]'
                              : 'bg-[var(--gold-soft)] text-[var(--gold-accent)]'
                          }`}
                        >
                          {entry.grantType === 'manual_override' ? 'Override Manual' : 'Allowlist'}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-[var(--text-secondary)]">
                        {entry.note || '—'}
                      </td>
                      <td className="py-2.5 pr-3">
                        {entry.expiresAtMs > 0 ? (
                          <span
                            className={
                              activeNow
                                ? 'text-[var(--emerald-accent)] font-semibold'
                                : 'text-[var(--danger-accent)] font-semibold'
                            }
                          >
                            {activeNow ? 'Até ' : 'Expirado em '}
                            {new Date(entry.expiresAtMs).toLocaleDateString('pt-PT')}
                          </span>
                        ) : (
                          <span className="text-[var(--text-secondary)]">Sem validade</span>
                        )}
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCopy(entry.id, entry.identifier)}
                            className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                            title="Copiar identificador"
                          >
                            {copiedId === entry.id ? (
                              <Check className="w-3.5 h-3.5 text-[var(--emerald-accent)]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onRemoveAllowlist(entry)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--danger-accent)]/40 text-[var(--danger-accent)] hover:bg-[var(--danger-accent)]/10 text-[11px] font-bold cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Revogar</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
