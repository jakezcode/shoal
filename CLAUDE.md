# Shoal — notes for coding agents

An MCP server for live ASX data, plus a Next.js dashboard that calls the same tools.

## Layout
- `packages/core`: the data client (`Shoal`), pure normalisers, and the tool catalogue (`tools.ts`). **All tool definitions live here.** The MCP server and the web API both read this list. Never define a data tool in only one of them (`publish_report`, below, is the one deliberate exception).
- `packages/mcp`: stdio MCP server, a thin loop over the catalogue, plus one local-only tool, `publish_report`. It writes JSON reports to `~/.shoal/reports` (`SHOAL_REPORTS_DIR`) via `@shoal/core/reports`. It's deliberately not in the shared catalogue, so the web API can never write to disk. The dashboard renders reports at `/reports/[id]` with live numbers beside the frozen analysis.
- `apps/web`: Next.js 16 app router. `/api/tools/[name]` runs any tool over HTTP. `/api/ask` is a streaming manual tool-use loop (Anthropic SDK, beta messages for server-side fallbacks) that streams NDJSON events to `components/Ask.tsx`. It sends earlier turns back as plain text only. Ask is passcode-gated (`lib/ask-auth.ts`, `SHOAL_ASK_PASSCODE`) and fails closed when the passcode is unset. Keep it that way. The pages call `shoal` directly on the server.

## Commands
- `npm test`: core unit tests against recorded fixtures in `packages/core/test/fixtures` (no network).
- `npm run smoke`: builds the MCP server and calls every tool live over stdio. Run this after touching core or mcp.
- `npm run dev`: builds core, then runs the dashboard on :3210.
- `npm run build`: builds everything. The web app imports core's `dist`, so **rebuild core after editing it**.

## Data sources (unofficial, no key)
- `asx.api.markitdigital.com/asx-research/1.0`: the feed behind asx.com.au. Wrapped in `{ data }`. An unknown code returns 400. `securityType` 1 = shares, 7 = ETF.
- Yahoo `v8/finance/chart` for price history: needs a browser-like user agent. `^AXJO` is the ASX 200.
- No ETF holdings in either feed. Don't fake them.
- Overseas codes carry a market suffix (`AAPL.US`, `VOD.L`). See `MARKETS` in `normalise.ts`. They get quotes, history and search from Yahoo, with `priceAud` converted via `XXXAUD=X`. Fundamentals and announcements throw `NOT_SUPPORTED` for them. Never substitute data from somewhere else.

## Conventions
- Errors an agent might hit are `ShoalError` with a plain-English message saying what to do next.
- Percentages are rounded to 3 dp in normalisers, to save agent tokens.
- Price changes are price-only. Say so wherever a return is shown.
- UI: glass layers are `.glass-dark` (chrome), `.glass-pane` (content), `.card` (white frosted). Motion is CSS only, under 300ms for UI, and off under reduced-motion. Search (⌘K) opens with no animation on purpose.
