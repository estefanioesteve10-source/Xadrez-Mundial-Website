import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crown,
  ExternalLink,
  Megaphone,
} from 'lucide-react';
import { UserEntitlements } from '../data/entitlements';
import { ClubSubscription, PartnerAd } from '../data/models';
import { isSafeExternalHttpsUrl } from '../payment/paymentProvider';

export function PartnerAdCarousel({
  ads,
  subscription,
  entitlements,
  onOpenSubscription,
}: {
  ads: PartnerAd[];
  subscription: ClubSubscription | null;
  entitlements?: UserEntitlements;
  onOpenSubscription?: () => void;
}) {
  const activeAds = ads.filter((a) => a.active);
  const [idx, setIdx] = useState(0);

  const isAdFree =
    Boolean(entitlements?.isPremium) ||
    (subscription?.status === 'ACTIVE' &&
      subscription.adFree &&
      (subscription.expiresAtMs === 0 || subscription.expiresAtMs > Date.now()));

  useEffect(() => {
    if (activeAds.length <= 1) return;
    const timer = setInterval(() => {
      setIdx((prev) => (prev + 1) % activeAds.length);
    }, 6500);
    return () => clearInterval(timer);
  }, [activeAds.length]);

  // Active Clube VIP subscribers never see ads
  if (isAdFree) return null;

  // Fallback house ad for free-tier users when no partner ads are configured yet
  if (activeAds.length === 0) {
    return (
      <div className="rounded-2xl border border-[var(--gold-accent)]/30 bg-[var(--surface-charcoal)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[var(--gold-soft)] text-[var(--gold-accent)] flex items-center justify-center shrink-0">
            <Megaphone className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[var(--gold-soft)] text-[var(--gold-accent)]">
                ANÚNCIO • PLANO GRATUITO
              </span>
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Clube Xadrez Mundial
              </span>
            </div>
            <h4 className="text-sm font-bold text-[var(--text-primary)] mt-0.5">
              Jogue sem anúncios e receba Moedas da Arena todo mês
            </h4>
            <p className="text-xs text-[var(--text-secondary)]">
              Assine o Clube Bronze, Prata ou Ouro para remover anúncios e liberar ligas exclusivas.
            </p>
          </div>
        </div>

        {onOpenSubscription && (
          <button
            type="button"
            onClick={onOpenSubscription}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--gold-accent)] text-[#111318] text-xs font-bold hover:opacity-90 transition cursor-pointer shrink-0 self-end sm:self-center"
          >
            <Crown className="w-3.5 h-3.5" />
            <span>Ver Assinaturas</span>
          </button>
        )}
      </div>
    );
  }

  const current = activeAds[idx % activeAds.length];
  const safeHref = isSafeExternalHttpsUrl(current.targetUrl) ? current.targetUrl : undefined;

  return (
    <div className="rounded-2xl border border-[var(--gold-accent)]/25 bg-[var(--surface-charcoal)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-start gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-[var(--gold-soft)] text-[var(--gold-accent)] flex items-center justify-center shrink-0">
          <Megaphone className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[var(--gold-soft)] text-[var(--gold-accent)]">
              {current.badgeText || 'ANÚNCIO'}
            </span>
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              {current.partnerName}
            </span>
          </div>
          <h4 className="text-sm font-bold text-[var(--text-primary)] truncate mt-0.5">
            {current.title}
          </h4>
          {current.subtitle && (
            <p className="text-xs text-[var(--text-secondary)] line-clamp-2">{current.subtitle}</p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0 self-end sm:self-center">
        {activeAds.length > 1 && (
          <div className="flex items-center gap-1 mr-1">
            <button
              type="button"
              onClick={() => setIdx((prev) => (prev - 1 + activeAds.length) % activeAds.length)}
              className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              aria-label="Anúncio anterior"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setIdx((prev) => (prev + 1) % activeAds.length)}
              className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              aria-label="Próximo anúncio"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        {onOpenSubscription && (
          <button
            type="button"
            onClick={onOpenSubscription}
            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--gold-accent)] hover:border-[var(--gold-accent)]/50 transition cursor-pointer"
          >
            <Crown className="w-3 h-3 text-[var(--gold-accent)]" />
            <span>Sem anúncios</span>
          </button>
        )}
        {safeHref && (
          <a
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--gold-accent)] text-[#111318] text-xs font-bold hover:opacity-90 transition"
          >
            <span>{current.ctaText || 'Abrir'}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>
    </div>
  );
}
