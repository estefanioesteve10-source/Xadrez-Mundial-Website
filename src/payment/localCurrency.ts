import { CoinExchangeRates, DEFAULT_COIN_EXCHANGE_RATES } from './coinRatesBridge';

export interface LocalCurrencyInfo {
  code: string;
  symbol: string;
  /** Approximate units per 1 EUR */
  ratePerEur: number;
  decimals: number;
  suffix?: boolean;
}

const CURRENCIES: Record<string, LocalCurrencyInfo> = {
  EUR: { code: 'EUR', symbol: '€', ratePerEur: 1, decimals: 2 },
  AOA: { code: 'AOA', symbol: 'Kz', ratePerEur: 1000, decimals: 0, suffix: true },
  BRL: { code: 'BRL', symbol: 'R$', ratePerEur: 6.1, decimals: 2 },
  USD: { code: 'USD', symbol: '$', ratePerEur: 1.08, decimals: 2 },
  GBP: { code: 'GBP', symbol: '£', ratePerEur: 0.85, decimals: 2 },
  MZN: { code: 'MZN', symbol: 'MT', ratePerEur: 69, decimals: 0, suffix: true },
  CVE: { code: 'CVE', symbol: 'CVE', ratePerEur: 110.27, decimals: 0, suffix: true },
  XOF: { code: 'XOF', symbol: 'CFA', ratePerEur: 655.96, decimals: 0, suffix: true },
  XAF: { code: 'XAF', symbol: 'FCFA', ratePerEur: 655.96, decimals: 0, suffix: true },
  STN: { code: 'STN', symbol: 'Db', ratePerEur: 24.5, decimals: 0, suffix: true },
  ARS: { code: 'ARS', symbol: 'ARS$', ratePerEur: 1100, decimals: 0 },
  UYU: { code: 'UYU', symbol: '$U', ratePerEur: 45, decimals: 0 },
  PYG: { code: 'PYG', symbol: '₲', ratePerEur: 8500, decimals: 0 },
  CLP: { code: 'CLP', symbol: 'CLP$', ratePerEur: 1050, decimals: 0 },
  COP: { code: 'COP', symbol: 'COP$', ratePerEur: 4600, decimals: 0 },
  PEN: { code: 'PEN', symbol: 'S/', ratePerEur: 4.05, decimals: 2 },
  MXN: { code: 'MXN', symbol: 'MX$', ratePerEur: 21.5, decimals: 2 },
  CAD: { code: 'CAD', symbol: 'C$', ratePerEur: 1.52, decimals: 2 },
  CHF: { code: 'CHF', symbol: 'CHF ', ratePerEur: 0.94, decimals: 2 },
  SEK: { code: 'SEK', symbol: 'kr', ratePerEur: 11.4, decimals: 0, suffix: true },
  NOK: { code: 'NOK', symbol: 'kr', ratePerEur: 11.7, decimals: 0, suffix: true },
  DKK: { code: 'DKK', symbol: 'kr', ratePerEur: 7.46, decimals: 2, suffix: true },
  PLN: { code: 'PLN', symbol: 'zł', ratePerEur: 4.3, decimals: 2, suffix: true },
  CZK: { code: 'CZK', symbol: 'Kč', ratePerEur: 25.2, decimals: 0, suffix: true },
  HUF: { code: 'HUF', symbol: 'Ft', ratePerEur: 405, decimals: 0, suffix: true },
  RON: { code: 'RON', symbol: 'lei', ratePerEur: 4.97, decimals: 2, suffix: true },
  TRY: { code: 'TRY', symbol: '₺', ratePerEur: 38, decimals: 0 },
  UAH: { code: 'UAH', symbol: '₴', ratePerEur: 45, decimals: 0 },
  RUB: { code: 'RUB', symbol: '₽', ratePerEur: 105, decimals: 0, suffix: true },
  INR: { code: 'INR', symbol: '₹', ratePerEur: 92, decimals: 0 },
  CNY: { code: 'CNY', symbol: '¥', ratePerEur: 7.85, decimals: 2 },
  JPY: { code: 'JPY', symbol: '¥', ratePerEur: 165, decimals: 0 },
  KRW: { code: 'KRW', symbol: '₩', ratePerEur: 1520, decimals: 0 },
  AUD: { code: 'AUD', symbol: 'A$', ratePerEur: 1.68, decimals: 2 },
  NZD: { code: 'NZD', symbol: 'NZ$', ratePerEur: 1.84, decimals: 2 },
  ZAR: { code: 'ZAR', symbol: 'R ', ratePerEur: 19.6, decimals: 2 },
  NGN: { code: 'NGN', symbol: '₦', ratePerEur: 1750, decimals: 0 },
  EGP: { code: 'EGP', symbol: 'E£', ratePerEur: 54, decimals: 0 },
  MAD: { code: 'MAD', symbol: 'MAD', ratePerEur: 10.7, decimals: 0, suffix: true },
  DZD: { code: 'DZD', symbol: 'DA', ratePerEur: 145, decimals: 0, suffix: true },
  TND: { code: 'TND', symbol: 'DT', ratePerEur: 3.38, decimals: 2, suffix: true },
  GHS: { code: 'GHS', symbol: '₵', ratePerEur: 16.5, decimals: 2 },
  KES: { code: 'KES', symbol: 'KSh ', ratePerEur: 140, decimals: 0 },
  AED: { code: 'AED', symbol: 'AED ', ratePerEur: 3.97, decimals: 2 },
  SAR: { code: 'SAR', symbol: 'SAR ', ratePerEur: 4.05, decimals: 2 },
  ILS: { code: 'ILS', symbol: '₪', ratePerEur: 4.0, decimals: 2 },
  IDR: { code: 'IDR', symbol: 'Rp', ratePerEur: 17200, decimals: 0 },
  PHP: { code: 'PHP', symbol: '₱', ratePerEur: 63, decimals: 0 },
  THB: { code: 'THB', symbol: '฿', ratePerEur: 37, decimals: 0 },
  VND: { code: 'VND', symbol: '₫', ratePerEur: 27500, decimals: 0, suffix: true },
  MYR: { code: 'MYR', symbol: 'RM', ratePerEur: 4.8, decimals: 2 },
  SGD: { code: 'SGD', symbol: 'S$', ratePerEur: 1.45, decimals: 2 },
  PKR: { code: 'PKR', symbol: 'Rs ', ratePerEur: 300, decimals: 0 },
  BDT: { code: 'BDT', symbol: '৳', ratePerEur: 130, decimals: 0 },
  BOB: { code: 'BOB', symbol: 'Bs ', ratePerEur: 7.45, decimals: 2 },
  VES: { code: 'VES', symbol: 'Bs.S ', ratePerEur: 50, decimals: 2 },
  CRC: { code: 'CRC', symbol: '₡', ratePerEur: 550, decimals: 0 },
  DOP: { code: 'DOP', symbol: 'RD$', ratePerEur: 65, decimals: 0 },
  CUP: { code: 'CUP', symbol: 'CUP$', ratePerEur: 26, decimals: 0 },
  ISK: { code: 'ISK', symbol: 'kr', ratePerEur: 150, decimals: 0, suffix: true },
  RSD: { code: 'RSD', symbol: 'RSD', ratePerEur: 117, decimals: 0, suffix: true },
  BGN: { code: 'BGN', symbol: 'лв', ratePerEur: 1.96, decimals: 2, suffix: true },
  UZS: { code: 'UZS', symbol: 'soʻm', ratePerEur: 13800, decimals: 0, suffix: true },
  KZT: { code: 'KZT', symbol: '₸', ratePerEur: 540, decimals: 0 },
  AMD: { code: 'AMD', symbol: '֏', ratePerEur: 425, decimals: 0 },
  AZN: { code: 'AZN', symbol: '₼', ratePerEur: 1.84, decimals: 2 },
  GEL: { code: 'GEL', symbol: '₾', ratePerEur: 2.95, decimals: 2 },
};

const COUNTRY_TO_CURRENCY: Record<string, string> = {
  // CPLP & Africa
  AO: 'AOA',
  BR: 'BRL',
  PT: 'EUR',
  MZ: 'MZN',
  CV: 'CVE',
  GW: 'XOF',
  ST: 'STN',
  TL: 'USD',
  ZA: 'ZAR',
  NG: 'NGN',
  EG: 'EGP',
  MA: 'MAD',
  DZ: 'DZD',
  TN: 'TND',
  SN: 'XOF',
  CI: 'XOF',
  CM: 'XAF',
  GH: 'GHS',
  KE: 'KES',
  // Eurozone
  ES: 'EUR',
  FR: 'EUR',
  DE: 'EUR',
  IT: 'EUR',
  NL: 'EUR',
  BE: 'EUR',
  AT: 'EUR',
  FI: 'EUR',
  GR: 'EUR',
  IE: 'EUR',
  HR: 'EUR',
  SK: 'EUR',
  SI: 'EUR',
  LT: 'EUR',
  LV: 'EUR',
  EE: 'EUR',
  // Other Europe
  GB: 'GBP',
  CH: 'CHF',
  SE: 'SEK',
  NO: 'NOK',
  DK: 'DKK',
  PL: 'PLN',
  CZ: 'CZK',
  HU: 'HUF',
  RO: 'RON',
  TR: 'TRY',
  UA: 'UAH',
  RU: 'RUB',
  IS: 'ISK',
  RS: 'RSD',
  BG: 'BGN',
  // Americas
  US: 'USD',
  EC: 'USD',
  PA: 'USD',
  AR: 'ARS',
  UY: 'UYU',
  PY: 'PYG',
  CL: 'CLP',
  CO: 'COP',
  PE: 'PEN',
  VE: 'VES',
  BO: 'BOB',
  MX: 'MXN',
  CA: 'CAD',
  CU: 'CUP',
  DO: 'DOP',
  CR: 'CRC',
  // Asia & Oceania
  IN: 'INR',
  CN: 'CNY',
  JP: 'JPY',
  KR: 'KRW',
  AU: 'AUD',
  NZ: 'NZD',
  AE: 'AED',
  SA: 'SAR',
  IL: 'ILS',
  ID: 'IDR',
  PH: 'PHP',
  TH: 'THB',
  VN: 'VND',
  MY: 'MYR',
  SG: 'SGD',
  PK: 'PKR',
  BD: 'BDT',
  UZ: 'UZS',
  KZ: 'KZT',
  AM: 'AMD',
  AZ: 'AZN',
  GE: 'GEL',
};

export interface MarketFxPerEur {
  USD: number;
  BRL: number;
  AOA: number;
}

export const DEFAULT_MARKET_FX_PER_EUR: MarketFxPerEur = {
  USD: 1.08,
  BRL: 6.1,
  AOA: 1000,
};

/** Arena Coins NEVER have decimal places — always rounded down (por defeito). */
export function floorCoins(val: number): number {
  const safe = Number.isFinite(val) ? val : 1;
  return Math.max(1, Math.floor(safe));
}

/**
 * User payment rounding rule for integer amounts:
 * - Fractional part > 0.5 -> rounds UP (por excesso)
 * - Fractional part <= 0.5 -> rounds DOWN (por defeito)
 */
export function roundUserPayment(val: number): number {
  const safe = Math.max(0, Number.isFinite(val) ? val : 0);
  const intPart = Math.floor(safe);
  const frac = safe - intPart;
  return frac > 0.5 ? intPart + 1 : intPart;
}

/**
 * Given a new coin rate edited for ANY of the 4 currencies (EUR, USD, BRL, or 1000 AOA),
 * proportionally computes all 4 integer coin rates (always floored, zero decimals).
 */
export function syncCoinRatesFromCurrency(
  editedCurrency: 'EUR' | 'USD' | 'BRL' | 'AOA1K',
  newValue: number,
  fx: MarketFxPerEur = DEFAULT_MARKET_FX_PER_EUR
): CoinExchangeRates {
  const v = floorCoins(newValue);
  const aoaPer1k = Math.max(0.01, fx.AOA / 1000);

  let coinsPerEur = v;
  if (editedCurrency === 'USD') {
    coinsPerEur = v * fx.USD;
  } else if (editedCurrency === 'BRL') {
    coinsPerEur = v * fx.BRL;
  } else if (editedCurrency === 'AOA1K') {
    coinsPerEur = v * aoaPer1k;
  }

  return {
    coinsPerEur: editedCurrency === 'EUR' ? v : floorCoins(coinsPerEur),
    coinsPerUsd: editedCurrency === 'USD' ? v : floorCoins(coinsPerEur / fx.USD),
    coinsPerBrl: editedCurrency === 'BRL' ? v : floorCoins(coinsPerEur / fx.BRL),
    coinsPer1000Aoa: editedCurrency === 'AOA1K' ? v : floorCoins(coinsPerEur / aoaPer1k),
  };
}

/**
 * Fetches live reference FX rates (1 EUR -> USD, BRL, AOA) from an open public endpoint.
 * Falls back safely to DEFAULT_MARKET_FX_PER_EUR if offline or blocked.
 */
export async function fetchLiveMarketFxPerEur(): Promise<{
  fx: MarketFxPerEur;
  live: boolean;
}> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 6000);
    const res = await fetch('https://open.er-api.com/v6/latest/EUR', {
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const r = data?.rates;
    const usd = Number(r?.USD);
    const brl = Number(r?.BRL);
    const aoa = Number(r?.AOA);
    if (usd > 0 && brl > 0 && aoa > 0) {
      return {
        fx: {
          USD: Math.round(usd * 100) / 100,
          BRL: Math.round(brl * 100) / 100,
          AOA: Math.round(aoa),
        },
        live: true,
      };
    }
  } catch {
    // fallback below
  }
  return { fx: { ...DEFAULT_MARKET_FX_PER_EUR }, live: false };
}

let activeCoinRates: CoinExchangeRates = { ...DEFAULT_COIN_EXCHANGE_RATES };

export function getCoinExchangeRates(): CoinExchangeRates {
  return { ...activeCoinRates };
}

export function setDynamicCoinExchangeRates(rates: CoinExchangeRates): void {
  const eur = floorCoins(rates.coinsPerEur || DEFAULT_COIN_EXCHANGE_RATES.coinsPerEur);
  const usd = floorCoins(rates.coinsPerUsd || DEFAULT_COIN_EXCHANGE_RATES.coinsPerUsd);
  const brl = floorCoins(rates.coinsPerBrl || DEFAULT_COIN_EXCHANGE_RATES.coinsPerBrl);
  const aoa1k = floorCoins(rates.coinsPer1000Aoa || DEFAULT_COIN_EXCHANGE_RATES.coinsPer1000Aoa);
  activeCoinRates = {
    coinsPerEur: eur,
    coinsPerUsd: usd,
    coinsPerBrl: brl,
    coinsPer1000Aoa: aoa1k,
  };
  // Keep EUR / USD / BRL / AOA live FX rates synchronized with the Admin's official coin rates
  CURRENCIES.EUR.ratePerEur = 1;
  CURRENCIES.USD.ratePerEur = eur / usd;
  CURRENCIES.BRL.ratePerEur = eur / brl;
  CURRENCIES.AOA.ratePerEur = (eur / aoa1k) * 1000;
}

export function getLocalCurrencyForCountry(countryCode?: string | null): LocalCurrencyInfo {
  const cc = (countryCode || '').trim().toUpperCase();
  const curCode = COUNTRY_TO_CURRENCY[cc] || 'USD';
  return CURRENCIES[curCode] || CURRENCIES.USD;
}

export function getCurrencyInfo(currencyCode: string): LocalCurrencyInfo {
  const code = (currencyCode || 'EUR').trim().toUpperCase();
  return CURRENCIES[code] || CURRENCIES.EUR;
}

export function convertCurrencyAmount(
  amount: number,
  fromCurrency: string,
  toCurrency: string
): number {
  const cleanAmount = Number.isFinite(amount) ? amount : 0;
  const from = getCurrencyInfo(fromCurrency);
  const to = getCurrencyInfo(toCurrency);
  if (from.code === to.code) return cleanAmount;
  const inEur = cleanAmount / from.ratePerEur;
  return inEur * to.ratePerEur;
}

export function formatCurrencyByInfo(amount: number, info: LocalCurrencyInfo): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const rounded =
    info.decimals === 0 ? roundUserPayment(safe) : Math.round(safe * 100) / 100;
  const formatted = rounded.toLocaleString('pt-PT', {
    minimumFractionDigits: info.decimals,
    maximumFractionDigits: info.decimals,
  });
  return info.suffix ? `${formatted} ${info.symbol}` : `${info.symbol}${formatted}`;
}

/**
 * Formats any stored monetary amount into the logged-in user's local currency based on their countryCode.
 * Keeps 'FICHAS' untouched as Arena coins.
 */
export function formatAmountForUser(
  amount: number,
  sourceCurrency: string,
  userCountryCode?: string | null
): string {
  const src = (sourceCurrency || 'EUR').trim().toUpperCase();
  if (src === 'FICHAS') {
    return `${Math.round(amount).toLocaleString('pt-PT')} Moedas`;
  }
  if (!userCountryCode) {
    return formatCurrencyByInfo(amount, getCurrencyInfo(src));
  }
  const target = getLocalCurrencyForCountry(userCountryCode);
  const converted = convertCurrencyAmount(amount, src, target.code);
  return formatCurrencyByInfo(converted, target);
}

/**
 * Returns local formatted string plus an optional settlement note when Stripe settles in EUR/USD/BRL
 * and the user's local currency differs (e.g., AOA -> EUR on Stripe).
 */
export function formatAmountWithSettlementNote(
  amount: number,
  sourceCurrency: string,
  userCountryCode?: string | null
): { localText: string; originalText: string; isConverted: boolean; localCode: string } {
  const src = (sourceCurrency || 'EUR').trim().toUpperCase();
  const srcInfo = getCurrencyInfo(src);
  const target = userCountryCode ? getLocalCurrencyForCountry(userCountryCode) : srcInfo;
  const originalText = formatCurrencyByInfo(amount, srcInfo);
  if (src === 'FICHAS' || srcInfo.code === target.code) {
    return {
      localText: src === 'FICHAS' ? `${Math.round(amount).toLocaleString('pt-PT')} Moedas` : originalText,
      originalText,
      isConverted: false,
      localCode: target.code,
    };
  }
  const converted = convertCurrencyAmount(amount, src, target.code);
  return {
    localText: formatCurrencyByInfo(converted, target),
    originalText,
    isConverted: true,
    localCode: target.code,
  };
}

export const SUBSCRIPTION_BONUS_PERCENT: Record<'BRONZE' | 'PRATA' | 'OURO', number> = {
  BRONZE: 10,
  PRATA: 20,
  OURO: 30,
};

/**
 * Computes the monthly Arena Coins granted by a VIP Club subscription plan
 * directly from the Admin's official EUR coin exchange rate + subscription bonus %
 * (always rounded down / integer via floorCoins).
 */
export function computeClubPlanMonthlyCoins(
  priceEur: number,
  plan: 'BRONZE' | 'PRATA' | 'OURO',
  coinsPerEur?: number
): { baseCoins: number; bonusPercent: number; bonusCoins: number; totalCoins: number } {
  const rate = floorCoins(coinsPerEur ?? activeCoinRates.coinsPerEur);
  const cleanPrice = Math.max(1, Number(priceEur) || 1);
  const bonusPercent = SUBSCRIPTION_BONUS_PERCENT[plan];
  const baseCoins = floorCoins(cleanPrice * rate);
  const bonusCoins = Math.max(0, Math.floor((baseCoins * bonusPercent) / 100));
  const totalCoins = Math.max(50, Math.min(100000, baseCoins + bonusCoins));
  return { baseCoins, bonusPercent, bonusCoins, totalCoins };
}

/**
 * Computes the exact integer Arena Coins equivalent when the user is paying a league entry:
 * uses user-payment rounding (> 0.5 rounds up / por excesso; <= 0.5 rounds down / por defeito).
 */
export function computeEntryCoinsEquivalent(
  entryFeeAmount: number,
  entryFeeCurrency: string,
  _coinsPerEur?: number
): number {
  if (!entryFeeAmount || entryFeeAmount <= 0) return 0;
  const cur = (entryFeeCurrency || 'EUR').trim().toUpperCase();
  if (cur === 'EUR') return Math.max(10, roundUserPayment(entryFeeAmount * activeCoinRates.coinsPerEur));
  if (cur === 'USD') return Math.max(10, roundUserPayment(entryFeeAmount * activeCoinRates.coinsPerUsd));
  if (cur === 'BRL') return Math.max(10, roundUserPayment(entryFeeAmount * activeCoinRates.coinsPerBrl));
  if (cur === 'AOA') {
    return Math.max(10, roundUserPayment((entryFeeAmount / 1000) * activeCoinRates.coinsPer1000Aoa));
  }
  const inEur = convertCurrencyAmount(entryFeeAmount, cur, 'EUR');
  return Math.max(10, roundUserPayment(inEur * activeCoinRates.coinsPerEur));
}
