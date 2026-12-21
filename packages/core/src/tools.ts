/**
 * The tool catalogue. The MCP server and the web playground both read this one list,
 * so what you try in the browser is exactly what an agent gets.
 */
import { z } from "zod";
import type { Shoal } from "./client.js";

const ticker = z
  .string()
  .min(1)
  .describe(
    'ASX code, e.g. "CBA", "BHP" or "VAS" ("CBA.AX" and "ASX:CBA" also work). Overseas shares take a market suffix: "AAPL.US", "VOD.L" (London), "7203.T" (Tokyo); also .TO, .NZ, .HK, .DE, .PA, .AS.',
  );

export const tools = {
  search_securities: {
    title: "Search securities",
    description:
      "Find companies and ETFs by name or code: ASX listings first, then overseas matches (US, London, Tokyo and others) with their suffixed codes, e.g. AAPL.US. Use this first when you only know a name, then pass the code to the other tools.",
    input: {
      query: z.string().min(1).describe('Name or partial code, e.g. "commonwealth", "vanguard", "BH".'),
      limit: z.number().int().min(1).max(20).optional().describe("Most results to return. Default 8."),
    },
    example: { query: "vanguard" },
    run: (s: Shoal, a: { query: string; limit?: number }) => s.search(a.query, a.limit),
  },
  get_quote: {
    title: "Get quote",
    description:
      "Latest price, daily change, day and 52-week range and volume for one code. ASX codes also get bid/ask and market cap, in AUD, delayed about 20 minutes. Overseas codes are priced in their own currency (see \"currency\") with \"priceAud\" converted at the latest rate, and \"lastTradeAt\" because their market may be closed during Sydney hours.",
    input: { ticker },
    example: { ticker: "CBA" },
    run: (s: Shoal, a: { ticker: string }) => s.quote(a.ticker),
  },
  get_fundamentals: {
    title: "Get fundamentals",
    description:
      'Valuation and income data. Companies: P/E, EPS, dividend yield, last dividend with franking %, and up to 4 years of revenue and net income. ETFs: tracking index, MER, net assets, NAV, premium/discount, distribution yield and franking. Check "reportingCurrency": dual-listed miners like BHP report in USD. ASX only: overseas codes return NOT_SUPPORTED.',
    input: { ticker },
    example: { ticker: "VAS" },
    run: (s: Shoal, a: { ticker: string }) => s.fundamentals(a.ticker),
  },
  get_announcements: {
    title: "Get announcements",
    description:
      "Recent ASX company announcements (results, dividends, capital raises, director trades), newest first, with a link to the ASX page holding the PDFs. ASX only.",
    input: {
      ticker,
      count: z.number().int().min(1).max(50).optional().describe("How many to return. Default 10."),
      priceSensitiveOnly: z
        .boolean()
        .optional()
        .describe("Only announcements the ASX flagged as price-sensitive."),
    },
    example: { ticker: "BHP", count: 5 },
    run: (s: Shoal, a: { ticker: string; count?: number; priceSensitiveOnly?: boolean }) =>
      s.announcements(a.ticker, { count: a.count, priceSensitiveOnly: a.priceSensitiveOnly }),
  },
  get_price_history: {
    title: "Get price history",
    description:
      "Daily closing prices (weekly for 5y) with the range's high, low and percentage change. The change is price-only: it leaves out dividends and franking, so it understates total return for income stocks and ETFs. Works for ASX and overseas codes; prices are in the security's own currency.",
    input: {
      ticker,
      range: z.enum(["1mo", "3mo", "6mo", "1y", "5y"]).optional().describe("Default 1y."),
    },
    example: { ticker: "CSL", range: "6mo" },
    run: (s: Shoal, a: { ticker: string; range?: "1mo" | "3mo" | "6mo" | "1y" | "5y" }) =>
      s.history(a.ticker, a.range ?? "1y"),
  },
  compare_securities: {
    title: "Compare securities",
    description:
      "Side-by-side quote, fundamentals and 1-year price change for 2–5 codes. Good for questions like \"VAS or A200?\" or \"IVV or just Apple?\". Overseas codes compare on price only: their fundamentals are null.",
    input: {
      tickers: z.array(z.string()).min(2).max(5).describe('2–5 codes, e.g. ["VAS", "A200", "IOZ"] or ["IVV", "AAPL.US"].'),
    },
    example: { tickers: ["VAS", "A200"] },
    run: (s: Shoal, a: { tickers: string[] }) => s.compare(a.tickers),
  },
} as const;

export type ToolName = keyof typeof tools;
export const toolNames = Object.keys(tools) as ToolName[];

/** Validate raw arguments against a tool's schema and run it. Throws a ZodError on bad input. */
export async function runTool(shoal: Shoal, name: ToolName, rawArgs: unknown): Promise<unknown> {
  const tool = tools[name];
  const args = z.object(tool.input).parse(rawArgs ?? {});
  return (tool.run as (s: Shoal, a: unknown) => Promise<unknown>)(shoal, args);
}

/** JSON Schema for each tool's input, for docs and the playground form. */
export function toolCatalogue() {
  return toolNames.map((name) => {
    const t = tools[name];
    return {
      name,
      title: t.title,
      description: t.description,
      example: t.example,
      // Round-trip through JSON so the schema is a plain object (safe to pass to React client components).
      inputSchema: JSON.parse(JSON.stringify(z.toJSONSchema(z.object(t.input)))) as Record<string, unknown>,
    };
  });
}
