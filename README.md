<div align="center">

# Shoal

**Live ASX market data for AI agents.**
An MCP server that lets Claude look up Australian stocks and ETFs, plus a dashboard where you can try every tool yourself.

![Shoal dashboard](docs/overview.png)

</div>

## What it does

Ask Claude *"Is A200 or VAS cheaper to hold?"* and it usually guesses from training data that's months old. With Shoal connected, it looks the answer up: today's price, the fund's fee, its franking, its one-year move.

Shoal is two things built on one core:

- **An MCP server** with six read-only tools. Install it once and Claude Code, Claude Desktop or any MCP client can query the ASX.
- **A dashboard** that runs the same tools: a market overview, a page for each security, side-by-side comparison, and a playground that shows the raw MCP request and response.
- **Ask Shoal**, a chat inside the dashboard. Claude answers questions in plain English using the same six tools, and shows each call as it makes it. Click any call to replay it in the playground.

The MCP server and dashboard need no API key. Only Ask calls Claude, so it needs `ANTHROPIC_API_KEY` on the server. Data is delayed about 20 minutes.

## The tools

| Tool | What it returns |
| --- | --- |
| `search_securities` | Companies and ETFs matching a name or partial code |
| `get_quote` | Price, daily change, bid/ask, day and 52-week range, volume, market cap |
| `get_fundamentals` | Companies: P/E, EPS, yield, last dividend with franking, 4 years of revenue and profit. ETFs: MER, fund size, NAV, premium/discount, distribution yield |
| `get_announcements` | Recent ASX announcements, with a price-sensitive filter |
| `get_price_history` | Daily closes over 1M–5Y with the range's high, low and move |
| `compare_securities` | 2–5 codes side by side |

The tools are written to be used by a model. Descriptions say when to reach for each one. Errors say what to do next (`"ZZZZ isn't listed on the ASX, or has been delisted."`). Numbers are rounded so the model doesn't spend tokens on fifteen decimal places. Anything that could mislead is flagged: price moves exclude dividends, and BHP reports in USD.

## Overseas shares

Shoal is built around the ASX, but quotes, price history, search and compare also work for overseas shares. Write the code with a market suffix: `AAPL.US`, `NASDAQ:NVDA`, `VOD.L` (London), `7203.T` (Tokyo), and also `.TO`, `.NZ`, `.HK`, `.DE`, `.PA` and `.AS`. Prices come in the market's own currency, with London pence converted to pounds, alongside an AUD figure at the latest exchange rate. Fees, dividends, franking and announcements come from the ASX's own feed, so they're ASX-only, and the tools say so plainly instead of guessing.

## Reports: research pages written by Claude

Connect Shoal to Claude Code and ask for a write-up, e.g. *"make me a Shoal report on five ASX picks for a beginner"*. Claude researches it with the data tools, then calls `publish_report`. That tool is only in the MCP server, and it saves the analysis to `~/.shoal/reports`. The dashboard shows it at `/reports`: a short answer, a five-year comparison chart, and a section per pick with why it's there, who it suits, what could go wrong, and live price, fees, yield and franking. The writing stays as it was on the day it was written. The numbers refresh every time you open the page. Codes are checked against the ASX before a report is saved.

## Connect it to Claude

```bash
git clone https://github.com/jakezcode/shoal.git
cd shoal
npm install
npm run build -w @shoal/core -w shoal-mcp

# Claude Code
claude mcp add shoal -- node "$(pwd)/packages/mcp/dist/index.js"
```

For Claude Desktop, add this to its config file (Settings → Developer → Edit config):

```json
{
  "mcpServers": {
    "shoal": { "command": "node", "args": ["/absolute/path/to/shoal/packages/mcp/dist/index.js"] }
  }
}
```

## Run the dashboard

```bash
npm run dev     # http://localhost:3210
```

Ask is private: it only answers requests that carry the passcode in `SHOAL_ASK_PASSCODE`, and with no passcode set it's off for everyone. To switch it on locally, put `ANTHROPIC_API_KEY=...` and `SHOAL_ASK_PASSCODE=...` in `apps/web/.env.local`. Ask uses Claude Opus 5.5 at low effort. Set `SHOAL_ASK_MODEL=claude-haiku-5-5` for a much cheaper demo. Each question is capped at six rounds of tool calls, and each visitor at 12 questions an hour (`SHOAL_ASK_PER_HOUR`, `SHOAL_ASK_PER_DAY`). On a public deploy, also set a monthly spend limit in the Claude Console.

| | |
| --- | --- |
| ![Security page](docs/security.png) | ![Playground](docs/playground.png) |

## How it's built

```
packages/core   Data client, normalisers and the tool catalogue  ← tools are defined once, here
packages/mcp    stdio MCP server: a loop over the catalogue
apps/web        Next.js 16 dashboard; /api/tools/[name] runs any tool over HTTP,
                /api/ask runs a streaming Claude tool-use loop over the same catalogue
```

The MCP server and the website read **the same tool list**, so what you run in the playground is exactly what an agent gets back. The core client caches each upstream request for 30 seconds and stores the promise. Twelve parallel lookups for CBA make one request per endpoint, not twelve.

The interface follows one reference, a frosted-glass admin dashboard: dark glass for the chrome, a lighter pane for content, and near-white cards on a moving teal background. The charts are hand-written SVG drawn at real pixel width, so the text stays sharp. Motion is CSS only and kept short. ⌘K search opens with no animation at all, because something you use constantly shouldn't make you wait.

## Testing

```bash
npm test        # 27 unit tests on recorded API responses: no network, runs in CI
npm run smoke   # starts the real MCP server and calls every tool against live data
```

## Built with Claude Code

This was built in one session with [Claude Code](https://claude.com/claude-code). I chose what it should be and how it should look, and checked the result in a browser at desktop and phone sizes. The agent wrote the code against those decisions. `CLAUDE.md` holds the notes that keep future agent sessions consistent.

## Data and caveats

Shoal reads the public, unofficial feeds behind asx.com.au and Yahoo Finance. Either could change without notice. Prices are delayed about 20 minutes, ASX public holidays aren't modelled, and ETF holdings aren't available from either feed. This is market data for building and learning, **not financial advice**.

## Licence

MIT
