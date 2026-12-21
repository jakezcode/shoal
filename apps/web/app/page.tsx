import Link from "next/link";
import { ArrowRight, Plug, Sparkles, TerminalSquare } from "lucide-react";
import type { PriceHistory, Quote } from "@shoal/core";
import { shoal, WATCHLIST } from "@/lib/shoal";
import { compact, greeting, money, sydneyToday } from "@/lib/format";
import { Card, CardTitle, Delta, PageHeader, Ring, Sparkline, TickerBadge } from "@/components/ui";
import { PriceChart } from "@/components/PriceChart";

export const dynamic = "force-dynamic";

type Row = { quote: Quote; spark: number[] };

async function loadWatchlist(): Promise<Row[]> {
  const rows = await Promise.all(
    WATCHLIST.map(async (t) => {
      const [quote, hist] = await Promise.all([
        shoal.quote(t).catch(() => null),
        shoal.history(t, "1mo").catch(() => null),
      ]);
      return quote ? { quote, spark: hist?.points.map((p) => p.close) ?? [] } : null;
    }),
  );
  return rows.filter((r): r is Row => r !== null);
}

export default async function Overview() {
  const [rows, index] = await Promise.all([
    loadWatchlist(),
    shoal.history("^AXJO", "1y").catch(() => null) as Promise<PriceHistory | null>,
  ]);

  const byMove = [...rows].sort((a, b) => b.quote.changePercent - a.quote.changePercent);
  const best = byMove[0];
  const worst = byMove[byMove.length - 1];
  const up = rows.filter((r) => r.quote.changePercent > 0.005).length;
  const down = rows.filter((r) => r.quote.changePercent < -0.005).length;
  const flat = rows.length - up - down;

  const pts = index?.points ?? [];
  const indexLast = pts.at(-1)?.close ?? null;
  const indexPrev = pts.at(-2)?.close ?? null;
  const indexDay = indexLast && indexPrev ? ((indexLast - indexPrev) / indexPrev) * 100 : null;

  return (
    <>
      <PageHeader
        title={greeting()}
        subtitle={`${sydneyToday()} · prices delayed ~20 min · ${rows.length} securities on watch`}
      >
        <Link href="/connect" className="btn btn-glass">
          <Plug className="size-4" /> Connect to Claude
        </Link>
        <Link href="/playground" className="btn btn-ink">
          <TerminalSquare className="size-4" /> Open playground
        </Link>
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Card i={1} className="!p-4">
          <p className="text-[11.5px] font-medium text-ink-faint">S&amp;P/ASX 200</p>
          <p className="num mt-2 text-[26px] font-semibold tracking-[-0.02em]">
            {indexLast ? Math.round(indexLast).toLocaleString("en-AU") : "—"}
          </p>
          <div className="mt-1 flex items-center gap-2 text-[11.5px] text-ink-faint">
            <Delta value={indexDay} size="sm" /> last session
          </div>
        </Card>
        {[best, worst].map((r, k) =>
          r ? (
            <Link key={r.quote.ticker} href={`/s/${r.quote.ticker}`} className="card rise rounded-[20px] p-4" style={{ "--i": 2 + k } as React.CSSProperties}>
              <p className="text-[11.5px] font-medium text-ink-faint">{k === 0 ? "Best on watch today" : "Worst on watch today"}</p>
              <div className="mt-2 flex items-center gap-2.5">
                <TickerBadge ticker={r.quote.ticker} />
                <p className="num text-[22px] font-semibold tracking-[-0.02em]">{money(r.quote.price)}</p>
              </div>
              <div className="mt-1.5 flex items-center gap-2 text-[11.5px] text-ink-faint">
                <Delta value={r.quote.changePercent} size="sm" />
                <span className="truncate">{r.quote.name}</span>
              </div>
            </Link>
          ) : null,
        )}
        <Link href="/ask" className="card rise flex flex-col rounded-[20px] p-4" style={{ "--i": 4 } as React.CSSProperties}>
          <p className="flex items-center gap-1.5 text-[11.5px] font-medium text-ink-faint">
            <Sparkles className="size-3.5 text-tide-deep" /> Ask Shoal
          </p>
          <p className="mt-2 text-[15px] leading-snug font-semibold tracking-[-0.01em]">
            &ldquo;Which big bank has the best franked yield?&rdquo;
          </p>
          <p className="mt-auto flex items-center gap-1 pt-2 text-[11.5px] text-ink-faint">
            Claude answers from live data <ArrowRight className="size-3" />
          </p>
        </Link>
      </div>

      <div className="mt-3 grid gap-3 xl:grid-cols-[minmax(0,1fr)_300px]">
        <Card i={5}>
          <PriceChart ticker="^AXJO" initial={index} title="S&P/ASX 200 index" />
        </Card>
        <Card i={6} className="flex flex-col">
          <CardTitle title="Breadth" hint="How many on the watchlist rose today" />
          <div className="grid flex-1 place-items-center py-2">
            <Ring value={rows.length ? (up / rows.length) * 100 : 0} label="rising" />
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {[
              ["Up", up, "text-up"],
              ["Down", down, "text-down"],
              ["Flat", flat, "text-ink-soft"],
            ].map(([label, n, cls]) => (
              <div key={label as string} className="well rounded-[12px] py-2 text-center">
                <p className={`num text-[16px] font-semibold ${cls}`}>{n}</p>
                <p className="text-[10.5px] text-ink-faint">{label}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card i={7} className="mt-3 !px-2 !pb-2 sm:!px-3">
        <div className="px-2">
          <CardTitle title="Watchlist" hint="The ASX's biggest names and two core ETFs. Click a row for the full picture." />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-[13px]">
            <thead>
              <tr className="text-left text-[11px] font-medium text-ink-faint">
                <th className="px-3 pb-2 font-medium">Security</th>
                <th className="px-3 pb-2 font-medium">1 month</th>
                <th className="px-3 pb-2 text-right font-medium">Price</th>
                <th className="px-3 pb-2 text-right font-medium">Today</th>
                <th className="px-3 pb-2 text-right font-medium">Market cap</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {rows.map(({ quote: q, spark }) => (
                <tr key={q.ticker} className="group relative border-t border-ink/6 transition-colors hover:bg-white/50">
                  <td className="px-3 py-2.5">
                    <Link href={`/s/${q.ticker}`} className="flex items-center gap-3 after:absolute after:inset-0 after:content-['']">
                      <TickerBadge ticker={q.ticker} />
                      <span className="min-w-0">
                        <span className="block max-w-[260px] truncate font-medium">{q.name}</span>
                        <span className="block text-[11.5px] text-ink-faint">{q.kind === "etf" ? "ETF" : q.industry}</span>
                      </span>
                    </Link>
                  </td>
                  <td className="px-3 py-2.5">
                    <Sparkline points={spark} />
                  </td>
                  <td className="num px-3 py-2.5 text-right font-semibold">{money(q.price)}</td>
                  <td className="px-3 py-2.5 text-right">
                    <Delta value={q.changePercent} size="sm" />
                  </td>
                  <td className="num px-3 py-2.5 text-right text-ink-soft">{compact(q.marketCap, "$")}</td>
                  <td className="pr-3 text-ink-faint">
                    <ArrowRight className="size-4 opacity-0 transition-opacity group-hover:opacity-100" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
