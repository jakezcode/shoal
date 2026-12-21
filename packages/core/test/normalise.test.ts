import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  equityStatsForQuote,
  etfStatsForQuote,
  marketStatus,
  normaliseTicker,
  overseasMarket,
  toOverseasSearchResults,
  yahooSymbol,
  tidyName,
  toAnnouncements,
  toEquityFundamentals,
  toEtfFundamentals,
  toPriceHistory,
  toQuote,
  toSearchResults,
} from "../src/normalise.js";
import { ShoalError } from "../src/http.js";

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"));
const data = (name: string) => fixture(name).data;
const at = new Date("2026-12-21T02:00:00Z");

describe("normaliseTicker", () => {
  it.each([
    ["cba", "CBA"],
    [" CBA.AX ", "CBA"],
    ["ASX:vas", "VAS"],
    ["a200", "A200"],
  ])("%s → %s", (input, out) => expect(normaliseTicker(input)).toBe(out));

  it.each([
    ["aapl.us", "AAPL.US"],
    ["NASDAQ:nvda", "NVDA.US"],
    ["BRK.B.US", "BRK-B.US"],
    ["vod.l", "VOD.L"],
    ["7203.T", "7203.T"],
  ])("overseas %s → %s", (input, out) => expect(normaliseTicker(input)).toBe(out));

  it("maps codes to Yahoo symbols", () => {
    expect(yahooSymbol("CBA")).toBe("CBA.AX");
    expect(yahooSymbol("AAPL.US")).toBe("AAPL");
    expect(yahooSymbol("BRK-B.US")).toBe("BRK-B");
    expect(yahooSymbol("VOD.L")).toBe("VOD.L");
    expect(yahooSymbol("^AXJO")).toBe("^AXJO");
    expect(overseasMarket("CBA")).toBeNull();
    expect(overseasMarket("7203.T")).toBe("T");
  });

  it.each(["", "C", "CBA!", "TOOLONGCODE", "../etc", "AAPL.XX", "../X.US"])("rejects %j", (bad) => {
    expect(() => normaliseTicker(bad)).toThrow(ShoalError);
  });
});

describe("tidyName", () => {
  it("title-cases the feed's capitals and keeps acronyms", () => {
    expect(tidyName("COMMONWEALTH BANK OF AUSTRALIA.")).toBe("Commonwealth Bank of Australia");
    expect(tidyName("BHP GROUP LIMITED")).toBe("BHP Group Limited");
    expect(tidyName("VANGUARD ALL-WORLD EX-US SHARES INDEX ETF")).toBe("Vanguard All-World ex-US Shares Index ETF");
    expect(tidyName("VANGUARD AUSTRALIAN SHARES INDEX ETF")).toBe("Vanguard Australian Shares Index ETF");
  });
});

describe("toQuote", () => {
  it("builds a company quote from header + key statistics", () => {
    const q = toQuote(data("cba-header"), equityStatsForQuote(data("cba-keystats")), at);
    expect(q.ticker).toBe("CBA");
    expect(q.kind).toBe("equity");
    expect(q.sector).toBe("Financials");
    expect(q.price).toBeGreaterThan(0);
    expect(q.week52High).toBeGreaterThanOrEqual(q.week52Low!);
    expect(q.fetchedAt).toBe(at.toISOString());
  });

  it("recognises an ETF from its security type", () => {
    const q = toQuote(data("vas-header"), etfStatsForQuote(data("vas-keystats")), at);
    expect(q.kind).toBe("etf");
    expect(q.dayHigh).not.toBeNull();
  });

  it("refuses a header with no price", () => {
    expect(() => toQuote({ symbol: "XYZ" }, {}, at)).toThrow(/no price/);
  });
});

describe("fundamentals", () => {
  it("reads franking and income history for a company", () => {
    const f = toEquityFundamentals("CBA", data("cba-keystats"));
    expect(f.lastDividend?.frankingPercent).toBe(100);
    expect(f.financials.length).toBeGreaterThan(0);
    expect(f.financials[0]).toHaveProperty("period");
  });

  it("drops the feed's ±99999.99 placeholder and N/A index", () => {
    const f = toEquityFundamentals("CSL", { priceEarningsRatio: -99999.99, earningsPerShare: 3.2 });
    expect(f.peRatio).toBeNull();
    expect(f.earningsPerShare).toBe(3.2);
    expect(toEtfFundamentals("VDHG", { trackingIndex: "N/A" }, {}).trackingIndex).toBeNull();
  });

  it("reads MER, NAV and premium/discount for an ETF", () => {
    const f = toEtfFundamentals("VAS", data("vas-etf-header"), data("vas-keystats"));
    expect(f.mer).toBe(0.07);
    expect(f.trackingIndex).toMatch(/ASX 300/);
    expect(f.nav).toBeGreaterThan(0);
    expect(f.premiumDiscountPercent).not.toBeNull();
  });
});

describe("toAnnouncements", () => {
  it("keeps headlines and links to the ASX page", () => {
    const a = toAnnouncements("CBA", data("cba-announcements"));
    expect(a.items.length).toBeGreaterThan(0);
    expect(a.items[0]!.headline).toBeTruthy();
    expect(a.url).toBe("https://www.asx.com.au/markets/trade-our-cash-market/announcements.cba");
  });
});

describe("toSearchResults", () => {
  it("maps predictive search items", () => {
    const r = toSearchResults(data("search-vanguard").items);
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((x) => x.ticker && x.name)).toBe(true);
  });
});

describe("toPriceHistory", () => {
  it("drops null closes and computes the range move", () => {
    const h = toPriceHistory("CBA", "1mo", fixture("cba-chart"));
    expect(h.points.length).toBeGreaterThan(10);
    expect(h.points.every((p) => typeof p.close === "number")).toBe(true);
    expect(h.high).toBeGreaterThanOrEqual(h.low);
    expect(h.changePercent).toBeCloseTo(((h.last - h.first) / h.first) * 100, 2);
  });

  it("throws when there is nothing to chart", () => {
    expect(() => toPriceHistory("XYZ", "1y", { chart: { result: [] } })).toThrow(ShoalError);
  });
});

describe("marketStatus", () => {
  // 21 Dec 2026 is a Monday. Sydney is UTC+11 in summer.
  it("is open at 11:00 Sydney on a weekday", () => {
    expect(marketStatus(new Date("2026-12-21T00:00:00Z")).open).toBe(true);
  });
  it("is pre-open at 08:30", () => {
    expect(marketStatus(new Date("2026-12-20T21:30:00Z")).label).toBe("Pre-open");
  });
  it("is closed at 16:30", () => {
    expect(marketStatus(new Date("2026-12-21T05:30:00Z")).open).toBe(false);
  });
  it("is closed on Saturday", () => {
    expect(marketStatus(new Date("2026-12-19T01:00:00Z")).label).toBe("Market closed");
  });
});

describe("overseas", () => {
  it("keeps supported markets from Yahoo search and drops the rest", () => {
    const out = toOverseasSearchResults({
      quotes: [
        { symbol: "AAPL", longname: "Apple Inc.", exchange: "NMS", quoteType: "EQUITY" },
        { symbol: "SAAPL=F", shortname: "Apple futures", exchange: "CME", quoteType: "FUTURE" },
        { symbol: "CBA.AX", longname: "Commonwealth Bank", exchange: "ASX", quoteType: "EQUITY" },
        { symbol: "7203.T", longname: "Toyota", exchange: "JPX", quoteType: "EQUITY" },
        { symbol: "VOO", longname: "Vanguard S&P 500 ETF", exchange: "PCX", quoteType: "ETF" },
        { symbol: "X.SA", longname: "Somewhere else", exchange: "SAO", quoteType: "EQUITY" },
      ],
    });
    expect(out.map((r) => [r.ticker, r.market, r.kind])).toEqual([
      ["AAPL.US", "US", "equity"],
      ["7203.T", "Tokyo", "equity"],
      ["VOO.US", "US", "etf"],
    ]);
  });

  it("dates overseas closes in their own time zone and converts pence", () => {
    // 21:00 UTC on 18 Dec is the New York close on the 18th, but already the 19th in Sydney.
    const t = Date.UTC(2026, 11, 18, 21) / 1000;
    const h = toPriceHistory("VOD.L", "1mo", {
      chart: { result: [{ meta: { currency: "GBp", exchangeTimezoneName: "America/New_York" }, timestamp: [t - 86400, t], indicators: { quote: [{ close: [100, 125] }] } }] },
    });
    expect(h.currency).toBe("GBP");
    expect(h.points.at(-1)).toEqual({ date: "2026-12-18", close: 1.25 });
    expect(h.changePercent).toBe(25);
  });
});
