// End-to-end check: start the built server over stdio, list its tools, and call each one live.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const transport = new StdioClientTransport({ command: "node", args: [new URL("../dist/index.js", import.meta.url).pathname] });
const client = new Client({ name: "shoal-smoke", version: "0.0.0" });
await client.connect(transport);

const { tools } = await client.listTools();
console.log(`tools: ${tools.map((t) => t.name).join(", ")}`);

const calls = [
  ["search_securities", { query: "vanguard", limit: 3 }],
  ["get_quote", { ticker: "CBA" }],
  ["get_fundamentals", { ticker: "VAS" }],
  ["get_announcements", { ticker: "BHP", count: 2 }],
  ["get_price_history", { ticker: "CSL", range: "1mo" }],
  ["compare_securities", { tickers: ["VAS", "A200"] }],
  ["get_quote", { ticker: "AAPL.US" }],
  ["get_price_history", { ticker: "VOD.L", range: "1mo" }],
  ["compare_securities", { tickers: ["IVV", "AAPL.US"] }],
  ["get_fundamentals", { ticker: "AAPL.US" }],
  ["get_quote", { ticker: "ZZZZ" }],
  ["get_quote", { ticker: "not a code" }],
];

let failed = 0;
for (const [name, args] of calls) {
  const t = Date.now();
  const res = await client.callTool({ name, arguments: args });
  const text = res.content[0]?.text ?? "";
  const expectError = args.ticker === "ZZZZ" || args.ticker === "not a code" || (name === "get_fundamentals" && args.ticker === "AAPL.US");
  const ok = expectError ? res.isError === true : !res.isError;
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name} ${JSON.stringify(args)} ${Date.now() - t}ms → ${text.replace(/\s+/g, " ").slice(0, 110)}`);
}
await client.close();
process.exit(failed ? 1 : 0);
