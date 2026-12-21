import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "shoal-reports-"));
process.env.SHOAL_REPORTS_DIR = dir;
let mod: typeof import("../src/reports.js");
beforeAll(async () => {
  mod = await import("../src/reports.js");
});

const listed = async (t: string) => {
  if (t === "ZZZZ") throw new Error("ZZZZ isn't listed on the ASX");
};

const valid = {
  title: "Three ETFs for a first portfolio",
  question: "What should a beginner look at?",
  summary: "Start broad and cheap.",
  picks: [
    { ticker: "vas", headline: "The ASX 300 in one fund", why: "Low fee.", suits: "Long-term savers.", risks: ["Heavy in banks"] },
    { ticker: "IVV.AX", headline: "The US 500", why: "Global reach.", suits: "Diversifiers.", risks: ["Currency swings"] },
  ],
};

describe("reports", () => {
  it("slugifies titles", () => {
    expect(mod.slugify("Big Four Banks & Franking: 2026!")).toBe("big-four-banks-and-franking-2026");
  });

  it("saves, normalises codes and reads back", async () => {
    const saved = await mod.saveReport(valid, listed, new Date("2026-12-21T03:00:00Z"));
    expect(saved.id).toBe("three-etfs-for-a-first-portfolio");
    expect(saved.tickers).toEqual(["VAS", "IVV"]);
    expect(saved.url).toBe("http://localhost:3210/reports/three-etfs-for-a-first-portfolio");
    const back = await mod.getReport(saved.id);
    expect(back?.picks[1]?.ticker).toBe("IVV");
    expect(back?.createdAt).toBe("2026-12-21T03:00:00.000Z");
  });

  it("never overwrites: the same title gets a new id", async () => {
    const again = await mod.saveReport(valid, listed);
    expect(again.id).toBe("three-etfs-for-a-first-portfolio-2");
    expect((await mod.listReports()).length).toBe(2);
  });

  it("refuses unlisted codes, duplicates and picks without risks", async () => {
    const bad = (picks: unknown) => mod.saveReport({ ...valid, picks }, listed);
    await expect(bad([{ ...valid.picks[0], ticker: "ZZZZ" }])).rejects.toThrow(/isn't listed/);
    await expect(bad([valid.picks[0], valid.picks[0]])).rejects.toThrow(/only once/);
    await expect(bad([{ ...valid.picks[0], risks: [] }])).rejects.toThrow();
    expect(readdirSync(dir).filter((f) => f.endsWith(".tmp"))).toHaveLength(0);
  });

  it("rejects ids that could escape the folder", async () => {
    expect(await mod.getReport("../../etc/passwd")).toBeNull();
  });
});
