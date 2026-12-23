/**
 * Canonical server-side Entitlement Resolution & Subscription Access Control.
 * Never trust client-supplied premium flags.
 */

export const SUBSCRIPTION_MODES = new Set([
  "enforced",
  "free_for_all",
  "allowlist_only"
]);

export const DEFAULT_SUBSCRIPTION_ACCESS_CONFIG = Object.freeze({
  subscriptions_mode: "enforced",
  paywall_enabled: true,
  updatedBy: "",
  updatedByEmail: "",
  updatedAtMs: 0
});

export const BOOTSTRAP_ADMIN_EMAILS = new Set([
  "estefanioesteve10@gmail.com",
  "estefanio.escolar@gmail.com"
]);

/**
 * Normalizes and validates global subscription access config with a safe
 * production fallback ("enforced" + paywall_enabled: true).
 */
export function normalizeSubscriptionAccessConfig(raw) {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_SUBSCRIPTION_ACCESS_CONFIG };
  }
  const mode = SUBSCRIPTION_MODES.has(raw.subscriptions_mode)
    ? raw.subscriptions_mode
    : "enforced";
  const paywallEnabled =
    typeof raw.paywall_enabled === "boolean"
      ? raw.paywall_enabled
      : mode !== "free_for_all";
  return {
    subscriptions_mode: mode,
    paywall_enabled: paywallEnabled,
    updatedBy: typeof raw.updatedBy === "string" ? raw.updatedBy : "",
    updatedByEmail: typeof raw.updatedByEmail === "string" ? raw.updatedByEmail : "",
    updatedAtMs: Number.isFinite(Number(raw.updatedAtMs)) ? Number(raw.updatedAtMs) : 0
  };
}

export function normalizeIdentifier(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return { identifier: "", identifierType: "uid" };
  if (trimmed.includes("@")) {
    return { identifier: trimmed.toLowerCase(), identifierType: "email" };
  }
  return { identifier: trimmed, identifierType: "uid" };
}

export function isAllowlistEntryActive(entry, nowMs = Date.now()) {
  if (!entry || entry.active === false) return false;
  const expiresAtMs = Number(entry.expiresAtMs || 0);
  if (expiresAtMs > 0 && expiresAtMs <= nowMs) return false;
  return true;
}

export function isRealSubscriptionActive(subscription, nowMs = Date.now()) {
  if (!subscription || subscription.status !== "ACTIVE") return false;
  const expiresAtMs = Number(subscription.expiresAtMs || 0);
  if (expiresAtMs > 0 && expiresAtMs <= nowMs) return false;
  return true;
}

/**
 * Single source of truth for resolving a user's premium entitlements.
 *
 * Evaluation order:
 *  a) subscriptions_mode === "free_for_all" OR paywall_enabled === false
 *       -> { isPremium: true, source: "global_override", mode }
 *  b) Active, non-expired allowlist entry or manual override matching user's email or uid
 *       -> { isPremium: true, source: "allowlist", mode }
 *  c) Real active paid subscription (Google Play Billing / Stripe / Firestore)
 *       -> { isPremium: true, source: "subscription", mode }
 *  d) Otherwise
 *       -> { isPremium: false, source: "none", mode }
 */
export function getUserEntitlements(user, context = {}) {
  const nowMs = Number.isFinite(context.nowMs) ? context.nowMs : Date.now();
  const config = normalizeSubscriptionAccessConfig(context.config);
  const mode = config.subscriptions_mode;

  // (a) Global override: free_for_all OR paywall_enabled === false
  if (mode === "free_for_all" || config.paywall_enabled === false) {
    return {
      isPremium: true,
      source: "global_override",
      mode,
      paywallEnabled: config.paywall_enabled,
      expiresAtMs: null
    };
  }

  // (b) Allowlist or manual override match (by lowercase email or exact uid)
  const uid = typeof user?.uid === "string" ? user.uid.trim() : "";
  const email = typeof user?.email === "string" ? user.email.trim().toLowerCase() : "";
  const allowlist = Array.isArray(context.allowlist) ? context.allowlist : [];

  const matched = allowlist.find((entry) => {
    if (!isAllowlistEntryActive(entry, nowMs)) return false;
    const id = String(entry.identifier || "").trim();
    if (!id) return false;
    if (entry.identifierType === "email" || id.includes("@")) {
      return Boolean(email) && id.toLowerCase() === email;
    }
    return Boolean(uid) && id === uid;
  });

  if (matched) {
    const exp = Number(matched.expiresAtMs || 0);
    return {
      isPremium: true,
      source: "allowlist",
      mode,
      paywallEnabled: config.paywall_enabled,
      expiresAtMs: exp > 0 ? exp : null,
      matchedNote: typeof matched.note === "string" ? matched.note : "",
      grantType: matched.grantType === "manual_override" ? "manual_override" : "allowlist"
    };
  }

  // (c) Real active subscription check
  const subscription = context.subscription || null;
  if (isRealSubscriptionActive(subscription, nowMs)) {
    const exp = Number(subscription.expiresAtMs || 0);
    return {
      isPremium: true,
      source: "subscription",
      mode,
      paywallEnabled: config.paywall_enabled,
      expiresAtMs: exp > 0 ? exp : null,
      planId: subscription.planId || "BRONZE"
    };
  }

  // (d) Free tier
  return {
    isPremium: false,
    source: "none",
    mode,
    paywallEnabled: config.paywall_enabled,
    expiresAtMs: null
  };
}

/**
 * Checks whether an authenticated Firebase identity has Admin privileges.
 */
export function isAdminIdentity(identity, extraAdminEmails = []) {
  if (!identity || !identity.email) return false;
  const email = String(identity.email).trim().toLowerCase();
  if (identity.emailVerified === false) return false;
  if (BOOTSTRAP_ADMIN_EMAILS.has(email)) return true;
  return extraAdminEmails.some((e) => String(e).trim().toLowerCase() === email);
}

/**
 * Simple in-memory TTL store for subscription access config, allowlist & audit logs.
 * Used as cache when Firestore is configured and as backing store in tests/local runs.
 */
export function createEntitlementStore({ ttlMs = 30_000 } = {}) {
  let config = { ...DEFAULT_SUBSCRIPTION_ACCESS_CONFIG };
  let allowlist = [];
  let auditLog = [];
  let cachedAtMs = 0;

  return {
    getSnapshot() {
      return {
        config: { ...config },
        allowlist: allowlist.map((e) => ({ ...e })),
        auditLog: auditLog.map((a) => ({ ...a })),
        isFresh(nowMs = Date.now()) {
          return cachedAtMs > 0 && nowMs - cachedAtMs < ttlMs;
        }
      };
    },
    hydrate({ config: nextCfg, allowlist: nextAllowlist, auditLog: nextAudit }, nowMs = Date.now()) {
      if (nextCfg) config = normalizeSubscriptionAccessConfig(nextCfg);
      if (Array.isArray(nextAllowlist)) allowlist = nextAllowlist.map((e) => ({ ...e }));
      if (Array.isArray(nextAudit)) auditLog = nextAudit.map((a) => ({ ...a }));
      cachedAtMs = nowMs;
    },
    updateConfig(patch, actor, nowMs = Date.now()) {
      const prev = { ...config };
      const nextMode = SUBSCRIPTION_MODES.has(patch.subscriptions_mode)
        ? patch.subscriptions_mode
        : prev.subscriptions_mode;
      const nextPaywall =
        typeof patch.paywall_enabled === "boolean"
          ? patch.paywall_enabled
          : nextMode !== "free_for_all";

      config = {
        subscriptions_mode: nextMode,
        paywall_enabled: nextPaywall,
        updatedBy: actor.uid || "",
        updatedByEmail: actor.email || "",
        updatedAtMs: nowMs
      };

      const auditEntry = {
        id: `aud_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
        changedBy: actor.uid || "",
        changedByEmail: actor.email || "",
        action: "CONFIG_UPDATE",
        previousValue: `${prev.subscriptions_mode} (paywall=${prev.paywall_enabled})`,
        newValue: `${config.subscriptions_mode} (paywall=${config.paywall_enabled})`,
        note: typeof patch.note === "string" ? patch.note.trim().slice(0, 200) : "",
        changedAtMs: nowMs
      };
      auditLog = [auditEntry, ...auditLog].slice(0, 100);
      cachedAtMs = nowMs;
      return { config: { ...config }, auditEntry };
    },
    upsertAllowlistEntry(input, actor, nowMs = Date.now()) {
      const { identifier, identifierType } = normalizeIdentifier(input.identifier);
      if (!identifier || identifier.length < 3 || identifier.length > 128) {
        throw new Error("Identificador (e-mail ou UID) inválido.");
      }
      const expiresAtMs = Number(input.expiresAtMs || 0);
      if (!Number.isFinite(expiresAtMs) || expiresAtMs < 0) {
        throw new Error("Data de expiração inválida.");
      }
      const grantType = input.grantType === "manual_override" ? "manual_override" : "allowlist";
      const note = String(input.note || "").trim().slice(0, 160);
      const id =
        input.id ||
        `al_${identifier.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80)}`;

      const existingIdx = allowlist.findIndex(
        (e) => e.id === id || e.identifier.toLowerCase() === identifier.toLowerCase()
      );
      const prevDesc = existingIdx >= 0 ? `${allowlist[existingIdx].identifier} (active=${allowlist[existingIdx].active})` : "none";

      const entry = {
        id,
        identifier,
        identifierType,
        note,
        expiresAtMs: Math.floor(expiresAtMs),
        active: input.active !== false,
        grantType,
        createdBy: actor.uid || "",
        createdByEmail: actor.email || "",
        createdAtMs: existingIdx >= 0 ? allowlist[existingIdx].createdAtMs : nowMs,
        updatedAtMs: nowMs
      };

      if (existingIdx >= 0) {
        allowlist[existingIdx] = entry;
      } else {
        allowlist = [entry, ...allowlist];
      }

      const auditEntry = {
        id: `aud_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
        changedBy: actor.uid || "",
        changedByEmail: actor.email || "",
        action: existingIdx >= 0 ? "ALLOWLIST_UPDATE" : "ALLOWLIST_ADD",
        previousValue: prevDesc,
        newValue: `${entry.identifier} (${entry.grantType}, exp=${entry.expiresAtMs || "never"})`,
        note: entry.note,
        changedAtMs: nowMs
      };
      auditLog = [auditEntry, ...auditLog].slice(0, 100);
      cachedAtMs = nowMs;
      return { entry: { ...entry }, auditEntry };
    },
    removeAllowlistEntry(entryId, actor, nowMs = Date.now()) {
      const idx = allowlist.findIndex((e) => e.id === entryId);
      if (idx < 0) return null;
      const [removed] = allowlist.splice(idx, 1);
      const auditEntry = {
        id: `aud_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
        changedBy: actor.uid || "",
        changedByEmail: actor.email || "",
        action: "ALLOWLIST_REVOKE",
        previousValue: `${removed.identifier} (${removed.grantType})`,
        newValue: "revoked",
        note: removed.note || "",
        changedAtMs: nowMs
      };
      auditLog = [auditEntry, ...auditLog].slice(0, 100);
      cachedAtMs = nowMs;
      return { removed, auditEntry };
    },
    invalidate() {
      cachedAtMs = 0;
    }
  };
}
