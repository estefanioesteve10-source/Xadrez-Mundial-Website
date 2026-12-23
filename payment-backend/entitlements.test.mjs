import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createEntitlementStore,
  getUserEntitlements
} from "./entitlements.mjs";
import { createPaymentServer } from "./server.mjs";

async function withServer(options, fn) {
  const server = createPaymentServer(options);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

describe("getUserEntitlements() — 3 modes & expiration", () => {
  const now = 1_750_000_000_000;

  it("defaults safely to enforced mode when config is missing or invalid", () => {
    const res = getUserEntitlements(
      { uid: "u1", email: "user@example.com" },
      { config: null, allowlist: [], subscription: null, nowMs: now }
    );
    assert.equal(res.isPremium, false);
    assert.equal(res.source, "none");
    assert.equal(res.mode, "enforced");
  });

  it("mode=free_for_all grants global_override to any user", () => {
    const res = getUserEntitlements(
      { uid: "u_free", email: "free@example.com" },
      {
        config: { subscriptions_mode: "free_for_all", paywall_enabled: true },
        allowlist: [],
        subscription: null,
        nowMs: now
      }
    );
    assert.equal(res.isPremium, true);
    assert.equal(res.source, "global_override");
    assert.equal(res.mode, "free_for_all");
  });

  it("paywall_enabled=false grants global_override even if mode is enforced", () => {
    const res = getUserEntitlements(
      { uid: "u_free", email: "free@example.com" },
      {
        config: { subscriptions_mode: "enforced", paywall_enabled: false },
        allowlist: [],
        subscription: null,
        nowMs: now
      }
    );
    assert.equal(res.isPremium, true);
    assert.equal(res.source, "global_override");
    assert.equal(res.mode, "enforced");
  });

  it("mode=allowlist_only grants allowlist by email (case-insensitive) and uid", () => {
    const allowlist = [
      {
        id: "al_1",
        identifier: "reviewer@play.google.com",
        identifierType: "email",
        note: "Revisão Google Play",
        expiresAtMs: now + 86_400_000,
        active: true,
        grantType: "allowlist"
      },
      {
        id: "al_2",
        identifier: "uid_tester_99",
        identifierType: "uid",
        note: "Tester interno",
        expiresAtMs: 0,
        active: true,
        grantType: "manual_override"
      }
    ];

    const byEmail = getUserEntitlements(
      { uid: "u_rev", email: "REVIEWER@Play.Google.com" },
      {
        config: { subscriptions_mode: "allowlist_only", paywall_enabled: true },
        allowlist,
        subscription: null,
        nowMs: now
      }
    );
    assert.equal(byEmail.isPremium, true);
    assert.equal(byEmail.source, "allowlist");
    assert.equal(byEmail.mode, "allowlist_only");

    const byUid = getUserEntitlements(
      { uid: "uid_tester_99", email: "other@example.com" },
      {
        config: { subscriptions_mode: "allowlist_only", paywall_enabled: true },
        allowlist,
        subscription: null,
        nowMs: now
      }
    );
    assert.equal(byUid.isPremium, true);
    assert.equal(byUid.source, "allowlist");
    assert.equal(byUid.grantType, "manual_override");

    const nonListed = getUserEntitlements(
      { uid: "u_other", email: "random@example.com" },
      {
        config: { subscriptions_mode: "allowlist_only", paywall_enabled: true },
        allowlist,
        subscription: null,
        nowMs: now
      }
    );
    assert.equal(nonListed.isPremium, false);
    assert.equal(nonListed.source, "none");
  });

  it("revokes access when allowlist entry is expired or inactive", () => {
    const allowlist = [
      {
        id: "al_exp",
        identifier: "expired@example.com",
        identifierType: "email",
        note: "Expirado",
        expiresAtMs: now - 1000,
        active: true,
        grantType: "allowlist"
      },
      {
        id: "al_off",
        identifier: "inactive@example.com",
        identifierType: "email",
        note: "Pausado",
        expiresAtMs: now + 86_400_000,
        active: false,
        grantType: "allowlist"
      }
    ];

    const expRes = getUserEntitlements(
      { uid: "u1", email: "expired@example.com" },
      { config: { subscriptions_mode: "enforced", paywall_enabled: true }, allowlist, nowMs: now }
    );
    assert.equal(expRes.isPremium, false);
    assert.equal(expRes.source, "none");

    const offRes = getUserEntitlements(
      { uid: "u2", email: "inactive@example.com" },
      { config: { subscriptions_mode: "enforced", paywall_enabled: true }, allowlist, nowMs: now }
    );
    assert.equal(offRes.isPremium, false);
    assert.equal(offRes.source, "none");
  });

  it("mode=enforced falls back to real active subscription and rejects expired/cancelled ones", () => {
    const activeSub = getUserEntitlements(
      { uid: "u_sub", email: "sub@example.com" },
      {
        config: { subscriptions_mode: "enforced", paywall_enabled: true },
        allowlist: [],
        subscription: { status: "ACTIVE", planId: "OURO", expiresAtMs: now + 10_000 },
        nowMs: now
      }
    );
    assert.equal(activeSub.isPremium, true);
    assert.equal(activeSub.source, "subscription");
    assert.equal(activeSub.planId, "OURO");

    const expiredSub = getUserEntitlements(
      { uid: "u_sub", email: "sub@example.com" },
      {
        config: { subscriptions_mode: "enforced", paywall_enabled: true },
        allowlist: [],
        subscription: { status: "ACTIVE", planId: "OURO", expiresAtMs: now - 1 },
        nowMs: now
      }
    );
    assert.equal(expiredSub.isPremium, false);
    assert.equal(expiredSub.source, "none");
  });
});

describe("Admin Subscription Access Control HTTP Endpoints", () => {
  it("blocks non-admin users from modifying config or allowlist (403) and unauthenticated users (401)", async () => {
    const store = createEntitlementStore();
    await withServer(
      {
        entitlementStore: store,
        verifyIdTokenImpl: async (tok) => {
          if (tok === "admin_tok") {
            return { uid: "admin_1", email: "estefanio.escolar@gmail.com", emailVerified: true };
          }
          if (tok === "player_tok") {
            return { uid: "player_1", email: "player@example.com", emailVerified: true };
          }
          throw new Error("bad token");
        }
      },
      async (baseUrl) => {
        // Unauthenticated -> 401
        const unauth = await fetch(`${baseUrl}/entitlements/me`);
        assert.equal(unauth.status, 401);

        // Normal user trying to change mode -> 403
        const forbiddenCfg = await fetch(`${baseUrl}/admin/subscriptions/config`, {
          method: "PUT",
          headers: { Authorization: "Bearer player_tok", "Content-Type": "application/json" },
          body: JSON.stringify({ subscriptions_mode: "free_for_all" })
        });
        assert.equal(forbiddenCfg.status, 403);

        // Normal user trying to add themselves to allowlist -> 403
        const forbiddenAllow = await fetch(`${baseUrl}/admin/subscriptions/allowlist`, {
          method: "POST",
          headers: { Authorization: "Bearer player_tok", "Content-Type": "application/json" },
          body: JSON.stringify({ identifier: "player@example.com", note: "self" })
        });
        assert.equal(forbiddenAllow.status, 403);

        // Admin adds player@example.com to allowlist -> 200 + audit log
        const addRes = await fetch(`${baseUrl}/admin/subscriptions/allowlist`, {
          method: "POST",
          headers: { Authorization: "Bearer admin_tok", "Content-Type": "application/json" },
          body: JSON.stringify({
            identifier: "player@example.com",
            note: "Revisão Google Play"
          })
        });
        assert.equal(addRes.status, 200);
        const addBody = await addRes.json();
        assert.equal(addBody.entry.identifier, "player@example.com");
        assert.equal(addBody.auditEntry.action, "ALLOWLIST_ADD");

        // Player checks /entitlements/me -> isPremium: true, source: allowlist
        const meRes = await fetch(`${baseUrl}/entitlements/me`, {
          headers: { Authorization: "Bearer player_tok" }
        });
        assert.equal(meRes.status, 200);
        const meBody = await meRes.json();
        assert.equal(meBody.isPremium, true);
        assert.equal(meBody.source, "allowlist");

        // Admin simulates an unlisted email -> isPremium: false
        const simRes = await fetch(`${baseUrl}/admin/subscriptions/simulate`, {
          method: "POST",
          headers: { Authorization: "Bearer admin_tok", "Content-Type": "application/json" },
          body: JSON.stringify({ email: "nobody@example.com" })
        });
        assert.equal(simRes.status, 200);
        const simBody = await simRes.json();
        assert.equal(simBody.entitlements.isPremium, false);

        // Admin switches mode to free_for_all -> audit recorded & simulator returns global_override
        const modeRes = await fetch(`${baseUrl}/admin/subscriptions/config`, {
          method: "PUT",
          headers: { Authorization: "Bearer admin_tok", "Content-Type": "application/json" },
          body: JSON.stringify({ subscriptions_mode: "free_for_all", paywall_enabled: false })
        });
        assert.equal(modeRes.status, 200);
        const modeBody = await modeRes.json();
        assert.equal(modeBody.config.subscriptions_mode, "free_for_all");
        assert.equal(modeBody.auditEntry.action, "CONFIG_UPDATE");

        const simFreeRes = await fetch(`${baseUrl}/admin/subscriptions/simulate`, {
          method: "POST",
          headers: { Authorization: "Bearer admin_tok", "Content-Type": "application/json" },
          body: JSON.stringify({ email: "nobody@example.com" })
        });
        const simFreeBody = await simFreeRes.json();
        assert.equal(simFreeBody.entitlements.isPremium, true);
        assert.equal(simFreeBody.entitlements.source, "global_override");

        // Admin revokes allowlist entry
        const delRes = await fetch(
          `${baseUrl}/admin/subscriptions/allowlist/${encodeURIComponent(addBody.entry.id)}`,
          {
            method: "DELETE",
            headers: { Authorization: "Bearer admin_tok" }
          }
        );
        assert.equal(delRes.status, 200);
      }
    );
  });
});
