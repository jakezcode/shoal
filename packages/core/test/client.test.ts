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
    await expect(new Shoal({ fetch }).quote("not a code")).rejects.toThrow(/not an ASX code/);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("compare needs two to five distinct codes", async () => {
    const s = new Shoal({ fetch: fakeFetch({}) });
    await expect(s.compare(["VAS", "vas"])).rejects.toThrow(/at least two/);
    await expect(s.compare(["A", "B", "C", "D", "E", "F"].map((x) => x + "AA"))).rejects.toThrow(/up to five/);
  });
});
