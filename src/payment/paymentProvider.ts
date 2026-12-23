import { getFreshFirebaseIdToken } from '../firebase/config';

export interface StripeCheckoutParams {
  userId: string;
  competitionId: string;
  competitionTitle: string;
  amount: number; // Integer fiat units (e.g., 10 for 10 EUR)
  currency: 'EUR' | 'BRL' | 'USD';
  countryCode: string;
  paymentMethod: string;
  referenceCode: string;
}

export interface StripeCheckoutSessionResponse {
  sessionId: string;
  checkoutUrl?: string;
  clientSecret?: string;
  uiMode?: 'embedded' | 'hosted';
  status: 'PENDING_BACKEND_VALIDATION';
}

export interface StripeVerifySessionResponse {
  paid: boolean;
  status: 'APPROVED' | 'REJECTED' | 'PENDING_BACKEND_VALIDATION';
  paymentStatus: string;
  sessionStatus: string;
  message: string;
}

export function getPaymentBackendUrl(): string {
  const raw = (import.meta.env.VITE_PAYMENT_BACKEND_URL || '').trim();
  return raw
    .replace(/\/payments\/stripe\/webhook\/?$/i, '')
    .replace(/\/+$/, '');
}

export function getStripePublishableKey(): string {
  const raw = (import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY || '').trim();
  return raw.startsWith('pk_') ? raw : '';
}

function getEffectivePaymentApiBase(): string {
  const configured = getPaymentBackendUrl();
  if (!configured) return '';
  // In local Vite dev, route via same-origin Vite proxy (/payments -> Cloud Run)
  // so browser CORS preflights on localhost don't fail if ALLOWED_ORIGIN isn't set to localhost.
  if (import.meta.env.DEV) return '';
  return configured;
}

export function generatePaymentReferenceCode(prefix = 'CHESS'): string {
  const year = new Date().getUTCFullYear();
  const rnd = Math.floor(1000 + Math.random() * 9000);
  const tail = Math.floor(10 + Math.random() * 90);
  return `${prefix}-${year}-${rnd}${tail}`;
}

export function isSafeExternalHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    const host = parsed.hostname.toLowerCase();
    const isPrivate =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('172.16.');
    return parsed.protocol === 'https:' && Boolean(host) && !isPrivate;
  } catch {
    return false;
  }
}

async function fetchWithBearerRetry(url: string, body: unknown): Promise<Response> {
  let token = await getFreshFirebaseIdToken(false);
  let res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });

  if (res.status === 401) {
    token = await getFreshFirebaseIdToken(true);
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });
  }
  return res;
}

export async function createStripeCheckoutSession(
  params: StripeCheckoutParams
): Promise<StripeCheckoutSessionResponse> {
  const backendUrl = getPaymentBackendUrl();
  if (!backendUrl) {
    throw new Error(
      'Servidor de pagamentos Stripe (VITE_PAYMENT_BACKEND_URL) não configurado neste ambiente.'
    );
  }
  const apiBase = getEffectivePaymentApiBase();
  const preferEmbedded = Boolean(getStripePublishableKey());

  const res = await fetchWithBearerRetry(`${apiBase}/payments/stripe/checkout-session`, {
    userId: params.userId,
    competitionId: params.competitionId,
    competitionTitle: params.competitionTitle.slice(0, 120),
    amount: Math.max(1, Math.round(params.amount)),
    currency: params.currency,
    countryCode: params.countryCode.toUpperCase() || 'GLOBAL',
    paymentMethod: params.paymentMethod,
    referenceCode: params.referenceCode,
    uiMode: preferEmbedded ? 'embedded' : 'hosted',
  });

  const data = await res.json().catch(() => ({}));
  const hasEmbedded = Boolean(data?.clientSecret && data?.sessionId);
  const hasHosted = Boolean(data?.checkoutUrl && data?.sessionId);

  if (!res.ok || (!hasEmbedded && !hasHosted)) {
    throw new Error(
      data?.error ||
        (res.status === 503
          ? 'Stripe ainda não configurado no servidor de pagamentos.'
          : `Erro ao criar sessão Stripe (HTTP ${res.status}).`)
    );
  }

  if (hasEmbedded) {
    return {
      sessionId: data.sessionId,
      clientSecret: String(data.clientSecret),
      checkoutUrl: '',
      uiMode: 'embedded',
      status: data.status || 'PENDING_BACKEND_VALIDATION',
    };
  }

  if (!isSafeExternalHttpsUrl(data.checkoutUrl)) {
    throw new Error('URL de checkout Stripe inválida ou insegura.');
  }

  return {
    sessionId: data.sessionId,
    checkoutUrl: data.checkoutUrl,
    uiMode: 'hosted',
    status: data.status || 'PENDING_BACKEND_VALIDATION',
  };
}

export async function verifyStripeCheckoutSession(params: {
  userId: string;
  sessionId: string;
  referenceCode: string;
  cancelIfUnpaid?: boolean;
}): Promise<StripeVerifySessionResponse> {
  const backendUrl = getPaymentBackendUrl();
  if (!backendUrl) {
    throw new Error('Servidor de pagamentos Stripe (VITE_PAYMENT_BACKEND_URL) não configurado.');
  }
  const apiBase = getEffectivePaymentApiBase();

  const res = await fetchWithBearerRetry(`${apiBase}/payments/stripe/verify-session`, {
    userId: params.userId,
    sessionId: params.sessionId,
    referenceCode: params.referenceCode,
    cancelIfUnpaid: Boolean(params.cancelIfUnpaid),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(
      data?.error || `Falha ao verificar sessão Stripe (HTTP ${res.status}).`
    ) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  return {
    paid: Boolean(data.paid),
    status: data.status || 'PENDING_BACKEND_VALIDATION',
    paymentStatus: data.paymentStatus || 'unpaid',
    sessionStatus: data.sessionStatus || 'open',
    message: data.message || '',
  };
}

export function resolveStripeCurrencyForCountry(countryCode: string): 'EUR' | 'BRL' | 'USD' {
  const cc = countryCode.trim().toUpperCase();
  if (cc === 'BR') return 'BRL';
  if (cc === 'US') return 'USD';
  return 'EUR';
}

export function formatFiatAmount(amount: number, currency: string): string {
  const cur = currency.toUpperCase();
  if (cur === 'AOA') return `${amount.toLocaleString('pt-PT')} Kz`;
  if (cur === 'BRL') return `R$ ${amount.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (cur === 'USD') return `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return `€${amount.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
