#!/usr/bin/env node
/**
 * Shoal MCP server. Speaks MCP over stdio and exposes every tool in @shoal/core.
 *
 *   claude mcp add shoal -- npx -y shoal-mcp
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { Shoal, ShoalError, toolNames, tools, runTool } from "@shoal/core";
import { REPORTS_DIR, reportInput, saveReport } from "@shoal/core/reports";
import { ZodError } from "zod";

const shoal = new Shoal();
const server = new McpServer(
  { name: "shoal", version: "0.1.0" },
  {
    instructions:
      "Live ASX market data, delayed about 20 minutes, prices in AUD. If you only have a company name, call search_securities first. Price changes are price-only and exclude dividends and franking. This is market data, not financial advice. When the user wants a write-up they can look at (a shortlist, a comparison, a deep dive), research it with the data tools and then call publish_report to put it on their Shoal dashboard.",
  },
);

for (const name of toolNames) {
  const tool = tools[name];
  server.registerTool(
    name,
    {
      title: tool.title,
      description: tool.description,
      inputSchema: tool.input,
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async (args: unknown) => {
      try {
        const result = await runTool(shoal, name, args);
        return { content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }] };
      } catch (err) {
        // Errors go back to the model as text it can act on, not as a crashed call.
        const message =
          err instanceof ShoalError
            ? `${err.code}: ${err.message}`
            : err instanceof ZodError
              ? `Bad arguments: ${err.issues.map((i) => `${i.path.join(".") || "input"} ${i.message}`).join("; ")}`
              : `Unexpected error: ${(err as Error).message}`;
        return { isError: true, content: [{ type: "text" as const, text: message }] };
      }
    },
  );
}

// Local only: writes a report file the dashboard renders. It isn't in the shared catalogue,
// so the public web API can never write to disk.
server.registerTool(
  "publish_report",
  {
    title: "Publish report to dashboard",
    description: `Save a research write-up as a page on the user's Shoal dashboard and get its link back. Use it when the user asks for a shortlist, comparison or deep dive they'd want to read as a page ("top 5 ETFs for beginners", "compare the big four banks").

Do the research first: look up each security with get_quote, get_fundamentals and get_price_history (and announcements where relevant), and ground every claim in those numbers. The page shows live price, chart, yield, franking and fees next to your text, so don't repeat every figure: explain what they mean. Write it as research, not a recommendation: give real reasons and real risks for each pick, and keep it fair (for beginners, broad low-fee ETFs often beat single stocks, and saying so is fine). Codes are checked against the ASX before saving. Reports are saved in ${REPORTS_DIR}.`,
    inputSchema: reportInput,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  },
  async (args: unknown) => {
    try {
      const saved = await saveReport(args, (t) => shoal.quote(t));
      return {
        content: [
          {
            type: "text" as const,
            text: `Published "${(args as { title: string }).title}" with ${saved.tickers.join(", ")}.\nOpen it at ${saved.url}\n(The dashboard must be running: npm run dev in the shoal repo.)`,
          },
        ],
      };
    } catch (err) {
      const message =
        err instanceof ShoalError
          ? `${err.code}: ${err.message}`
          : err instanceof ZodError
            ? `Bad report: ${err.issues.map((i) => `${i.path.join(".") || "input"} ${i.message}`).join("; ")}`
            : `Couldn't save the report: ${(err as Error).message}`;
      return { isError: true, content: [{ type: "text" as const, text: message }] };
    }
  },
);

await server.connect(new StdioServerTransport());
