/**
 * Pure functions that turn raw feed JSON into Shoal's types.
 * Kept apart from the network code so they can be tested against recorded fixtures.
 */
import type {
  Announcements,
  Distribution,
  EquityFundamentals,
  EtfFundamentals,
  HistoryRange,
  MarketStatus,
  PriceHistory,
  Quote,
  SearchResult,
  SecurityKind,
} from "./types.js";
import { ShoalError } from "./http.js";

/* Raw shapes: only the fields Shoal reads. Every field is optional because the feed omits freely. */
export interface RawHeader {
  symbol?: string;
  displayName?: string;
  securityType?: number;
  sector?: string;
  industryGroup?: string;
  priceLast?: number;
  priceChange?: number;
  priceChangePercent?: number;
  priceBid?: number;
  priceAsk?: number;
  volume?: number;
  marketCap?: number;
  dateListed?: string;
}
export interface RawEtfHeader extends RawHeader {
  fundType?: string;
  netAssets?: number;
  trackingIndex?: string;
  premiumDiscountAverageOneMonthPercent?: number;
}
export interface RawEquityStats {
  priceClose?: number;
  priceDayHigh?: number;
  priceDayLow?: number;
  priceFiftyTwoWeekHigh?: number;
  priceFiftyTwoWeekLow?: number;
  volumeAverage?: number;
  dateExDate?: string;
  datePayDate?: string;
  dividend?: number;
  dividendCurrency?: string;
  frankingPercent?: number;
  earningsPerShare?: number;
  priceEarningsRatio?: number;
  currency?: string;
  numOfShares?: number;
  yieldAnnual?: number;
  incomeStatement?: Array<{ revenue?: number; netIncome?: number; period?: string; curCode?: string }>;
}
export interface RawEtfStats {
  shareInformation?: {
    priceClose?: number;
    priceDayHigh?: number;
    priceDayLow?: number;
    priceFiftyTwoWeekHigh?: number;
    priceFiftyTwoWeekLow?: number;
    volumeAverage?: number;
    nav?: number;
  };
  dividends?: {
    dateExDate?: string;
    datePayDate?: string;
    dividend?: number;
    frankingPercent?: number;
    yieldAnnualPercent?: number;
  };
  fundamentals?: {
    beta?: number;
    trackingError?: number;
    returnYearToDate?: number;
    managementFeePercent?: number;
  };
}
export interface RawAnnouncements {
  displayName?: string;
  items?: Array<{
    date?: string;
    headline?: string;
    announcementType?: string;
    isPriceSensitive?: boolean;
    fileSize?: string;
  }>;
}
export interface RawSearchItem extends RawHeader {
  priceChangeOneWeekPercent?: number;
}
export interface RawChart {
  chart?: {
    result?: Array<{
      timestamp?: number[];
      indicators?: { quote?: Array<{ close?: Array<number | null> }> };
    }> | null;
    error?: { description?: string } | null;
  };
}

const n = (v: number | undefined | null): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

/** Percentages and ratios to 3 decimal places. Agents pay per token; 3.160707737440411 says nothing 3.161 doesn't. */
const r = (v: number | undefined | null): number | null => {
  const x = n(v);
  // The feed uses ±99999.99 as a "not meaningful" placeholder (e.g. P/E for a company with no earnings).
  if (x != null && Math.abs(x) >= 99999) return null;
  return x == null ? null : Math.round(x * 1000) / 1000;
};

/** The feed's security type codes. 1 = ordinary shares, 7 = exchange-traded fund. */
export function kindOf(securityType: number | undefined): SecurityKind {
  if (securityType === 1) return "equity";
  if (securityType === 7) return "etf";
  return "other";
}

const TICKER = /^[A-Z0-9]{3,6}$/;

/** Accepts "cba", "CBA", "CBA.AX" or "ASX:CBA" and returns "CBA". */
export function normaliseTicker(input: string): string {
  const t = input.trim().toUpperCase().replace(/^ASX:/, "").replace(/\.AX$/, "");
  if (!TICKER.test(t)) {
    throw new ShoalError("INVALID_TICKER", `"${input}" is not an ASX code. Codes are 3–6 letters or digits, like CBA or VAS.`);
  }
  return t;
}

/** The feed shouts names in capitals. Title-case them, keeping short all-caps words (ETF, ASX). */
const ACRONYMS = new Set(["ETF", "ASX", "S&P", "AUD", "USD", "US", "UK", "NZ", "REIT", "ESG", "AI", "II", "III", "IV", "MSCI", "ANZ", "AMP", "IAG", "TPG", "REA", "NIB", "ASB"]);
const SMALL = new Set(["of", "and", "the", "for", "in", "on", "at", "to", "ex"]);

function tidyWord(w: string, first: boolean): string {
  const upper = w.toUpperCase();
  if (ACRONYMS.has(upper)) return upper;
  if (w === "ishares") return "iShares";
  // Vowel-less codes like BHP, CSL or QBE stay in capitals.
  if (/^[a-z&]{2,4}$/.test(w) && !/[aeiouy]/.test(w)) return upper;
  if (!first && SMALL.has(w)) return w;
  return w.charAt(0).toUpperCase() + w.slice(1);
}

/** The feed shouts names in capitals. Title-case them, keeping acronyms and codes. */
export function tidyName(raw: string | undefined): string {
  if (!raw) return "";
  return raw
    .replace(/\.$/, "")
    .toLowerCase()
    .split(" ")
    .map((word, i) =>
      word
        .split("-")
        .map((part, j) => tidyWord(part, i === 0 && j === 0))
        .join("-"),
    )
    .join(" ");
}

export function toQuote(
  header: RawHeader,
  stats: { close?: number; dayHigh?: number; dayLow?: number; high52?: number; low52?: number; avgVolume?: number },
  fetchedAt: Date,
): Quote {
  if (!header.symbol || typeof header.priceLast !== "number") {
    throw new ShoalError("NOT_FOUND", "The feed returned no price for this code.");
  }
  return {
    ticker: header.symbol,
    name: tidyName(header.displayName),
    kind: kindOf(header.securityType),
    sector: header.sector ?? null,
    industry: header.industryGroup ?? null,
    currency: "AUD",
    price: header.priceLast,
    change: r(header.priceChange) ?? 0,
    changePercent: r(header.priceChangePercent) ?? 0,
    bid: n(header.priceBid),
    ask: n(header.priceAsk),
    previousClose: n(stats.close),
    dayHigh: n(stats.dayHigh),
    dayLow: n(stats.dayLow),
    week52High: n(stats.high52),
    week52Low: n(stats.low52),
    volume: n(header.volume),
    averageVolume: stats.avgVolume != null ? Math.round(stats.avgVolume) : null,
    marketCap: n(header.marketCap),
    listedOn: header.dateListed ?? null,
    fetchedAt: fetchedAt.toISOString(),
  };
}

export function equityStatsForQuote(s: RawEquityStats) {
  return {
    close: s.priceClose,
    dayHigh: s.priceDayHigh,
    dayLow: s.priceDayLow,
    high52: s.priceFiftyTwoWeekHigh,
    low52: s.priceFiftyTwoWeekLow,
    avgVolume: s.volumeAverage,
  };
}

export function etfStatsForQuote(s: RawEtfStats) {
  const i = s.shareInformation ?? {};
  return {
    close: i.priceClose,
    dayHigh: i.priceDayHigh,
    dayLow: i.priceDayLow,
    high52: i.priceFiftyTwoWeekHigh,
    low52: i.priceFiftyTwoWeekLow,
    avgVolume: i.volumeAverage,
  };
}

function distribution(
  amount: number | undefined,
  currency: string,
  franking: number | undefined,
  exDate: string | undefined,
  payDate: string | undefined,
): Distribution | null {
  if (typeof amount !== "number" || amount <= 0) return null;
  return { amount, currency, frankingPercent: n(franking), exDate: exDate ?? null, payDate: payDate ?? null };
}

export function toEquityFundamentals(ticker: string, s: RawEquityStats): EquityFundamentals {
  return {
    kind: "equity",
    ticker,
    reportingCurrency: s.currency ?? "AUD",
    peRatio: r(s.priceEarningsRatio),
    earningsPerShare: r(s.earningsPerShare),
    dividendYieldPercent: r(s.yieldAnnual),
    lastDividend: distribution(s.dividend, s.dividendCurrency ?? "AUD", s.frankingPercent, s.dateExDate, s.datePayDate),
    sharesOutstanding: n(s.numOfShares),
    financials: (s.incomeStatement ?? [])
      .filter((r) => typeof r.revenue === "number" && typeof r.netIncome === "number" && r.period)
      .map((r) => ({ period: r.period!, revenue: r.revenue!, netIncome: r.netIncome!, currency: r.curCode ?? "AUD" })),
  };
}

export function toEtfFundamentals(ticker: string, header: RawEtfHeader, s: RawEtfStats): EtfFundamentals {
  const d = s.dividends ?? {};
  const f = s.fundamentals ?? {};
  return {
    kind: "etf",
    ticker,
    trackingIndex: header.trackingIndex && header.trackingIndex !== "N/A" ? header.trackingIndex : null,
    fundType: header.fundType ?? null,
    mer: n(f.managementFeePercent),
    netAssets: n(header.netAssets),
    nav: n(s.shareInformation?.nav),
    premiumDiscountPercent: r(header.premiumDiscountAverageOneMonthPercent),
    distributionYieldPercent: r(d.yieldAnnualPercent),
    lastDistribution: distribution(d.dividend, "AUD", d.frankingPercent, d.dateExDate, d.datePayDate),
    returnYearToDatePercent: r(f.returnYearToDate),
    trackingError: r(f.trackingError),
    beta: r(f.beta),
  };
}

export function announcementsUrl(ticker: string): string {
  return `https://www.asx.com.au/markets/trade-our-cash-market/announcements.${ticker.toLowerCase()}`;
}

export function toAnnouncements(ticker: string, raw: RawAnnouncements): Announcements {
  return {
    ticker,
    name: tidyName(raw.displayName),
    url: announcementsUrl(ticker),
    items: (raw.items ?? [])
      .filter((i) => i.date && i.headline)
      .map((i) => ({
        date: i.date!,
        headline: i.headline!,
        type: tidyName(i.announcementType),
        priceSensitive: i.isPriceSensitive === true,
        fileSize: i.fileSize ?? null,
      })),
  };
}

export function toSearchResults(items: RawSearchItem[]): SearchResult[] {
  return items
    .filter((i) => i.symbol)
    .map((i) => ({
      ticker: i.symbol!,
      name: tidyName(i.displayName),
      kind: kindOf(i.securityType),
      industry: i.industryGroup ?? null,
      price: n(i.priceLast),
      marketCap: n(i.marketCap) || null,
      weekChangePercent: r(i.priceChangeOneWeekPercent),
    }));
}

const sydneyDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" });

export function toPriceHistory(ticker: string, range: HistoryRange, raw: RawChart): PriceHistory {
  const result = raw.chart?.result?.[0];
  const stamps = result?.timestamp ?? [];
  const closes = result?.indicators?.quote?.[0]?.close ?? [];
  const points = stamps
    .map((t, i) => ({ date: sydneyDate.format(new Date(t * 1000)), close: closes[i] }))
    .filter((p): p is { date: string; close: number } => typeof p.close === "number")
    .map((p) => ({ date: p.date, close: Math.round(p.close * 1000) / 1000 }));

  if (points.length < 2) {
    throw new ShoalError("NOT_FOUND", `No price history for ${ticker} over ${range}.`);
  }
  const first = points[0]!.close;
  const last = points[points.length - 1]!.close;
  const closesOnly = points.map((p) => p.close);
  return {
    ticker,
    range,
    points,
    first,
    last,
    high: Math.max(...closesOnly),
    low: Math.min(...closesOnly),
    changePercent: Math.round(((last - first) / first) * 100 * 1000) / 1000,
  };
}

/**
 * ASX normal trading is 10:00–16:00 Sydney time on weekdays.
 * Public holidays are not modelled, so treat the answer as a guide on those days.
 */
export function marketStatus(now: Date = new Date()): MarketStatus {
  const parts = new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Sydney",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const weekday = get("weekday");
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute"));
  const mins = hour * 60 + minute;
  const weekend = weekday === "Sat" || weekday === "Sun";
  const open = !weekend && mins >= 10 * 60 && mins < 16 * 60;
  const sydneyTime = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  let label: string;
  if (open) label = "Market open";
  else if (!weekend && mins >= 7 * 60 && mins < 10 * 60) label = "Pre-open";
  else label = "Market closed";
  return { open, label, sydneyTime };
}
