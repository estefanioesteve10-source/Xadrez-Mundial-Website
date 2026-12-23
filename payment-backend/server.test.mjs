import assert from "node:assert/strict";
import crypto from "node:crypto";
import { describe, it } from "node:test";
import { verifyStripeWebhookSignature } from "./auth.mjs";
import { createPaymentServer, resolveStripePaymentMethodTypes } from "./server.mjs";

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

function makeStripeSignature(rawBody, secret, timestampSec = Math.floor(Date.now() / 1000)) {
  const mac = crypto
    .createHmac("sha256", secret)
    .update(`${timestampSec}.${rawBody}`)
    .digest("hex");
  return `t=${timestampSec},v1=${mac}`;
}

describe("Xadrez Mundial Payment Backend", () => {
  it("GET /health reports service readiness without leaking secrets", async () => {
    await withServer(
      {
        config: {
          stripeSecretKey: "sk_test_dummy_123",
          stripeWebhookSecret: "whsec_dummy_123",
          serviceAccount: null
        }
      },
      async (baseUrl) => {
        const res = await fetch(`${baseUrl}/health`);
        assert.equal(res.status, 200);
        const body = await res.json();
        assert.equal(body.ok, true);
        assert.equal(body.service, "xadrez-mundial-payments");
        assert.equal(body.configured.stripe, true);
        assert.equal(body.configured.stripeWebhook, true);
        assert.equal(body.configured.googlePlay, false);
        assert.equal(JSON.stringify(body).includes("sk_test_dummy"), false);
      }
    );
  });

  it("rejects unauthenticated requests to protected payment endpoints", async () => {
    await withServer({}, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/payments/stripe/checkout-session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({})
      });
      assert.equal(res.status, 401);
    });
  });

  it("rejects requests when Firebase Auth uid does not match payload userId", async () => {
    await withServer(
      {
        verifyIdTokenImpl: async () => ({ uid: "user_a", email: "a@example.com" })
      },
      async (baseUrl) => {
        const res = await fetch(`${baseUrl}/payments/google-play/verify`, {
          method: "POST",
          headers: {
            Authorization: "Bearer valid.jwt.token",
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            userId: "user_b",
            competitionId: "liga_30d",
            productId: "chess_league_ticket_30d",
            productType: "INAPP",
            purchaseToken: "tok_1234567890",
            referenceCode: "GPLAY-2026-1001"
          })
        });
        assert.equal(res.status, 403);
      }
    );
  });

  it("verifies Google Play INAPP receipt via androidpublisher and approves transaction", async () => {
    const capturedUrls = [];
    const mockFetch = async (url) => {
      capturedUrls.push(String(url));
      if (String(url).includes("androidpublisher.googleapis.com")) {
        return new Response(
          JSON.stringify({ purchaseState: 0, orderId: "GPA.1234-5678-9012" }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (String(url).includes(":runQuery")) {
        return new Response(
          JSON.stringify([{ document: { name: "projects/p/databases/d/documents/paymentTransactions/tx1" } }]),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    };

    await withServer(
      {
        config: {
          serviceAccount: { client_email: "svc@test.iam.gserviceaccount.com", private_key: "dummy" },
          androidPackageName: "com.aistudio.xadrezmundial.qrzvkp"
        },
        verifyIdTokenImpl: async () => ({ uid: "player_1", email: "p1@example.com" }),
        getAccessTokenImpl: async () => "mock_google_access_token",
        fetchImpl: mockFetch
      },
      async (baseUrl) => {
        const res = await fetch(`${baseUrl}/payments/google-play/verify`, {
          method: "POST",
          headers: {
            Authorization: "Bearer valid.jwt.token",
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            userId: "player_1",
            competitionId: "liga_30d",
            productId: "chess_league_ticket_30d",
            productType: "INAPP",
            purchaseToken: "gplay_tok_9876543210",
            referenceCode: "GPLAY-2026-4455"
          })
        });
        assert.equal(res.status, 200);
        const body = await res.json();
        assert.equal(body.verified, true);
        assert.equal(body.status, "APPROVED");
        assert.equal(body.orderId, "GPA.1234-5678-9012");
        assert.equal(
          capturedUrls.some((u) => u.includes("com.aistudio.xadrezmundial.qrzvkp")),
          true
        );
      }
    );
  });

  it("creates Stripe Checkout session with market-specific payment methods (PT/BR/GLOBAL)", async () => {
    assert.deepEqual(resolveStripePaymentMethodTypes("PT", "EUR"), ["card", "mb_way", "multibanco"]);
    assert.deepEqual(resolveStripePaymentMethodTypes("BR", "BRL"), ["card", "pix"]);
    assert.deepEqual(resolveStripePaymentMethodTypes("US", "USD"), ["card"]);

    let capturedStripeForm = "";
    const mockFetch = async (url, init) => {
      assert.equal(String(url), "https://api.stripe.com/v1/checkout/sessions");
      capturedStripeForm = String(init.body);
      return new Response(
        JSON.stringify({
          id: "cs_test_a1b2c3",
          url: "https://checkout.stripe.com/c/pay/cs_test_a1b2c3"
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    await withServer(
      {
        config: {
          stripeSecretKey: "sk_test_fake",
          checkoutSuccessUrl: "https://xadrezmundial.app/payment/success",
          checkoutCancelUrl: "https://xadrezmundial.app/payment/cancel"
        },
        verifyIdTokenImpl: async () => ({ uid: "player_pt", email: "pt@example.com" }),
        fetchImpl: mockFetch
      },
      async (baseUrl) => {
        const res = await fetch(`${baseUrl}/payments/stripe/checkout-session`, {
          method: "POST",
          headers: {
            Authorization: "Bearer valid.jwt.token",
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            userId: "player_pt",
            competitionId: "liga_europa_30d",
            competitionTitle: "Liga Europa 30 Dias",
            amount: 15,
            currency: "EUR",
            countryCode: "PT",
            paymentMethod: "STRIPE_CHECKOUT_MBWAY",
            referenceCode: "CHESS-2026-7788"
          })
        });
        assert.equal(res.status, 200);
        const body = await res.json();
        assert.equal(body.sessionId, "cs_test_a1b2c3");
        assert.equal(body.checkoutUrl, "https://checkout.stripe.com/c/pay/cs_test_a1b2c3");
        const params = new URLSearchParams(capturedStripeForm);
        assert.equal(params.get("line_items[0][price_data][unit_amount]"), "1500");
        assert.equal(params.get("ui_mode"), "hosted_page");
        assert.equal(params.get("allow_promotion_codes"), "true");
        assert.equal(params.get("payment_method_types[0]"), null);
      }
    );
  });

  it("creates Stripe Embedded Checkout session when uiMode is embedded", async () => {
    let capturedStripeForm = "";
    const mockFetch = async (url, init) => {
      assert.equal(String(url), "https://api.stripe.com/v1/checkout/sessions");
      capturedStripeForm = String(init.body);
      return new Response(
        JSON.stringify({
          id: "cs_test_embedded_123",
          client_secret: "cs_test_embedded_123_secret_abc"
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    await withServer(
      {
        config: {
          stripeSecretKey: "sk_test_fake",
          checkoutSuccessUrl: "https://xadrezmundial.app/payment/success",
          checkoutCancelUrl: "https://xadrezmundial.app/payment/cancel"
        },
        verifyIdTokenImpl: async () => ({ uid: "player_web", email: "web@example.com" }),
        fetchImpl: mockFetch
      },
      async (baseUrl) => {
        const res = await fetch(`${baseUrl}/payments/stripe/checkout-session`, {
          method: "POST",
          headers: {
            Authorization: "Bearer valid.jwt.token",
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            userId: "player_web",
            competitionId: "qual_wc_2026",
            competitionTitle: "Qualificação Mundial",
            amount: 10,
            currency: "EUR",
            countryCode: "AO",
            paymentMethod: "STRIPE_CHECKOUT_CARD",
            referenceCode: "CHESS-2026-5544",
            uiMode: "embedded"
          })
        });
        assert.equal(res.status, 200);
        const body = await res.json();
        assert.equal(body.sessionId, "cs_test_embedded_123");
        assert.equal(body.clientSecret, "cs_test_embedded_123_secret_abc");
        assert.equal(body.uiMode, "embedded");
        const params = new URLSearchParams(capturedStripeForm);
        assert.equal(params.get("ui_mode"), "embedded");
        assert.equal(params.get("redirect_on_completion"), "if_required");
        assert.equal(params.get("success_url"), null);
        assert.equal(params.get("cancel_url"), null);
        assert.ok(params.get("return_url")?.includes("CHESS-2026-5544"));
      }
    );
  });

  it("retries Stripe Checkout session with minimal verified payload when Stripe rejects optional Studio params", async () => {
    const capturedForms = [];
    const mockFetch = async (_url, init) => {
      capturedForms.push(String(init.body));
      if (capturedForms.length === 1) {
        return new Response(
          JSON.stringify({
            error: {
              type: "invalid_request_error",
              param: "integration_identifier",
              message: "Received unknown parameter: integration_identifier"
            }
          }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          id: "cs_test_compat_ok",
          url: "https://checkout.stripe.com/g/pay/cs_test_compat_ok#fidkdWxOYHwnPyd1"
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    await withServer(
      {
        config: {
          stripeSecretKey: "rk_live_fake",
          checkoutSuccessUrl: "https://xadrezmundial.app/payment/success",
          checkoutCancelUrl: "https://xadrezmundial.app/payment/cancel"
        },
        verifyIdTokenImpl: async () => ({ uid: "player_pt", email: "pt@example.com" }),
        fetchImpl: mockFetch
      },
      async (baseUrl) => {
        const res = await fetch(`${baseUrl}/payments/stripe/checkout-session`, {
          method: "POST",
          headers: {
            Authorization: "Bearer valid.jwt.token",
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            userId: "player_pt",
            competitionId: "WALLET_DEPOSIT",
            competitionTitle: "Depósito na Carteira (100 Fichas)",
            amount: 100,
            currency: "EUR",
            countryCode: "PT",
            paymentMethod: "STRIPE_CHECKOUT_MBWAY",
            referenceCode: "CHESS-2026-8899"
          })
        });
        assert.equal(res.status, 200);
        const body = await res.json();
        assert.equal(body.sessionId, "cs_test_compat_ok");
        assert.equal(
          body.checkoutUrl,
          "https://checkout.stripe.com/g/pay/cs_test_compat_ok#fidkdWxOYHwnPyd1"
        );
        assert.equal(capturedForms.length, 2);
        const retryParams = new URLSearchParams(capturedForms[1]);
        assert.equal(retryParams.get("mode"), "payment");
        assert.equal(retryParams.get("integration_identifier"), null);
      }
    );
  });

  it("verifies Stripe Webhook HMAC-SHA256 signature and rejects tampered or expired events", async () => {
    const secret = "whsec_test_super_secret";
    const payloadStr = JSON.stringify({
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_live_999",
          payment_status: "paid",
          metadata: {
            referenceCode: "CHESS-2026-9900",
            userId: "player_br"
          }
        }
      }
    });

    assert.equal(
      verifyStripeWebhookSignature(
        Buffer.from(payloadStr),
        makeStripeSignature(payloadStr, secret, Math.floor(Date.now() / 1000) - 600),
        secret
      ),
      false
    );

    await withServer(
      {
        config: { stripeWebhookSecret: secret }
      },
      async (baseUrl) => {
        const badRes = await fetch(`${baseUrl}/payments/stripe/webhook`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Stripe-Signature": "t=1700000000,v1=" + "0".repeat(64)
          },
          body: payloadStr
        });
        assert.equal(badRes.status, 400);

        const goodRes = await fetch(`${baseUrl}/payments/stripe/webhook`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Stripe-Signature": makeStripeSignature(payloadStr, secret)
          },
          body: payloadStr
        });
        assert.equal(goodRes.status, 200);
        const goodBody = await goodRes.json();
        assert.equal(goodBody.received, true);
      }
    );
  });

  it("verifies paid and cancelled Stripe sessions automatically via POST /payments/stripe/verify-session", async () => {
    const expiredCalls = [];
    const mockFetch = async (url, init) => {
      const target = String(url);
      if (target.endsWith("/cs_test_paid_123456")) {
        return new Response(
          JSON.stringify({
            id: "cs_test_paid_123456",
            status: "complete",
            payment_status: "paid",
            metadata: { userId: "player_1", referenceCode: "CHESS-2026-1111" }
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (target.endsWith("/cs_test_open_123456") && (!init?.method || init.method === "GET")) {
        return new Response(
          JSON.stringify({
            id: "cs_test_open_123456",
            status: "open",
            payment_status: "unpaid",
            metadata: { userId: "player_1", referenceCode: "CHESS-2026-2222" }
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (target.endsWith("/cs_test_open_123456/expire") && init?.method === "POST") {
        expiredCalls.push(target);
        return new Response(JSON.stringify({ id: "cs_test_open_123456", status: "expired" }), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    };

    await withServer(
      {
        config: { stripeSecretKey: "sk_test_fake" },
        verifyIdTokenImpl: async () => ({ uid: "player_1", email: "p1@example.com" }),
        fetchImpl: mockFetch
      },
      async (baseUrl) => {
        // 1. Paid session -> APPROVED automatically
        const paidRes = await fetch(`${baseUrl}/payments/stripe/verify-session`, {
          method: "POST",
          headers: { Authorization: "Bearer valid.jwt.token", "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: "player_1",
            sessionId: "cs_test_paid_123456",
            referenceCode: "CHESS-2026-1111",
            cancelIfUnpaid: false
          })
        });
        assert.equal(paidRes.status, 200);
        const paidBody = await paidRes.json();
        assert.equal(paidBody.paid, true);
        assert.equal(paidBody.status, "APPROVED");

        // 2. Unpaid open session cancelled by user -> expires session & REJECTED automatically
        const cancelRes = await fetch(`${baseUrl}/payments/stripe/verify-session`, {
          method: "POST",
          headers: { Authorization: "Bearer valid.jwt.token", "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: "player_1",
            sessionId: "cs_test_open_123456",
            referenceCode: "CHESS-2026-2222",
            cancelIfUnpaid: true
          })
        });
        assert.equal(cancelRes.status, 200);
        const cancelBody = await cancelRes.json();
        assert.equal(cancelBody.paid, false);
        assert.equal(cancelBody.status, "REJECTED");
        assert.equal(expiredCalls.length, 1);

        // 3. Reference mismatch -> 403 Forbidden
        const mismatchRes = await fetch(`${baseUrl}/payments/stripe/verify-session`, {
          method: "POST",
          headers: { Authorization: "Bearer valid.jwt.token", "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: "player_1",
            sessionId: "cs_test_paid_123456",
            referenceCode: "CHESS-2026-9999",
            cancelIfUnpaid: false
          })
        });
        assert.equal(mismatchRes.status, 403);
      }
    );
  });
});
