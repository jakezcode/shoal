/** The kinds of security Shoal can describe. The feed has more codes; anything else is "other". */
export type SecurityKind = "equity" | "etf" | "other";

export interface SearchResult {
  ticker: string;
  /** "ASX", or the overseas market, e.g. "US", "London". */
  market: string;
  name: string;
  kind: SecurityKind;
  industry: string | null;
  price: number | null;
  marketCap: number | null;
  weekChangePercent: number | null;
}

export interface Quote {
  ticker: string;
  name: string;
  kind: SecurityKind;
  sector: string | null;
  industry: string | null;
  /** "ASX" or the overseas exchange, e.g. "NasdaqGS", "LSE". */
  market: string;
  /** The currency the price is in. AUD on the ASX; overseas, the market's own (pence are converted to pounds). */
  currency: string;
  price: number;
  /** The price in Australian dollars at the latest exchange rate. Same as price on the ASX; null if no rate was found. */
  priceAud: number | null;
  change: number;
  changePercent: number;
  bid: number | null;
  ask: number | null;
  previousClose: number | null;
  dayHigh: number | null;
  dayLow: number | null;
  week52High: number | null;
  week52Low: number | null;
  volume: number | null;
  averageVolume: number | null;
  marketCap: number | null;
  listedOn: string | null;
  /** ISO time of the last trade, for overseas shares (their market may be closed while Sydney is awake). */
  lastTradeAt: string | null;
  /** ISO time Shoal fetched the quote. The feed is delayed ~20 minutes. */
  fetchedAt: string;
}

export interface Distribution {
  amount: number;
  currency: string;
  /** 0–100. Australian franking credits attached to the payment. */
  frankingPercent: number | null;
  exDate: string | null;
  payDate: string | null;
}

export interface EquityFundamentals {
  kind: "equity";
  ticker: string;
  /** Currency the company reports in. Dual-listed miners report in USD. */
  reportingCurrency: string;
  peRatio: number | null;
  earningsPerShare: number | null;
  dividendYieldPercent: number | null;
  lastDividend: Distribution | null;
  sharesOutstanding: number | null;
  financials: Array<{ period: string; revenue: number; netIncome: number; currency: string }>;
}

export interface EtfFundamentals {
  kind: "etf";
  ticker: string;
  trackingIndex: string | null;
  fundType: string | null;
  /** Management expense ratio, percent per year. */
  mer: number | null;
  netAssets: number | null;
  nav: number | null;
  /** 1-month average premium (+) or discount (−) to NAV, percent. */
  premiumDiscountPercent: number | null;
  distributionYieldPercent: number | null;
  lastDistribution: Distribution | null;
  returnYearToDatePercent: number | null;
  trackingError: number | null;
  beta: number | null;
}

export type Fundamentals = EquityFundamentals | EtfFundamentals;

export interface Announcement {
  date: string;
  headline: string;
  type: string;
  priceSensitive: boolean;
  fileSize: string | null;
}

export interface Announcements {
  ticker: string;
  name: string;
  items: Announcement[];
  /** Public ASX page listing every announcement with its PDF. */
  url: string;
}

export type HistoryRange = "1mo" | "3mo" | "6mo" | "1y" | "5y";

export interface PricePoint {
  date: string;
  close: number;
}

export interface PriceHistory {
  ticker: string;
  currency: string;
  range: HistoryRange;
  points: PricePoint[];
  first: number;
  last: number;
  high: number;
  low: number;
  /** Price-only return across the range. Excludes dividends and franking. */
  changePercent: number;
}

export interface MarketStatus {
  open: boolean;
  label: string;
  sydneyTime: string;
}
