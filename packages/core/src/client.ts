import { JsonClient, ShoalError, type Fetcher } from "./http.js";
import {
  equityStatsForQuote,
  etfStatsForQuote,
  kindOf,
  MARKETS,
  normaliseTicker,
  overseasMarket,
  toAnnouncements,
  toOverseasQuote,
  toOverseasSearchResults,
  yahooSymbol,
  currencyOf,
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
  type RawYahooSearch,
} from "./normalise.js";
import type { Announcements, Fundamentals, HistoryRange, PriceHistory, Quote, SearchResult } from "./types.js";

const ASX = "https://asx.api.markitdigital.com/asx-research/1.0";
const YAHOO = "https://query1.finance.yahoo.com/v8/finance/chart";
const YAHOO_SEARCH = "https://query1.finance.yahoo.com/v1/finance/search";
// Yahoo's chart endpoint rejects requests without a browser-like user agent.
const YAHOO_HEADERS = { "user-agent": "Mozilla/5.0 (compatible; shoal/0.1)" };

type Wrapped<T> = { data?: T };

export interface ShoalOptions {
  fetch?: Fetcher;
  cacheTtlMs?: number;
}

/**
 * Live ASX data: quotes, fundamentals, announcements, history and search. No API key needed.
 * Overseas shares (AAPL.US, VOD.L) get quotes and history too; fundamentals and announcements are ASX-only.
 */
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
        throw new ShoalError(
          "NOT_FOUND",
          `${ticker} isn't listed on the ASX, or has been delisted. For an overseas share, add its market: ${ticker}.US, ${ticker}.L.`,
        );
      }
      throw err;
    });
  }

  async search(query: string, limit = 8): Promise<SearchResult[]> {
    const q = query.trim();
    if (!q) return [];
    const [asx, overseas] = await Promise.allSettled([
      this.asx<{ items?: RawSearchItem[] }>(`search/predictive?searchText=${encodeURIComponent(q)}`).then((d) =>
        toSearchResults(d.items ?? []),
      ),
      this.http
        .get<RawYahooSearch>(`${YAHOO_SEARCH}?q=${encodeURIComponent(q)}&quotesCount=10&newsCount=0`, YAHOO_HEADERS)
        .then(toOverseasSearchResults),
    ]);
    if (asx.status === "rejected" && overseas.status === "rejected") throw asx.reason;
    const local = asx.status === "fulfilled" ? asx.value : [];
    const abroad = overseas.status === "fulfilled" ? overseas.value : [];
    // ASX first, keeping about 40% of the places for overseas matches ("apple" has no ASX answer; "CBA" has no
    // overseas one). When the ASX runs short, overseas matches fill the gap.
    const slots = Math.min(abroad.length, Math.max(1, Math.floor(limit * 0.4), limit - local.length));
    return [...local.slice(0, limit - slots), ...abroad.slice(0, slots)];
  }

  private async chart(ticker: string, range: string, interval: string): Promise<RawChart> {
    return this.http
      .get<RawChart>(`${YAHOO}/${encodeURIComponent(yahooSymbol(ticker))}?range=${range}&interval=${interval}`, YAHOO_HEADERS)
      .catch((err) => {
        if (err instanceof ShoalError && err.code === "NOT_FOUND") {
          const market = overseasMarket(ticker);
          throw new ShoalError(
            "NOT_FOUND",
            market
              ? `No prices for ${ticker} on the ${MARKETS[market].name} market. Check the code, or find it with search_securities.`
              : `No price history for ${ticker}.`,
          );
        }
        throw err;
      });
  }

  /** Australian dollars per one unit of a currency, or null if the rate can't be fetched. */
  private async audPer(currency: string): Promise<number | null> {
    if (currency === "AUD") return 1;
    const raw = await this.http
      .get<RawChart>(`${YAHOO}/${encodeURIComponent(`${currency}AUD=X`)}?range=1d&interval=1d`, YAHOO_HEADERS)
      .catch(() => null);
    return raw?.chart?.result?.[0]?.meta?.regularMarketPrice ?? null;
  }

  private asxOnly(ticker: string, what: string): void {
    const market = overseasMarket(ticker);
    if (market) {
      throw new ShoalError(
        "NOT_SUPPORTED",
        `${ticker} trades on the ${MARKETS[market].name} market. Shoal has live prices and price history for overseas shares, but ${what} are ASX-only.`,
      );
    }
  }

  async quote(input: string): Promise<Quote> {
    const ticker = normaliseTicker(input);
    if (overseasMarket(ticker)) {
      const raw = await this.chart(ticker, "1d", "1d");
      const { currency } = currencyOf(raw.chart?.result?.[0]?.meta?.currency);
      return toOverseasQuote(ticker, raw, await this.audPer(currency), new Date());
    }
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
    this.asxOnly(ticker, "fundamentals (fees, dividends, franking, P/E)");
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
    this.asxOnly(ticker, "company announcements");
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
    const raw = await this.chart(ticker, range, range === "5y" ? "1wk" : "1d");
    return toPriceHistory(ticker, range, raw);
  }

  /** Side-by-side quote, fundamentals (ASX only; null overseas) and 1-year price move for up to 5 codes. */
  async compare(inputs: string[]) {
    const tickers = [...new Set(inputs.map(normaliseTicker))];
    if (tickers.length < 2) throw new ShoalError("INVALID_TICKER", "Give at least two different codes to compare.");
    if (tickers.length > 5) throw new ShoalError("INVALID_TICKER", "Compare up to five codes at a time.");
    return Promise.all(
      tickers.map(async (t) => {
        const [quote, fundamentals, year] = await Promise.all([
          this.quote(t),
          // Overseas codes have no fundamentals: compare them on price alone.
          overseasMarket(t) ? Promise.resolve(null) : this.fundamentals(t),
          this.history(t, "1y").catch(() => null),
        ]);
        return { quote, fundamentals, oneYearChangePercent: year?.changePercent ?? null };
      }),
    );
  }
}
