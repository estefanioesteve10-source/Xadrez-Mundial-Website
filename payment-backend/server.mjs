import http from "node:http";
import { pathToFileURL } from "node:url";
import {
  getGoogleAccessToken,
  verifyFirebaseIdToken,
  verifyStripeWebhookSignature
} from "./auth.mjs";
import {
  createEntitlementStore,
  getUserEntitlements,
  isAdminIdentity,
  SUBSCRIPTION_MODES
} from "./entitlements.mjs";

const MAX_BODY_BYTES = 64 * 1024;
const ALLOWED_STRIPE_CURRENCIES = new Set(["EUR", "BRL", "USD"]);
const ALLOWED_PRODUCT_TYPES = new Set(["INAPP", "SUBS"]);
const ID_REGEX = /^[A-Za-z0-9_-]{1,128}$/;
const PRODUCT_ID_REGEX = /^[A-Za-z0-9._-]{1,128}$/;
const REF_CODE_REGEX = /^[A-Za-z0-9_-]{4,64}$/;
const TOKEN_REGEX = /^[A-Za-z0-9._:-]{8,512}$/;
const STRIPE_SESSION_ID_REGEX = /^cs_(test|live)_[A-Za-z0-9_]{6,200}$/;

const STRIPE_API_BASE = "https://api.stripe.com/v1";
const PLAY_API_BASE = "https://androidpublisher.googleapis.com/androidpublisher/v3";
const FIRESTORE_API_BASE = "https://firestore.googleapis.com/v1";

export function loadConfigFromEnv(env = process.env) {
  let serviceAccount = null;
  if (env.GOOGLE_SERVICE_ACCOUNT_JSON && env.GOOGLE_SERVICE_ACCOUNT_JSON.trim()) {
    try {
      serviceAccount = JSON.parse(env.GOOGLE_SERVICE_ACCOUNT_JSON);
    } catch {
      serviceAccount = null;
    }
  }

  return {
    port: Number.parseInt(env.PORT || "8080", 10) || 8080,
    firebaseProjectId: (env.FIREBASE_PROJECT_ID || "gen-lang-client-0415994759").trim(),
    firestoreDatabaseId: (
      env.FIRESTORE_DATABASE_ID ||
      "ai-studio-android-xadrezmu-6a2aa8fd-81cc-457d-84ca-85adc7efe1ac"
    ).trim(),
    androidPackageName: (
      env.ANDROID_PACKAGE_NAME || "com.aistudio.xadrezmundial.qrzvkp"
    ).trim(),
    stripeSecretKey: (env.STRIPE_SECRET_KEY || "").trim(),
    stripeWebhookSecret: (env.STRIPE_WEBHOOK_SECRET || "").trim(),
    checkoutSuccessUrl: sanitizePublicHttpsUrl(
      env.CHECKOUT_SUCCESS_URL || "https://xadrezmundial.app/payment/success"
    ),
    checkoutCancelUrl: sanitizePublicHttpsUrl(
      env.CHECKOUT_CANCEL_URL || "https://xadrezmundial.app/payment/cancel"
    ),
    allowedOrigin: (env.ALLOWED_ORIGIN || "").trim(),
    serviceAccount
  };
}

export function sanitizePublicHttpsUrl(raw) {
  if (!raw || typeof raw !== "string") return null;
  try {
    const parsed = new URL(raw.trim());
    const host = parsed.hostname.toLowerCase();
    const isPrivate =
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "169.254.169.254" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("172.16.") ||
      host.endsWith(".local");
    if (parsed.protocol !== "https:" || !host || isPrivate) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function sendJson(res, statusCode, payload, config) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY"
  };
  if (config.allowedOrigin) {
    headers["Access-Control-Allow-Origin"] = config.allowedOrigin;
    headers["Vary"] = "Origin";
  }
  res.writeHead(statusCode, headers);
  res.end(JSON.stringify(payload));
}

function readRawBody(req, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(Object.assign(new Error("Payload too large"), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function extractBearerToken(req) {
  const header = req.headers.authorization;
  if (typeof header !== "string") return null;
  const match = /^Bearer\s+([A-Za-z0-9._-]+)$/.exec(header.trim());
  return match ? match[1] : null;
}

export function resolveStripePaymentMethodTypes(countryCode, currency) {
  const cc = String(countryCode || "").trim().toUpperCase();
  const cur = String(currency || "").trim().toUpperCase();
  if (cc === "PT" && cur === "EUR") {
    return ["card", "mb_way", "multibanco"];
  }
  if (cc === "BR" && cur === "BRL") {
    return ["card", "pix"];
  }
  return ["card"];
}

async function updateTransactionStatusInFirestore({
  config,
  referenceCode,
  userId,
  status = "APPROVED",
  externalToken,
  note,
  fetchImpl,
  getAccessTokenImpl
}) {
  if (!config.serviceAccount) return false;

  const accessToken = await getAccessTokenImpl(
    config.serviceAccount,
    ["https://www.googleapis.com/auth/datastore"],
    fetchImpl
  );
  const dbPath = `projects/${encodeURIComponent(config.firebaseProjectId)}/databases/${encodeURIComponent(config.firestoreDatabaseId)}/documents`;

  const queryRes = await fetchImpl(`${FIRESTORE_API_BASE}/${dbPath}:runQuery`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "paymentTransactions" }],
        where: {
          compositeFilter: {
            op: "AND",
            filters: [
              {
                fieldFilter: {
                  field: { fieldPath: "referenceCode" },
                  op: "EQUAL",
                  value: { stringValue: referenceCode }
                }
              },
              {
                fieldFilter: {
                  field: { fieldPath: "userId" },
                  op: "EQUAL",
                  value: { stringValue: userId }
                }
              }
            ]
          }
        },
        limit: 1
      }
    })
  });

  if (!queryRes.ok) {
    return false;
  }
  const rows = await queryRes.json();
  const docName = rows?.[0]?.document?.name;
  if (!docName || typeof docName !== "string") {
    return false;
  }

  const updateMask = [
    "status",
    "externalToken",
    "adminNote",
    "reviewedBy"
  ]
    .map((f) => `updateMask.fieldPaths=${encodeURIComponent(f)}`)
    .join("&");

  const patchRes = await fetchImpl(`${FIRESTORE_API_BASE}/${docName}?${updateMask}`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      fields: {
        status: { stringValue: status },
        externalToken: { stringValue: String(externalToken || "").slice(0, 200) },
        adminNote: { stringValue: String(note || "Validado automaticamente pelo backend").slice(0, 300) },
        reviewedBy: { stringValue: "stripe_auto" }
      }
    })
  });

  return patchRes.ok;
}

export function createPaymentServer(options = {}) {
  const config = { ...loadConfigFromEnv(), ...(options.config || {}) };
  const fetchImpl = options.fetchImpl || fetch;
  const verifyIdTokenImpl =
    options.verifyIdTokenImpl ||
    ((token) => verifyFirebaseIdToken(token, config.firebaseProjectId, fetchImpl));
  const getAccessTokenImpl = options.getAccessTokenImpl || getGoogleAccessToken;
  const entitlementStore = options.entitlementStore || createEntitlementStore();
  const getUserSubscriptionImpl = options.getUserSubscriptionImpl || (async () => null);
  const extraAdminEmails = Array.isArray(options.adminEmails) ? options.adminEmails : [];

  async function requireAuth(req, res) {
    const token = extractBearerToken(req);
    if (!token) {
      sendJson(res, 401, { error: "Missing or invalid Authorization Bearer token." }, config);
      return null;
    }
    try {
      return await verifyIdTokenImpl(token);
    } catch {
      sendJson(res, 401, { error: "Invalid or expired Firebase Auth token." }, config);
      return null;
    }
  }

  async function requireAdmin(req, res) {
    const authUser = await requireAuth(req, res);
    if (!authUser) return null;
    if (!isAdminIdentity(authUser, extraAdminEmails)) {
      sendJson(res, 403, { error: "Admin permission required." }, config);
      return null;
    }
    return authUser;
  }

  async function handleGetMyEntitlements(req, res) {
    const authUser = await requireAuth(req, res);
    if (!authUser) return;
    const snap = entitlementStore.getSnapshot();
    const subscription = await getUserSubscriptionImpl(authUser).catch(() => null);
    const entitlements = getUserEntitlements(authUser, {
      config: snap.config,
      allowlist: snap.allowlist,
      subscription
    });
    sendJson(res, 200, entitlements, config);
  }

  async function handleAdminGetSubConfig(req, res) {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const snap = entitlementStore.getSnapshot();
    sendJson(
      res,
      200,
      {
        config: snap.config,
        allowlist: snap.allowlist,
        auditLog: snap.auditLog
      },
      config
    );
  }

  async function handleAdminUpdateSubConfig(req, res) {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    let body;
    try {
      const raw = await readRawBody(req);
      body = JSON.parse(raw.toString("utf8"));
    } catch (err) {
      sendJson(res, err?.statusCode || 400, { error: "Invalid JSON body." }, config);
      return;
    }
    if (body?.subscriptions_mode && !SUBSCRIPTION_MODES.has(body.subscriptions_mode)) {
      sendJson(
        res,
        400,
        { error: "Invalid subscriptions_mode. Expected enforced, free_for_all, or allowlist_only." },
        config
      );
      return;
    }
    const result = entitlementStore.updateConfig(body || {}, admin);
    sendJson(res, 200, result, config);
  }

  async function handleAdminUpsertAllowlist(req, res) {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    let body;
    try {
      const raw = await readRawBody(req);
      body = JSON.parse(raw.toString("utf8"));
    } catch (err) {
      sendJson(res, err?.statusCode || 400, { error: "Invalid JSON body." }, config);
      return;
    }
    try {
      const result = entitlementStore.upsertAllowlistEntry(body || {}, admin);
      sendJson(res, 200, result, config);
    } catch (err) {
      sendJson(res, 400, { error: err?.message || "Invalid allowlist entry." }, config);
    }
  }

  async function handleAdminDeleteAllowlist(req, res, entryId) {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const result = entitlementStore.removeAllowlistEntry(entryId, admin);
    if (!result) {
      sendJson(res, 404, { error: "Allowlist entry not found." }, config);
      return;
    }
    sendJson(res, 200, result, config);
  }

  async function handleAdminSimulateEntitlements(req, res) {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    let body;
    try {
      const raw = await readRawBody(req);
      body = JSON.parse(raw.toString("utf8"));
    } catch (err) {
      sendJson(res, err?.statusCode || 400, { error: "Invalid JSON body." }, config);
      return;
    }
    const snap = entitlementStore.getSnapshot();
    const targetUser = {
      uid: typeof body?.uid === "string" ? body.uid.trim() : "",
      email: typeof body?.email === "string" ? body.email.trim() : ""
    };
    const simulated = getUserEntitlements(targetUser, {
      config: snap.config,
      allowlist: snap.allowlist,
      subscription: body?.subscription || null
    });
    sendJson(res, 200, { targetUser, entitlements: simulated }, config);
  }

  async function handleGooglePlayVerify(req, res) {
    const authUser = await requireAuth(req, res);
    if (!authUser) return;

    let body;
    try {
      const raw = await readRawBody(req);
      body = JSON.parse(raw.toString("utf8"));
    } catch (err) {
      sendJson(res, err?.statusCode || 400, { error: "Invalid JSON body." }, config);
      return;
    }

    const userId = typeof body?.userId === "string" && body.userId.trim()
      ? body.userId.trim()
      : authUser.uid;
    const competitionId = typeof body?.competitionId === "string" ? body.competitionId.trim() : "";
    const productId = typeof body?.productId === "string" ? body.productId.trim() : "";
    const productType = typeof body?.productType === "string" ? body.productType.trim().toUpperCase() : "";
    const purchaseToken = typeof body?.purchaseToken === "string" ? body.purchaseToken.trim() : "";
    const referenceCode = typeof body?.referenceCode === "string" ? body.referenceCode.trim() : "";

    if (userId !== authUser.uid) {
      sendJson(res, 403, { error: "Authenticated user does not match userId." }, config);
      return;
    }
    if (
      !PRODUCT_ID_REGEX.test(productId) ||
      !ALLOWED_PRODUCT_TYPES.has(productType) ||
      !TOKEN_REGEX.test(purchaseToken) ||
      !REF_CODE_REGEX.test(referenceCode) ||
      (competitionId && !ID_REGEX.test(competitionId))
    ) {
      sendJson(res, 400, { error: "Invalid Google Play receipt payload." }, config);
      return;
    }

    if (!config.serviceAccount) {
      sendJson(
        res,
        503,
        {
          verified: false,
          status: "PENDING_BACKEND_VALIDATION",
          orderId: "",
          message: "Google Play Developer API service account is not configured on this server."
        },
        config
      );
      return;
    }

    try {
      const accessToken = await getAccessTokenImpl(
        config.serviceAccount,
        ["https://www.googleapis.com/auth/androidpublisher"],
        fetchImpl
      );
      const pkg = encodeURIComponent(config.androidPackageName);
      const encodedToken = encodeURIComponent(purchaseToken);
      const endpoint =
        productType === "SUBS"
          ? `${PLAY_API_BASE}/applications/${pkg}/purchases/subscriptionsv2/tokens/${encodedToken}`
          : `${PLAY_API_BASE}/applications/${pkg}/purchases/products/${encodeURIComponent(productId)}/tokens/${encodedToken}`;

      const playRes = await fetchImpl(endpoint, {
        method: "GET",
        headers: { Authorization: `Bearer ${accessToken}` }
      });

      if (!playRes.ok) {
        sendJson(
          res,
          200,
          {
            verified: false,
            status: "PENDING_BACKEND_VALIDATION",
            orderId: "",
            message: "Recibo Google Play não confirmado na API oficial. Disponível para revisão."
          },
          config
        );
        return;
      }

      const receipt = await playRes.json();
      const verified =
        productType === "SUBS"
          ? receipt.subscriptionState === "SUBSCRIPTION_STATE_ACTIVE"
          : receipt.purchaseState === 0;
      const orderId =
        typeof receipt.orderId === "string"
          ? receipt.orderId
          : typeof receipt.latestOrderId === "string"
            ? receipt.latestOrderId
            : "";

      if (verified) {
        await updateTransactionStatusInFirestore({
          config,
          referenceCode,
          userId,
          status: "APPROVED",
          externalToken: orderId || purchaseToken,
          note: "Recibo Google Play validado na API oficial.",
          fetchImpl,
          getAccessTokenImpl
        }).catch(() => false);
      }

      sendJson(
        res,
        200,
        {
          verified,
          status: verified ? "APPROVED" : "PENDING_BACKEND_VALIDATION",
          orderId,
          message: verified
            ? "Recibo Google Play validado com sucesso!"
            : "Compra ainda pendente de confirmação na Google Play."
        },
        config
      );
    } catch {
      sendJson(
        res,
        502,
        {
          verified: false,
          status: "PENDING_BACKEND_VALIDATION",
          orderId: "",
          message: "Falha temporária ao contactar a Google Play Developer API."
        },
        config
      );
    }
  }

  async function handleStripeCheckoutSession(req, res) {
    const authUser = await requireAuth(req, res);
    if (!authUser) return;

    let body;
    try {
      const raw = await readRawBody(req);
      body = JSON.parse(raw.toString("utf8"));
    } catch (err) {
      sendJson(res, err?.statusCode || 400, { error: "Invalid JSON body." }, config);
      return;
    }

    const userId = typeof body?.userId === "string" ? body.userId.trim() : "";
    const competitionId = typeof body?.competitionId === "string" ? body.competitionId.trim() : "";
    const competitionTitle = typeof body?.competitionTitle === "string"
      ? body.competitionTitle.trim().slice(0, 120)
      : "Torneio de Xadrez";
    const amount = Number(body?.amount);
    const currency = typeof body?.currency === "string" ? body.currency.trim().toUpperCase() : "";
    const countryCode = typeof body?.countryCode === "string" ? body.countryCode.trim().toUpperCase() : "GLOBAL";
    const referenceCode = typeof body?.referenceCode === "string" ? body.referenceCode.trim() : "";
    const requestedUiMode = typeof body?.uiMode === "string" && body.uiMode.trim().toLowerCase() === "embedded"
      ? "embedded"
      : "hosted";

    if (userId !== authUser.uid) {
      sendJson(res, 403, { error: "Authenticated user does not match userId." }, config);
      return;
    }
    if (
      !ID_REGEX.test(competitionId) ||
      !REF_CODE_REGEX.test(referenceCode) ||
      !ALLOWED_STRIPE_CURRENCIES.has(currency) ||
      !Number.isSafeInteger(amount) ||
      amount < 1 ||
      amount > 10_000_000
    ) {
      sendJson(res, 400, { error: "Invalid Stripe checkout session parameters." }, config);
      return;
    }

    if (!config.stripeSecretKey) {
      sendJson(res, 503, { error: "Stripe secret key is not configured on this server." }, config);
      return;
    }
    if (!config.checkoutSuccessUrl || !config.checkoutCancelUrl) {
      sendJson(res, 500, { error: "Checkout return URLs must be valid HTTPS URLs." }, config);
      return;
    }

    function buildCheckoutForm({ includeStudioOptions }) {
      const form = new URLSearchParams();
      form.set("mode", "payment");
      if (requestedUiMode === "embedded") {
        form.set("ui_mode", "embedded");
        form.set("redirect_on_completion", "if_required");
        form.set("return_url", `${config.checkoutSuccessUrl}?ref=${encodeURIComponent(referenceCode)}`);
        if (includeStudioOptions) {
          form.set("billing_address_collection", "auto");
          form.set("phone_number_collection[enabled]", "false");
          form.set("automatic_tax[enabled]", "false");
          form.set("allow_promotion_codes", "true");
        }
      } else {
        if (includeStudioOptions) {
          form.set("ui_mode", "hosted_page");
          form.set("billing_address_collection", "auto");
          form.set("phone_number_collection[enabled]", "false");
          form.set("automatic_tax[enabled]", "false");
          form.set("allow_promotion_codes", "true");
          form.set("submit_type", "auto");
          form.set("integration_identifier", "hosted_mobile_app_0001");
          form.set("origin_context", "mobile_app");
        }
        form.set("success_url", `${config.checkoutSuccessUrl}?ref=${encodeURIComponent(referenceCode)}`);
        form.set("cancel_url", `${config.checkoutCancelUrl}?ref=${encodeURIComponent(referenceCode)}`);
      }
      form.set("client_reference_id", referenceCode);
      form.set("line_items[0][quantity]", "1");
      form.set("line_items[0][price_data][currency]", currency.toLowerCase());
      form.set("line_items[0][price_data][unit_amount]", String(amount * 100));
      form.set(
        "line_items[0][price_data][product_data][name]",
        `Inscrição • ${competitionTitle}`
      );
      form.set("metadata[referenceCode]", referenceCode);
      form.set("metadata[userId]", userId);
      form.set("metadata[competitionId]", competitionId);
      form.set("metadata[countryCode]", countryCode);
      // Sessions automatically expire in 35 minutes if the user does not complete payment
      form.set("expires_at", String(Math.floor(Date.now() / 1000) + 35 * 60));
      return form;
    }

    async function callStripeCreateSession(form, idempotencyKey) {
      const stripeRes = await fetchImpl(`${STRIPE_API_BASE}/checkout/sessions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.stripeSecretKey}`,
          "Content-Type": "application/x-www-form-urlencoded",
          "Idempotency-Key": idempotencyKey
        },
        body: form.toString()
      });
      let stripeData = null;
      try {
        stripeData = await stripeRes.json();
      } catch {
        stripeData = null;
      }
      return { stripeRes, stripeData };
    }

    try {
      let attempt = await callStripeCreateSession(
        buildCheckoutForm({ includeStudioOptions: true }),
        `checkout_${referenceCode}`
      );

      // Compatibility fallback if Stripe rejects any optional Studio parameter on this account/key
      if (!attempt.stripeRes.ok && attempt.stripeRes.status === 400) {
        attempt = await callStripeCreateSession(
          buildCheckoutForm({ includeStudioOptions: false }),
          `checkout_${referenceCode}_compat`
        );
      }

      const { stripeRes, stripeData } = attempt;
      const hasExpectedPayload =
        requestedUiMode === "embedded"
          ? Boolean(stripeData?.id && stripeData?.client_secret)
          : Boolean(stripeData?.id && stripeData?.url);

      if (!stripeRes.ok || !hasExpectedPayload) {
        const rawMessage = typeof stripeData?.error?.message === "string"
          ? stripeData.error.message.replace(/(sk|rk)_(live|test)_[A-Za-z0-9]+/g, "[redacted]").slice(0, 220)
          : "";
        const errorCode = typeof stripeData?.error?.code === "string"
          ? stripeData.error.code.slice(0, 64)
          : "";
        console.error("[stripe/checkout-session] Stripe rejected request:", stripeRes.status, errorCode, rawMessage);
        sendJson(
          res,
          stripeRes.status >= 400 && stripeRes.status < 500 ? stripeRes.status : 502,
          {
            error: rawMessage || "Unable to create Stripe Checkout session.",
            code: errorCode || undefined
          },
          config
        );
        return;
      }

      if (requestedUiMode === "embedded") {
        sendJson(
          res,
          200,
          {
            sessionId: stripeData.id,
            clientSecret: stripeData.client_secret,
            checkoutUrl: "",
            uiMode: "embedded",
            status: "PENDING_BACKEND_VALIDATION"
          },
          config
        );
        return;
      }

      const safeCheckoutUrl = sanitizePublicHttpsUrl(stripeData.url);
      if (!safeCheckoutUrl) {
        sendJson(res, 502, { error: "Invalid Stripe checkout URL returned." }, config);
        return;
      }

      sendJson(
        res,
        200,
        {
          sessionId: stripeData.id,
          checkoutUrl: safeCheckoutUrl,
          uiMode: "hosted",
          status: "PENDING_BACKEND_VALIDATION"
        },
        config
      );
    } catch (err) {
      console.error("[stripe/checkout-session] Network/runtime error:", err?.message || err);
      sendJson(res, 502, { error: "Temporary failure contacting Stripe API." }, config);
    }
  }

  async function handleStripeVerifySession(req, res) {
    const authUser = await requireAuth(req, res);
    if (!authUser) return;

    let body;
    try {
      const raw = await readRawBody(req);
      body = JSON.parse(raw.toString("utf8"));
    } catch (err) {
      sendJson(res, err?.statusCode || 400, { error: "Invalid JSON body." }, config);
      return;
    }

    const userId = typeof body?.userId === "string" && body.userId.trim()
      ? body.userId.trim()
      : authUser.uid;
    const sessionId = typeof body?.sessionId === "string" ? body.sessionId.trim() : "";
    const referenceCode = typeof body?.referenceCode === "string" ? body.referenceCode.trim() : "";
    const cancelIfUnpaid = body?.cancelIfUnpaid === true;

    if (userId !== authUser.uid) {
      sendJson(res, 403, { error: "Authenticated user does not match userId." }, config);
      return;
    }
    if (!STRIPE_SESSION_ID_REGEX.test(sessionId) || !REF_CODE_REGEX.test(referenceCode)) {
      sendJson(res, 400, { error: "Invalid Stripe session verification parameters." }, config);
      return;
    }
    if (!config.stripeSecretKey) {
      sendJson(res, 503, { error: "Stripe secret key is not configured on this server." }, config);
      return;
    }

    try {
      const stripeRes = await fetchImpl(
        `${STRIPE_API_BASE}/checkout/sessions/${encodeURIComponent(sessionId)}`,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${config.stripeSecretKey}` }
        }
      );

      let sessionObj = null;
      try {
        sessionObj = await stripeRes.json();
      } catch {
        sessionObj = null;
      }

      if (stripeRes.status === 404) {
        sendJson(
          res,
          200,
          {
            paid: false,
            status: "REJECTED",
            paymentStatus: "unpaid",
            sessionStatus: "expired",
            message: "Sessão Stripe não encontrada ou expirada."
          },
          config
        );
        return;
      }

      if (!stripeRes.ok || !sessionObj?.id) {
        sendJson(res, 502, { error: "Unable to verify Stripe Checkout session." }, config);
        return;
      }

      const metaUserId = sessionObj?.metadata?.userId || "";
      const metaRef = sessionObj?.metadata?.referenceCode || sessionObj?.client_reference_id || "";
      if (metaUserId !== authUser.uid || metaRef !== referenceCode) {
        sendJson(res, 403, { error: "Stripe session ownership or reference mismatch." }, config);
        return;
      }

      const paymentStatus = String(sessionObj.payment_status || "unpaid");
      const sessionStatus = String(sessionObj.status || "open");

      if (paymentStatus === "paid") {
        await updateTransactionStatusInFirestore({
          config,
          referenceCode,
          userId,
          status: "APPROVED",
          externalToken: sessionObj.id,
          note: "Pagamento confirmado automaticamente na Stripe.",
          fetchImpl,
          getAccessTokenImpl
        }).catch(() => false);

        sendJson(
          res,
          200,
          {
            paid: true,
            status: "APPROVED",
            paymentStatus,
            sessionStatus,
            message: "Pagamento confirmado automaticamente na Stripe!"
          },
          config
        );
        return;
      }

      if (sessionStatus === "expired") {
        await updateTransactionStatusInFirestore({
          config,
          referenceCode,
          userId,
          status: "REJECTED",
          externalToken: sessionObj.id,
          note: "Pagamento não concluído (sessão Stripe expirada).",
          fetchImpl,
          getAccessTokenImpl
        }).catch(() => false);

        sendJson(
          res,
          200,
          {
            paid: false,
            status: "REJECTED",
            paymentStatus,
            sessionStatus,
            message: "Pagamento recusado automaticamente: sessão expirada sem conclusão."
          },
          config
        );
        return;
      }

      if (cancelIfUnpaid && sessionStatus === "open") {
        await fetchImpl(
          `${STRIPE_API_BASE}/checkout/sessions/${encodeURIComponent(sessionId)}/expire`,
          {
            method: "POST",
            headers: { Authorization: `Bearer ${config.stripeSecretKey}` }
          }
        ).catch(() => null);

        await updateTransactionStatusInFirestore({
          config,
          referenceCode,
          userId,
          status: "REJECTED",
          externalToken: sessionObj.id,
          note: "Pagamento cancelado ou não concluído pelo usuário na Stripe.",
          fetchImpl,
          getAccessTokenImpl
        }).catch(() => false);

        sendJson(
          res,
          200,
          {
            paid: false,
            status: "REJECTED",
            paymentStatus,
            sessionStatus: "expired",
            message: "Pagamento não concluído na Stripe e recusado automaticamente."
          },
          config
        );
        return;
      }

      sendJson(
        res,
        200,
        {
          paid: false,
          status: "PENDING_BACKEND_VALIDATION",
          paymentStatus,
          sessionStatus,
          message: "Sessão Stripe ainda aberta aguardando pagamento."
        },
        config
      );
    } catch (err) {
      console.error("[stripe/verify-session] Error:", err?.message || err);
      sendJson(res, 502, { error: "Temporary failure verifying Stripe session." }, config);
    }
  }

  async function handleStripeWebhook(req, res) {
    if (!config.stripeWebhookSecret) {
      sendJson(res, 503, { error: "Stripe webhook secret is not configured." }, config);
      return;
    }

    let rawBody;
    try {
      rawBody = await readRawBody(req);
    } catch (err) {
      sendJson(res, err?.statusCode || 400, { error: "Invalid webhook body." }, config);
      return;
    }

    const sigHeader = req.headers["stripe-signature"];
    const validSig = verifyStripeWebhookSignature(
      rawBody,
      typeof sigHeader === "string" ? sigHeader : "",
      config.stripeWebhookSecret
    );
    if (!validSig) {
      sendJson(res, 400, { error: "Invalid Stripe webhook signature." }, config);
      return;
    }

    let event;
    try {
      event = JSON.parse(rawBody.toString("utf8"));
    } catch {
      sendJson(res, 400, { error: "Malformed webhook JSON." }, config);
      return;
    }

    let firestoreUpdated = false;
    const sessionObj = event?.data?.object;
    const referenceCode = sessionObj?.metadata?.referenceCode || sessionObj?.client_reference_id || "";
    const userId = sessionObj?.metadata?.userId || "";

    if (
      (event?.type === "checkout.session.completed" || event?.type === "checkout.session.async_payment_succeeded") &&
      sessionObj?.payment_status === "paid"
    ) {
      if (REF_CODE_REGEX.test(referenceCode) && ID_REGEX.test(userId)) {
        firestoreUpdated = await updateTransactionStatusInFirestore({
          config,
          referenceCode,
          userId,
          status: "APPROVED",
          externalToken: sessionObj.id || "",
          note: "Pagamento confirmado automaticamente via Webhook Stripe.",
          fetchImpl,
          getAccessTokenImpl
        }).catch(() => false);
      }
    } else if (
      event?.type === "checkout.session.expired" ||
      event?.type === "checkout.session.async_payment_failed"
    ) {
      if (REF_CODE_REGEX.test(referenceCode) && ID_REGEX.test(userId)) {
        firestoreUpdated = await updateTransactionStatusInFirestore({
          config,
          referenceCode,
          userId,
          status: "REJECTED",
          externalToken: sessionObj.id || "",
          note: "Pagamento expirado ou recusado automaticamente pela Stripe.",
          fetchImpl,
          getAccessTokenImpl
        }).catch(() => false);
      }
    }

    sendJson(res, 200, { received: true, firestoreUpdated }, config);
  }

  return http.createServer(async (req, res) => {
    const method = req.method || "GET";
    const pathname = new URL(req.url || "/", "https://localhost").pathname;

    if (method === "OPTIONS" && config.allowedOrigin) {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": config.allowedOrigin,
        "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
        "Access-Control-Allow-Headers": "Authorization, Content-Type",
        "Vary": "Origin"
      });
      res.end();
      return;
    }

    if (method === "GET" && pathname === "/health") {
      sendJson(
        res,
        200,
        {
          ok: true,
          service: "xadrez-mundial-payments",
          configured: {
            stripe: Boolean(config.stripeSecretKey),
            stripeWebhook: Boolean(config.stripeWebhookSecret),
            googlePlay: Boolean(config.serviceAccount),
            firebaseProject: Boolean(config.firebaseProjectId)
          }
        },
        config
      );
      return;
    }

    if (method === "POST" && pathname === "/payments/google-play/verify") {
      await handleGooglePlayVerify(req, res);
      return;
    }

    if (method === "POST" && pathname === "/payments/stripe/checkout-session") {
      await handleStripeCheckoutSession(req, res);
      return;
    }

    if (method === "POST" && pathname === "/payments/stripe/verify-session") {
      await handleStripeVerifySession(req, res);
      return;
    }

    if (method === "POST" && pathname === "/payments/stripe/webhook") {
      await handleStripeWebhook(req, res);
      return;
    }

    if (method === "GET" && pathname === "/entitlements/me") {
      await handleGetMyEntitlements(req, res);
      return;
    }

    if (method === "GET" && pathname === "/admin/subscriptions/config") {
      await handleAdminGetSubConfig(req, res);
      return;
    }

    if (method === "PUT" && pathname === "/admin/subscriptions/config") {
      await handleAdminUpdateSubConfig(req, res);
      return;
    }

    if (method === "POST" && pathname === "/admin/subscriptions/allowlist") {
      await handleAdminUpsertAllowlist(req, res);
      return;
    }

    if (method === "DELETE" && pathname.startsWith("/admin/subscriptions/allowlist/")) {
      const entryId = decodeURIComponent(pathname.slice("/admin/subscriptions/allowlist/".length));
      await handleAdminDeleteAllowlist(req, res, entryId);
      return;
    }

    if (method === "POST" && pathname === "/admin/subscriptions/simulate") {
      await handleAdminSimulateEntitlements(req, res);
      return;
    }

    sendJson(res, 404, { error: "Not found." }, config);
  });
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  const config = loadConfigFromEnv();
  const server = createPaymentServer({ config });
  server.listen(config.port, "0.0.0.0", () => {
    console.log(`Xadrez Mundial payment backend listening on port ${config.port}`);
  });
}
