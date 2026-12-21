import type { Metadata } from "next";
import Link from "next/link";
import { toolCatalogue } from "@shoal/core";
import { REPO_URL } from "@/lib/shoal";
import { Card, CardTitle, PageHeader } from "@/components/ui";
import { JsonView } from "@/components/JsonView";

export const metadata: Metadata = { title: "Connect to Claude" };

const STEPS = [
  {
    title: "1. Build it",
    hint: "Needs Node 20 or later. About a minute.",
    code: `git clone ${REPO_URL}.git\ncd shoal\nnpm install\nnpm run build -w @shoal/core -w shoal-mcp`,
  },
  {
    title: "2. Add it to Claude Code",
    hint: "Run from inside the shoal folder so $(pwd) is the repo.",
    code: `claude mcp add shoal -- node "$(pwd)/packages/mcp/dist/index.js"`,
  },
];

const DESKTOP = {
  mcpServers: {
    shoal: { command: "node", args: ["/absolute/path/to/shoal/packages/mcp/dist/index.js"] },
  },
};

const PROMPTS = [
  "Is A200 or VAS cheaper to hold, and do they own the same companies?",
  "Which of the big four banks has the highest fully franked yield right now?",
  "Summarise BHP's price-sensitive announcements from the last month.",
  "How has CSL done over five years compared with the ASX 200?",
];

export default function ConnectPage() {
  const tools = toolCatalogue();
  return (
    <>
      <PageHeader
        title="Connect to Claude"
        subtitle="Shoal is a standard MCP server over stdio. It works with Claude Code, Claude Desktop and any other MCP client."
      />
      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-3">
          {STEPS.map((s, i) => (
            <Card key={s.title} i={i + 1}>
              <CardTitle title={s.title} hint={s.hint} />
              <pre className="overflow-x-auto rounded-[14px] bg-ink p-4 font-mono text-[12.5px] leading-relaxed text-mist-soft">{s.code}</pre>
            </Card>
          ))}
          <Card i={3}>
            <CardTitle title="Or Claude Desktop" hint="Settings → Developer → Edit config, then restart the app." />
            <div className="overflow-x-auto rounded-[14px] bg-ink p-4">
              <JsonView value={DESKTOP} />
            </div>
          </Card>
          <Card i={4}>
            <CardTitle title="Then ask it something" hint="Claude picks the tools itself." />
            <ul className="grid gap-2 sm:grid-cols-2">
              {PROMPTS.map((p) => (
                <li key={p} className="well rounded-[14px] p-3 text-[13px] leading-snug">&ldquo;{p}&rdquo;</li>
              ))}
            </ul>
          </Card>
        </div>

        <Card i={2} className="h-fit">
          <CardTitle title={`${tools.length} tools`} hint="All read-only. No API key, no account." />
          <ul className="flex flex-col gap-1">
            {tools.map((t) => (
              <li key={t.name}>
                <Link href={`/playground?tool=${t.name}`} className="block rounded-[12px] px-2.5 py-2 transition-colors hover:bg-ink/5">
                  <span className="block font-mono text-[12px] font-semibold">{t.name}</span>
                  <span className="mt-0.5 line-clamp-2 block text-[11.5px] leading-snug text-ink-faint">{t.description}</span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="well mt-4 rounded-[14px] p-3 text-[11.5px] leading-relaxed text-ink-soft">
            Data comes from the public feeds behind asx.com.au and Yahoo Finance, delayed about 20 minutes. It&apos;s market data, not financial advice.
          </p>
        </Card>
      </div>
    </>
  );
}
