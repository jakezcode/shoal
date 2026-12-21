import { describe, expect, it, vi } from "vitest";
import { Shoal } from "../src/client.js";

function fakeFetch(routes: Record<string, unknown>) {
  return vi.fn(async (url: string) => {
    const key = Object.keys(routes).find((k) => url.includes(k));
    if (!key) return new Response("{}", { status: 400 });
    return new Response(JSON.stringify(routes[key]), { status: 200 });
  });
}

describe("Shoal client", () => {
  it("caches: parallel calls for one code make one request per endpoint", async () => {
    const fetch = fakeFetch({
      "companies/CBA/header": { data: { symbol: "CBA", priceLast: 150, securityType: 1 } },
      "companies/CBA/key-statistics": { data: {} },
    });
    const s = new Shoal({ fetch });
    await Promise.all([s.quote("CBA"), s.quote("cba"), s.quote("CBA.AX")]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("explains an unknown code in plain words", async () => {
    const s = new Shoal({ fetch: fakeFetch({}) });
    await expect(s.quote("ZZZZ")).rejects.toThrow("ZZZZ isn't listed on the ASX");
  });

  it("rejects bad input before touching the network", async () => {
    const fetch = fakeFetch({});
    await expect(new Shoal({ fetch }).quote("not a code")).rejects.toThrow(/not a code Shoal knows/);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("prices overseas codes through Yahoo, converting to AUD, and keeps fundamentals ASX-only", async () => {
    const fetch = fakeFetch({
      "chart/VOD.L": { chart: { result: [{ meta: { currency: "GBp", regularMarketPrice: 124.45, chartPreviousClose: 123, longName: "Vodafone Group", fullExchangeName: "LSE", instrumentType: "EQUITY", regularMarketTime: 1797620671 } }] } },
      "chart/GBPAUD%3DX": { chart: { result: [{ meta: { regularMarketPrice: 2 } }] } },
    });
    const s = new Shoal({ fetch });
    const q = await s.quote("vod.l");
    expect(q).toMatchObject({ ticker: "VOD.L", market: "LSE", currency: "GBP", price: 1.2445, priceAud: 2.49, previousClose: 1.23, changePercent: 1.179 });
    await expect(s.fundamentals("VOD.L")).rejects.toMatchObject({ code: "NOT_SUPPORTED" });
    await expect(s.announcements("VOD.L")).rejects.toThrow(/ASX-only/);
    expect(fetch.mock.calls.some(([u]) => String(u).includes("markitdigital"))).toBe(false);
  });

  it("search lists the ASX first and gives overseas matches a share of the places", async () => {
    const asx = Array.from({ length: 8 }, (_, i) => ({ symbol: `VA${i}`, displayName: "VANGUARD FUND", securityType: 7 }));
    const yahoo = ["VOO", "VTI", "VGT", "VYM", "VIG"].map((symbol) => ({ symbol, longname: symbol, exchange: "PCX", quoteType: "ETF" }));
    const s = new Shoal({ fetch: fakeFetch({ "search/predictive": { data: { items: asx } }, "finance/search": { quotes: yahoo } }) });
    expect((await s.search("vanguard", 3)).map((r) => r.market)).toEqual(["ASX", "ASX", "US"]);
    expect((await s.search("vanguard", 8)).map((r) => r.market).join()).toBe("ASX,ASX,ASX,ASX,ASX,US,US,US");
    const few = new Shoal({ fetch: fakeFetch({ "search/predictive": { data: { items: asx.slice(0, 1) } }, "finance/search": { quotes: yahoo } }) });
    expect((await few.search("vanguard", 8)).length).toBe(6);
  });

  it("points a bare overseas code at the suffix", async () => {
    await expect(new Shoal({ fetch: fakeFetch({}) }).quote("AAPL")).rejects.toThrow(/AAPL\.US/);
  });

  it("compare needs two to five distinct codes", async () => {
    const s = new Shoal({ fetch: fakeFetch({}) });
    await expect(s.compare(["VAS", "vas"])).rejects.toThrow(/at least two/);
    await expect(s.compare(["A", "B", "C", "D", "E", "F"].map((x) => x + "AA"))).rejects.toThrow(/up to five/);
  });
});
