/**
 * Research reports: written by an agent (Claude in Claude Code), stored as JSON on this
 * machine, and rendered by the dashboard with live numbers alongside the analysis.
 *
 * Node-only (uses the filesystem), so it's a separate entry point: `@shoal/core/reports`.
 */
import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { ShoalError } from "./http.js";
import { normaliseTicker } from "./normalise.js";

export const REPORTS_DIR = process.env.SHOAL_REPORTS_DIR || join(homedir(), ".shoal", "reports");
export const DASHBOARD_URL = (process.env.SHOAL_DASHBOARD_URL || "http://localhost:3210").replace(/\/$/, "");

const prose = (what: string) =>
  z.string().min(1).describe(`${what} Plain sentences. Use **bold** for key figures and lines starting "- " for bullets. No headings, no tables.`);

const pick = z.object({
  ticker: z.string().min(1).describe('ASX code, e.g. "VAS".'),
  headline: z.string().min(1).max(140).describe("One line on what this is and why it's here."),
  why: prose("Two or three short paragraphs on why it made the list, grounded in figures you looked up with Shoal's tools."),
  suits: z.string().min(1).max(300).describe("Who or what goal it suits, in one or two sentences."),
  risks: z.array(z.string().min(1)).min(1).max(5).describe("Specific things that could go wrong, one per item. Not generic \"markets can fall\"."),
});

export const reportInput = {
  title: z.string().min(3).max(90).describe('Short page title, e.g. "Five ASX picks for a first portfolio".'),
  question: z.string().min(3).max(400).describe("The user's question, in their words."),
  summary: prose("The answer in two or three sentences: the verdict first."),
  intro: prose("Optional context: how you approached it and what the numbers do and don't include.").optional(),
  picks: z.array(pick).min(1).max(8).describe("The securities, in the order you'd present them."),
  considerations: z
    .array(z.string().min(1))
    .max(6)
    .optional()
    .describe("Notes that apply to all the picks, e.g. diversification, fees, franking, time horizon."),
};

export const reportSchema = z.object({
  id: z.string(),
  createdAt: z.string(),
  ...reportInput,
});
export type Report = z.infer<typeof reportSchema>;
export type ReportInput = z.infer<z.ZodObject<typeof reportInput>>;

export function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60)
      .replace(/-+$/, "") || "report"
  );
}

const ID = /^[a-z0-9-]{1,80}$/;

export function reportUrl(id: string): string {
  return `${DASHBOARD_URL}/reports/${id}`;
}

/**
 * Validate and save a report. `checkTicker` should throw for a code that isn't listed,
 * so a page can never be published about a security that doesn't exist.
 */
export async function saveReport(
  raw: unknown,
  checkTicker: (ticker: string) => Promise<unknown>,
  now = new Date(),
): Promise<{ id: string; url: string; tickers: string[] }> {
  const input = z.object(reportInput).parse(raw);
  const picks = input.picks.map((p) => ({ ...p, ticker: normaliseTicker(p.ticker) }));
  const tickers = picks.map((p) => p.ticker);
  if (new Set(tickers).size !== tickers.length) {
    throw new ShoalError("INVALID_TICKER", "Each security can appear only once in a report.");
  }
  await Promise.all(tickers.map((t) => checkTicker(t)));

  await mkdir(REPORTS_DIR, { recursive: true });
  const existing = new Set((await readdir(REPORTS_DIR)).map((f) => f.replace(/\.json$/, "")));
  const base = slugify(input.title);
  let id = base;
  for (let n = 2; existing.has(id); n++) id = `${base}-${n}`;

  const report: Report = { id, createdAt: now.toISOString(), ...input, picks };
  // Write to a temp file then rename, so the dashboard never reads a half-written report.
  const file = join(REPORTS_DIR, `${id}.json`);
  await writeFile(`${file}.tmp`, JSON.stringify(report, null, 2));
  await rename(`${file}.tmp`, file);
  return { id, url: reportUrl(id), tickers };
}

export async function getReport(id: string): Promise<Report | null> {
  if (!ID.test(id)) return null;
  try {
    return reportSchema.parse(JSON.parse(await readFile(join(REPORTS_DIR, `${id}.json`), "utf8")));
  } catch {
    return null;
  }
}

/** Newest first. Files that fail to parse are skipped rather than breaking the list. */
export async function listReports(): Promise<Report[]> {
  let files: string[];
  try {
    files = (await readdir(REPORTS_DIR)).filter((f) => f.endsWith(".json"));
  } catch {
    return [];
  }
  const reports = await Promise.all(files.map((f) => getReport(f.replace(/\.json$/, ""))));
  return reports
    .filter((r): r is Report => r !== null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
