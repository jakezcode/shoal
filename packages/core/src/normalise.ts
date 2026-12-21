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
export interface RawChartMeta {
  currency?: string;
  symbol?: string;
  exchangeName?: string;
  fullExchangeName?: string;
  instrumentType?: string;
  longName?: string;
  shortName?: string;
  regularMarketPrice?: number;
  chartPreviousClose?: number;
  previousClose?: number;
  regularMarketDayHigh?: number;
  regularMarketDayLow?: number;
  fiftyTwoWeekHigh?: number;
  fiftyTwoWeekLow?: number;
  regularMarketVolume?: number;
  regularMarketTime?: number;
  exchangeTimezoneName?: string;
}
export interface RawYahooSearch {
  quotes?: Array<{
    symbol?: string;
    shortname?: string;
    longname?: string;
    exchange?: string;
    quoteType?: string;
  }>;
}
export interface RawChart {
  chart?: {
    result?: Array<{
      meta?: RawChartMeta;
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

/**
 * Overseas markets Shoal can price (through Yahoo). The key is the suffix people write: AAPL.US, VOD.L, 7203.T.
 * Only prices and history come from overseas; fundamentals and announcements are ASX-only.
 */
export const MARKETS = {
  US: { yahoo: "", name: "US" },
  L: { yahoo: ".L", name: "London" },
  TO: { yahoo: ".TO", name: "Toronto" },
  NZ: { yahoo: ".NZ", name: "New Zealand" },
  HK: { yahoo: ".HK", name: "Hong Kong" },
  T: { yahoo: ".T", name: "Tokyo" },
  DE: { yahoo: ".DE", name: "Germany" },
  PA: { yahoo: ".PA", name: "Paris" },
  AS: { yahoo: ".AS", name: "Amsterdam" },
} as const;
export type MarketCode = keyof typeof MARKETS;

const OVERSEAS = new RegExp(`^([A-Z0-9][A-Z0-9.-]{0,9})\\.(${Object.keys(MARKETS).join("|")})$`);

/**
 * Accepts "cba", "CBA.AX" or "ASX:CBA" (→ "CBA"), and overseas codes with a market suffix:
 * "aapl.us", "NASDAQ:AAPL" (→ "AAPL.US"), "VOD.L", "7203.T". US share classes use a dash: "BRK-B.US".
 */
export function normaliseTicker(input: string): string {
  let t = input.trim().toUpperCase();
  const exch = t.match(/^(NASDAQ|NYSE|NYSEARCA|AMEX):(.+)$/);
  if (exch) t = `${exch[2]}.US`;
  const o = t.match(OVERSEAS);
  if (o) {
    const [, symbol, market] = o;
    // Yahoo writes US share classes with a dash (BRK-B), so accept BRK.B and store the dash form.
    return `${market === "US" ? symbol!.replace(/\./g, "-") : symbol}.${market}`;
  }
  t = t.replace(/^ASX:/, "").replace(/\.AX$/, "");
  if (!TICKER.test(t)) {
    throw new ShoalError(
      "INVALID_TICKER",
      `"${input}" is not a code Shoal knows. ASX codes are 3–6 letters or digits, like CBA or VAS. Overseas shares need a market suffix, like AAPL.US, VOD.L or 7203.T.`,
    );
  }
  return t;
}

/** The overseas market of a normalised code, or null for the ASX. */
export function overseasMarket(ticker: string): MarketCode | null {
  const m = ticker.match(OVERSEAS);
  return m ? (m[2] as MarketCode) : null;
}

/** The symbol Yahoo uses for a normalised Shoal code. */
export function yahooSymbol(ticker: string): string {
  if (ticker.startsWith("^")) return ticker;
  const market = overseasMarket(ticker);
  if (!market) return `${ticker}.AX`;
  return ticker.slice(0, -(market.length + 1)) + MARKETS[market].yahoo;
}

/** Some markets quote in minor units (London in pence). Convert to the major currency so prices compare. */
const MINOR_UNITS: Record<string, [string, number]> = { GBp: ["GBP", 100], GBX: ["GBP", 100], ZAc: ["ZAR", 100], ILA: ["ILS", 100] };
export function currencyOf(raw: string | undefined): { currency: string; divisor: number } {
  const minor = raw ? MINOR_UNITS[raw] : undefined;
  return minor ? { currency: minor[0], divisor: minor[1] } : { currency: raw?.toUpperCase() || "AUD", divisor: 1 };
}

const px = (v: number | undefined | null, divisor: number): number | null => {
  const x = n(v);
  return x == null ? null : Math.round((x / divisor) * 10000) / 10000;
};

function yahooKind(t: string | undefined): SecurityKind {
  if (t === "EQUITY") return "equity";
  if (t === "ETF") return "etf";
  return "other";
}

/** An overseas quote from Yahoo's chart metadata (requested with range=1d, so chartPreviousClose is yesterday's close). */
export function toOverseasQuote(ticker: string, raw: RawChart, audPerUnit: number | null, fetchedAt: Date): Quote {
  const meta = raw.chart?.result?.[0]?.meta;
  if (!meta || typeof meta.regularMarketPrice !== "number") {
    throw new ShoalError("NOT_FOUND", `No price for ${ticker}. Check the code and market suffix.`);
  }
  const { currency, divisor } = currencyOf(meta.currency);
  const price = px(meta.regularMarketPrice, divisor)!;
  const prev = px(meta.chartPreviousClose ?? meta.previousClose, divisor);
  const change = prev != null ? price - prev : 0;
  return {
    ticker,
    name: meta.longName || meta.shortName?.trim() || ticker,
    kind: yahooKind(meta.instrumentType),
    sector: null,
    industry: null,
    market: meta.fullExchangeName ?? meta.exchangeName ?? MARKETS[overseasMarket(ticker) ?? "US"].name,
    currency,
    price,
    priceAud: audPerUnit != null ? Math.round(price * audPerUnit * 100) / 100 : null,
    change: Math.round(change * 10000) / 10000,
    changePercent: prev ? (r((change / prev) * 100) ?? 0) : 0,
    bid: null,
    ask: null,
    previousClose: prev,
    dayHigh: px(meta.regularMarketDayHigh, divisor),
    dayLow: px(meta.regularMarketDayLow, divisor),
    week52High: px(meta.fiftyTwoWeekHigh, divisor),
    week52Low: px(meta.fiftyTwoWeekLow, divisor),
    volume: n(meta.regularMarketVolume),
    averageVolume: null,
    marketCap: null,
    listedOn: null,
    lastTradeAt: meta.regularMarketTime ? new Date(meta.regularMarketTime * 1000).toISOString() : null,
    fetchedAt: fetchedAt.toISOString(),
  };
}

/** US exchange codes in Yahoo's search results. Other markets are recognised by their symbol suffix. */
const YAHOO_US = new Set(["NMS", "NGM", "NCM", "NYQ", "ASE", "PCX", "BTS", "NAS"]);

export function toOverseasSearchResults(raw: RawYahooSearch): SearchResult[] {
  const out: SearchResult[] = [];
  for (const q of raw.quotes ?? []) {
    if (!q.symbol || (q.quoteType !== "EQUITY" && q.quoteType !== "ETF")) continue;
    let ticker: string | null = null;
    let market: MarketCode | null = null;
    if (!q.symbol.includes(".") && q.exchange && YAHOO_US.has(q.exchange)) {
      ticker = `${q.symbol}.US`;
      market = "US";
    } else {
      for (const [code, m] of Object.entries(MARKETS)) {
        if (m.yahoo && q.symbol.endsWith(m.yahoo)) {
          ticker = q.symbol.slice(0, -m.yahoo.length) + "." + code;
          market = code as MarketCode;
          break;
        }
      }
    }
    if (!ticker || !market) continue; // .AX and unsupported markets
    out.push({
      ticker,
      market: MARKETS[market].name,
      name: q.longname || q.shortname?.trim() || q.symbol,
      kind: yahooKind(q.quoteType),
      industry: null,
      price: null,
      marketCap: null,
      weekChangePercent: null,
    });
  }
  return out;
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
    market: "ASX",
    currency: "AUD",
    // The feed sometimes sends float noise (159.39000000000001).
    price: px(header.priceLast, 1)!,
    priceAud: px(header.priceLast, 1),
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
    lastTradeAt: null,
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
      market: "ASX",
      name: tidyName(i.displayName),
      kind: kindOf(i.securityType),
      industry: i.industryGroup ?? null,
      price: n(i.priceLast),
      marketCap: n(i.marketCap) || null,
      weekChangePercent: r(i.priceChangeOneWeekPercent),
    }));
}

export function toPriceHistory(ticker: string, range: HistoryRange, raw: RawChart): PriceHistory {
  const result = raw.chart?.result?.[0];
  const stamps = result?.timestamp ?? [];
  const closes = result?.indicators?.quote?.[0]?.close ?? [];
  const { currency, divisor } = currencyOf(result?.meta?.currency);
  // Date each close in its own market's time zone: a New York close lands on the next Sydney morning.
  let fmt: Intl.DateTimeFormat;
  try {
    fmt = new Intl.DateTimeFormat("en-CA", { timeZone: result?.meta?.exchangeTimezoneName ?? "Australia/Sydney" });
  } catch {
    fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" });
  }
  const points = stamps
    .map((t, i) => ({ date: fmt.format(new Date(t * 1000)), close: closes[i] }))
    .filter((p): p is { date: string; close: number } => typeof p.close === "number")
    .map((p) => ({ date: p.date, close: Math.round((p.close / divisor) * 1000) / 1000 }));

  if (points.length < 2) {
    throw new ShoalError("NOT_FOUND", `No price history for ${ticker} over ${range}.`);
  }
  const first = points[0]!.close;
  const last = points[points.length - 1]!.close;
  const closesOnly = points.map((p) => p.close);
  return {
    ticker,
    currency,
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
