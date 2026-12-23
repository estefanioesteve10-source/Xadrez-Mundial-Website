import { ClubSubscription } from './models';

export type SubscriptionAccessMode = 'enforced' | 'free_for_all' | 'allowlist_only';

export type EntitlementSource = 'global_override' | 'allowlist' | 'subscription' | 'none';

export interface SubscriptionAccessConfig {
  subscriptions_mode: SubscriptionAccessMode;
  paywall_enabled: boolean;
  updatedBy: string;
  updatedByEmail: string;
  updatedAtMs: number;
}

export interface PremiumAllowlistEntry {
  id: string;
  identifier: string; // normalized lowercase email or Firebase UID
  identifierType: 'email' | 'uid';
  note: string;
  expiresAtMs: number; // 0 = no expiration
  active: boolean;
  grantType: 'allowlist' | 'manual_override';
  createdBy: string;
  createdByEmail: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface SubscriptionAccessAuditEntry {
  id: string;
  changedBy: string;
  changedByEmail: string;
  action: string;
  previousValue: string;
  newValue: string;
  note: string;
  changedAtMs: number;
}

export interface UserEntitlements {
  isPremium: boolean;
  source: EntitlementSource;
  mode: SubscriptionAccessMode;
  paywallEnabled: boolean;
  expiresAtMs: number | null;
  matchedNote?: string;
  grantType?: 'allowlist' | 'manual_override';
  planId?: 'NONE' | 'BRONZE' | 'PRATA' | 'OURO';
}

export const DEFAULT_SUBSCRIPTION_ACCESS_CONFIG: SubscriptionAccessConfig = {
  subscriptions_mode: 'enforced',
  paywall_enabled: true,
  updatedBy: '',
  updatedByEmail: '',
  updatedAtMs: 0,
};

export function normalizeSubscriptionAccessConfig(
  raw: Partial<SubscriptionAccessConfig> | null | undefined
): SubscriptionAccessConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SUBSCRIPTION_ACCESS_CONFIG };
  }
  const mode: SubscriptionAccessMode =
    raw.subscriptions_mode === 'enforced' ||
    raw.subscriptions_mode === 'free_for_all' ||
    raw.subscriptions_mode === 'allowlist_only'
      ? raw.subscriptions_mode
      : 'enforced';

  const paywallEnabled =
    typeof raw.paywall_enabled === 'boolean' ? raw.paywall_enabled : mode !== 'free_for_all';

  return {
    subscriptions_mode: mode,
    paywall_enabled: paywallEnabled,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : '',
    updatedByEmail: typeof raw.updatedByEmail === 'string' ? raw.updatedByEmail : '',
    updatedAtMs: Number.isFinite(Number(raw.updatedAtMs)) ? Number(raw.updatedAtMs) : 0,
  };
}

export function isAllowlistEntryActive(
  entry: Pick<PremiumAllowlistEntry, 'active' | 'expiresAtMs'> | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!entry || entry.active === false) return false;
  const exp = Number(entry.expiresAtMs || 0);
  if (exp > 0 && exp <= nowMs) return false;
  return true;
}

export function isRealSubscriptionActive(
  subscription: ClubSubscription | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!subscription || subscription.status !== 'ACTIVE') return false;
  const exp = Number(subscription.expiresAtMs || 0);
  if (exp > 0 && exp <= nowMs) return false;
  return true;
}

/**
 * Single canonical entitlement resolver shared with backend semantics:
 *  a) subscriptions_mode === 'free_for_all' OR paywall_enabled === false
 *       -> { isPremium: true, source: 'global_override', mode }
 *  b) Active, non-expired allowlist or manual override match (email or uid)
 *       -> { isPremium: true, source: 'allowlist', mode }
 *  c) Active paid subscription (Google Play Billing / Stripe / Firestore)
 *       -> { isPremium: true, source: 'subscription', mode }
 *  d) Otherwise
 *       -> { isPremium: false, source: 'none', mode }
 */
export function getUserEntitlements(
  user: { uid?: string | null; email?: string | null } | null | undefined,
  context: {
    config?: Partial<SubscriptionAccessConfig> | null;
    allowlist?: PremiumAllowlistEntry[];
    subscription?: ClubSubscription | null;
    nowMs?: number;
  } = {}
): UserEntitlements {
  const nowMs = Number.isFinite(context.nowMs) ? Number(context.nowMs) : Date.now();
  const config = normalizeSubscriptionAccessConfig(context.config);
  const mode = config.subscriptions_mode;

  if (mode === 'free_for_all' || config.paywall_enabled === false) {
    return {
      isPremium: true,
      source: 'global_override',
      mode,
      paywallEnabled: config.paywall_enabled,
      expiresAtMs: null,
    };
  }

  const uid = (user?.uid || '').trim();
  const email = (user?.email || '').trim().toLowerCase();
  const allowlist = Array.isArray(context.allowlist) ? context.allowlist : [];

  const matched = allowlist.find((entry) => {
    if (!isAllowlistEntryActive(entry, nowMs)) return false;
    const id = (entry.identifier || '').trim();
    if (!id) return false;
    if (entry.identifierType === 'email' || id.includes('@')) {
      return Boolean(email) && id.toLowerCase() === email;
    }
    return Boolean(uid) && id === uid;
  });

  if (matched) {
    return {
      isPremium: true,
      source: 'allowlist',
      mode,
      paywallEnabled: config.paywall_enabled,
      expiresAtMs: matched.expiresAtMs > 0 ? matched.expiresAtMs : null,
      matchedNote: matched.note,
      grantType: matched.grantType,
    };
  }

  const subscription = context.subscription ?? null;
  if (isRealSubscriptionActive(subscription, nowMs)) {
    return {
      isPremium: true,
      source: 'subscription',
      mode,
      paywallEnabled: config.paywall_enabled,
      expiresAtMs: subscription && subscription.expiresAtMs > 0 ? subscription.expiresAtMs : null,
      planId: subscription?.planId,
    };
  }

  return {
    isPremium: false,
    source: 'none',
    mode,
    paywallEnabled: config.paywall_enabled,
    expiresAtMs: null,
  };
}
