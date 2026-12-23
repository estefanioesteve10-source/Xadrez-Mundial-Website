import crypto from "node:crypto";

const FIREBASE_JWKS_URL =
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
const GOOGLE_OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token";

let jwksCache = { keys: new Map(), expiresAt: 0 };
const oauthTokenCache = new Map();

function base64UrlToBuffer(input) {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + "=".repeat(padLen), "base64");
}

function bufferToBase64Url(buf) {
  return Buffer.from(buf)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function parseMaxAgeSeconds(cacheControl) {
  if (!cacheControl) return 300;
  const match = /max-age=(\d+)/i.exec(cacheControl);
  if (!match) return 300;
  const secs = Number.parseInt(match[1], 10);
  return Number.isFinite(secs) && secs > 30 ? Math.min(secs, 3600) : 300;
}

async function fetchFirebaseJwks(fetchImpl = fetch) {
  const now = Date.now();
  if (jwksCache.keys.size > 0 && now < jwksCache.expiresAt) {
    return jwksCache.keys;
  }

  const res = await fetchImpl(FIREBASE_JWKS_URL, { method: "GET" });
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase JWKS (${res.status})`);
  }
  const data = await res.json();
  const keys = new Map();
  for (const jwk of data.keys || []) {
    if (jwk.kid) {
      keys.set(jwk.kid, crypto.createPublicKey({ key: jwk, format: "jwk" }));
    }
  }
  const ttlSec = parseMaxAgeSeconds(res.headers.get("cache-control"));
  jwksCache = { keys, expiresAt: now + ttlSec * 1000 };
  return keys;
}

/**
 * Verifies a Firebase Auth ID Token (RS256) against Google's official JWKS endpoint.
 * Checks algorithm, key id, RS256 signature, issuer, audience (projectId), exp, iat, and sub.
 */
export async function verifyFirebaseIdToken(
  token,
  projectId,
  fetchImpl = fetch
) {
  if (!token || typeof token !== "string") {
    throw new Error("Missing Firebase ID token");
  }
  if (!projectId) {
    throw new Error("FIREBASE_PROJECT_ID is not configured");
  }

  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed JWT");
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  let header;
  let payload;
  try {
    header = JSON.parse(base64UrlToBuffer(headerB64).toString("utf8"));
    payload = JSON.parse(base64UrlToBuffer(payloadB64).toString("utf8"));
  } catch {
    throw new Error("Invalid JWT encoding");
  }

  if (header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid) {
    throw new Error("Unsupported JWT algorithm or missing kid");
  }

  const keys = await fetchFirebaseJwks(fetchImpl);
  const publicKey = keys.get(header.kid);
  if (!publicKey) {
    throw new Error("Unknown Firebase signing key");
  }

  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, "utf8");
  const signature = base64UrlToBuffer(signatureB64);
  const verified = crypto.verify("RSA-SHA256", signingInput, publicKey, signature);
  if (!verified) {
    throw new Error("Invalid JWT signature");
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;

  if (payload.aud !== projectId) {
    throw new Error("JWT audience mismatch");
  }
  if (payload.iss !== expectedIssuer) {
    throw new Error("JWT issuer mismatch");
  }
  if (typeof payload.exp !== "number" || payload.exp <= nowSec) {
    throw new Error("JWT expired");
  }
  if (typeof payload.iat !== "number" || payload.iat > nowSec + 60) {
    throw new Error("JWT issued in the future");
  }
  if (typeof payload.sub !== "string" || payload.sub.length === 0 || payload.sub.length > 128) {
    throw new Error("Invalid JWT subject");
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === "string" ? payload.email : "",
    emailVerified: payload.email_verified === true
  };
}

/**
 * Generates an OAuth2 access token for a Google Service Account (RS256 JWT assertion)
 * used to call the Google Play Developer API (`androidpublisher`) and Firestore REST API.
 */
export async function getGoogleAccessToken(serviceAccount, scopes, fetchImpl = fetch) {
  if (
    !serviceAccount ||
    typeof serviceAccount.client_email !== "string" ||
    typeof serviceAccount.private_key !== "string"
  ) {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON is missing or invalid");
  }

  const scopeKey = `${serviceAccount.client_email}::${scopes.join(" ")}`;
  const cached = oauthTokenCache.get(scopeKey);
  if (cached && Date.now() < cached.expiresAt - 60_000) {
    return cached.accessToken;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const header = bufferToBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claimSet = bufferToBase64Url(
    JSON.stringify({
      iss: serviceAccount.client_email,
      scope: scopes.join(" "),
      aud: GOOGLE_OAUTH_TOKEN_URL,
      iat: nowSec,
      exp: nowSec + 3600
    })
  );

  const signingInput = `${header}.${claimSet}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(signingInput);
  signer.end();
  const signature = bufferToBase64Url(signer.sign(serviceAccount.private_key));
  const assertion = `${signingInput}.${signature}`;

  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion
  });

  const res = await fetchImpl(GOOGLE_OAUTH_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString()
  });

  if (!res.ok) {
    throw new Error(`Google OAuth token exchange failed (${res.status})`);
  }
  const tokenJson = await res.json();
  if (!tokenJson.access_token) {
    throw new Error("Google OAuth response missing access_token");
  }
  const expiresIn = Number(tokenJson.expires_in) || 3600;
  oauthTokenCache.set(scopeKey, {
    accessToken: tokenJson.access_token,
    expiresAt: Date.now() + expiresIn * 1000
  });
  return tokenJson.access_token;
}

/**
 * Verifies a Stripe Webhook `Stripe-Signature` header using HMAC-SHA256 with
 * constant-time comparison and replay timestamp tolerance (default 300s).
 */
export function verifyStripeWebhookSignature(
  rawBodyBuffer,
  signatureHeader,
  webhookSecret,
  toleranceSeconds = 300,
  nowMs = Date.now()
) {
  if (!webhookSecret || !signatureHeader || !Buffer.isBuffer(rawBodyBuffer)) {
    return false;
  }

  const pairs = signatureHeader.split(",").map((part) => part.trim());
  let timestampStr = "";
  const signatures = [];
  for (const pair of pairs) {
    const eqIndex = pair.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = pair.slice(0, eqIndex);
    const val = pair.slice(eqIndex + 1);
    if (key === "t") timestampStr = val;
    if (key === "v1" && /^[a-f0-9]{64}$/i.test(val)) signatures.push(val.toLowerCase());
  }

  const timestampSec = Number.parseInt(timestampStr, 10);
  if (!Number.isFinite(timestampSec) || signatures.length === 0) {
    return false;
  }

  const nowSec = Math.floor(nowMs / 1000);
  if (Math.abs(nowSec - timestampSec) > toleranceSeconds) {
    return false;
  }

  const signedPayload = Buffer.concat([
    Buffer.from(`${timestampSec}.`, "utf8"),
    rawBodyBuffer
  ]);
  const expectedHex = crypto
    .createHmac("sha256", webhookSecret)
    .update(signedPayload)
    .digest("hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");

  return signatures.some((sigHex) => {
    const candidateBuf = Buffer.from(sigHex, "hex");
    return (
      candidateBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(candidateBuf, expectedBuf)
    );
  });
}

export function resetAuthCachesForTests() {
  jwksCache = { keys: new Map(), expiresAt: 0 };
  oauthTokenCache.clear();
}
