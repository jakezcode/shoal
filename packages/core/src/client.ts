import { JsonClient, ShoalError, type Fetcher } from "./http.js";
import {
  equityStatsForQuote,
  etfStatsForQuote,
  kindOf,
  normaliseTicker,
  toAnnouncements,
  toEquityFundamentals,
  toEtfFundamentals,
  toPriceHistory,
  toQuote,
  toSearchResults,
  type RawAnnouncements,
  type RawChart,
  type RawEquityStats,
  type RawEtfHeader,
  type RawEtfStats,
  type RawHeader,
  type RawSearchItem,
} from "./normalise.js";
import type { Announcements, Fundamentals, HistoryRange, PriceHistory, Quote, SearchResult } from "./types.js";

const ASX = "https://asx.api.markitdigital.com/asx-research/1.0";
const YAHOO = "https://query1.finance.yahoo.com/v8/finance/chart";
// Yahoo's chart endpoint rejects requests without a browser-like user agent.
const YAHOO_HEADERS = { "user-agent": "Mozilla/5.0 (compatible; shoal/0.1)" };

type Wrapped<T> = { data?: T };

export interface ShoalOptions {
  fetch?: Fetcher;
  cacheTtlMs?: number;
}

/** Live ASX data: quotes, fundamentals, announcements, history and search. No API key needed. */
export class Shoal {
  private http: JsonClient;

  constructor(opts: ShoalOptions = {}) {
    this.http = new JsonClient(opts.fetch, opts.cacheTtlMs);
  }

  private async asx<T>(path: string): Promise<T> {
    const body = await this.http.get<Wrapped<T>>(`${ASX}/${path}`);
    if (!body.data) throw new ShoalError("NOT_FOUND", `No data at ${path}`);
    return body.data;
  }

  private header(ticker: string) {
    return this.asx<RawHeader>(`companies/${ticker}/header`).catch((err) => {
      if (err instanceof ShoalError && err.code === "NOT_FOUND") {
        throw new ShoalError("NOT_FOUND", `${ticker} isn't listed on the ASX, or has been delisted.`);
      }
      throw err;
    });
  }

  async search(query: string, limit = 8): Promise<SearchResult[]> {
    const q = query.trim();
    if (!q) return [];
    const data = await this.asx<{ items?: RawSearchItem[] }>(`search/predictive?searchText=${encodeURIComponent(q)}`);
    return toSearchResults(data.items ?? []).slice(0, limit);
  }

  async quote(input: string): Promise<Quote> {
    const ticker = normaliseTicker(input);
    const header = await this.header(ticker);
    const fetchedAt = new Date();
    if (kindOf(header.securityType) === "etf") {
      const stats = await this.asx<RawEtfStats>(`etfs/${ticker}/key-statistics`);
      return toQuote(header, etfStatsForQuote(stats), fetchedAt);
    }
    const stats = await this.asx<RawEquityStats>(`companies/${ticker}/key-statistics`).catch(() => ({}));
    return toQuote(header, equityStatsForQuote(stats), fetchedAt);
  }

  async fundamentals(input: string): Promise<Fundamentals> {
    const ticker = normaliseTicker(input);
    const header = await this.header(ticker);
    if (kindOf(header.securityType) === "etf") {
      const [etfHeader, stats] = await Promise.all([
        this.asx<RawEtfHeader>(`etfs/${ticker}/header`),
        this.asx<RawEtfStats>(`etfs/${ticker}/key-statistics`),
      ]);
      return toEtfFundamentals(ticker, etfHeader, stats);
    }
    const stats = await this.asx<RawEquityStats>(`companies/${ticker}/key-statistics`);
    return toEquityFundamentals(ticker, stats);
  }

  async announcements(input: string, opts: { count?: number; priceSensitiveOnly?: boolean } = {}): Promise<Announcements> {
    const ticker = normaliseTicker(input);
    const count = Math.min(Math.max(opts.count ?? 10, 1), 50);
    const sensitive = opts.priceSensitiveOnly ? "&market_sensitive=true" : "";
    const raw = await this.asx<RawAnnouncements>(`companies/${ticker}/announcements?count=${count}${sensitive}`);
    const result = toAnnouncements(ticker, raw);
    // The feed ignores market_sensitive on some codes, so filter here too.
    if (opts.priceSensitiveOnly) result.items = result.items.filter((i) => i.priceSensitive);
    return result;
  }

  async history(input: string, range: HistoryRange = "1y"): Promise<PriceHistory> {
    // ^AXJO (the ASX 200 index) is allowed through so the dashboard can chart the market.
    const ticker = input === "^AXJO" ? input : normaliseTicker(input);
    const symbol = ticker.startsWith("^") ? ticker : `${ticker}.AX`;
    const interval = range === "5y" ? "1wk" : "1d";
    const raw = await this.http
      .get<RawChart>(`${YAHOO}/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}`, YAHOO_HEADERS)
      .catch((err) => {
        if (err instanceof ShoalError && err.code === "NOT_FOUND") {
          throw new ShoalError("NOT_FOUND", `No price history for ${ticker}.`);
        }
        throw err;
      });
    return toPriceHistory(ticker, range, raw);
  }

  /** Side-by-side quote, fundamentals and 1-year price move for up to 5 codes. */
  async compare(inputs: string[]) {
    const tickers = [...new Set(inputs.map(normaliseTicker))];
    if (tickers.length < 2) throw new ShoalError("INVALID_TICKER", "Give at least two different codes to compare.");
    if (tickers.length > 5) throw new ShoalError("INVALID_TICKER", "Compare up to five codes at a time.");
    return Promise.all(
      tickers.map(async (t) => {
        const [quote, fundamentals, year] = await Promise.all([
          this.quote(t),
          this.fundamentals(t),
          this.history(t, "1y").catch(() => null),
        ]);
        return { quote, fundamentals, oneYearChangePercent: year?.changePercent ?? null };
      }),
    );
  }
}
