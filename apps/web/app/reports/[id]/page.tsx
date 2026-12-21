import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowUpRight, Info, TriangleAlert, Users } from "lucide-react";
import type { Fundamentals, PriceHistory, Quote } from "@shoal/core";
import { getReport } from "@shoal/core/reports";
import { shoal } from "@/lib/shoal";
import { compact, money, pct } from "@/lib/format";
import { Card, CardTitle, Delta, Sparkline, TickerBadge } from "@/components/ui";
import { CompareChart, SERIES_COLOURS, type Series } from "@/components/CompareChart";
import { Prose } from "@/components/Prose";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const report = await getReport((await params).id);
  return { title: report?.title ?? "Report" };
}

type Live = { quote: Quote | null; fundamentals: Fundamentals | null; history: PriceHistory | null };

function yieldOf(f: Fundamentals | null) {
  if (!f) return null;
  return f.kind === "etf" ? f.distributionYieldPercent : f.dividendYieldPercent;
}
function frankingOf(f: Fundamentals | null) {
  if (!f) return null;
  return (f.kind === "etf" ? f.lastDistribution : f.lastDividend)?.frankingPercent ?? null;
}

export default async function ReportPage({ params }: Props) {
  const report = await getReport((await params).id);
  if (!report) notFound();

  // The analysis is frozen at writing time; the numbers beside it are fetched fresh on every view.
  const live: Live[] = await Promise.all(
    report.picks.map(async (p) => {
      const [quote, fundamentals, history] = await Promise.all([
        shoal.quote(p.ticker).catch(() => null),
        // ASX-only; overseas picks show price and chart alone.
        shoal.fundamentals(p.ticker).catch(() => null),
        shoal.history(p.ticker, "5y").catch(() => null),
      ]);
      return { quote, fundamentals, history };
    }),
  );

  const series: Series[] = report.picks.flatMap((p, i) => {
    const h = live[i]?.history;
    return h ? [{ ticker: p.ticker, dates: h.points.map((x) => x.date), values: h.points.map((x) => x.close) }] : [];
  });

  const written = new Date(report.createdAt).toLocaleDateString("en-AU", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Australia/Sydney",
  });

  return (
    <>
      <div className="rise px-3 pt-3 pb-5 sm:px-4 sm:pt-4">
        <Link href="/reports" className="text-[12px] font-medium text-mist-soft hover:text-white">
          ← All reports
        </Link>
        <h1 className="mt-2 max-w-3xl text-[26px] leading-tight font-semibold tracking-[-0.02em] text-white sm:text-[32px]">{report.title}</h1>
        <p className="mt-2 max-w-3xl text-[13px] text-mist-soft">
          &ldquo;{report.question}&rdquo; · Written {written} by Claude from live Shoal data
        </p>
      </div>

      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card i={1}>
          <p className="text-[11.5px] font-semibold tracking-[0.1em] text-ink-faint uppercase">The short answer</p>
          <Prose text={report.summary} className="mt-2 !text-[15px] !text-ink" />
          {report.intro && <Prose text={report.intro} className="mt-4 border-t border-ink/8 pt-4" />}
        </Card>
        <Card i={2} className="!px-2 !pb-2">
          <div className="px-3">
            <CardTitle title="At a glance" hint="Live numbers" />
          </div>
          <ul>
            {report.picks.map((p, i) => {
              const q = live[i]?.quote;
              return (
                <li key={p.ticker}>
                  <a href={`#${p.ticker}`} className="flex items-center gap-3 rounded-[14px] px-3 py-2 transition-colors hover:bg-white/50">
                    <i className="size-2.5 shrink-0 rounded-full" style={{ background: SERIES_COLOURS[i % SERIES_COLOURS.length] }} />
                    <span className="w-12 text-[13px] font-semibold">{p.ticker}</span>
                    <span className="num flex-1 text-[13px]">{money(q?.price, q?.currency)}</span>
                    <Delta value={live[i]?.history?.changePercent ?? null} size="sm" />
                  </a>
                </li>
              );
            })}
          </ul>
          <p className="px-3 pt-1 pb-2 text-[11px] text-ink-faint">Change is over five years, price only.</p>
        </Card>
      </div>

      {series.length > 1 && (
        <Card i={3} className="mt-3">
          <CardTitle title="Five years side by side" hint="Each line starts at 100. Price only: dividends and franking come on top." />
          <CompareChart series={series} label="5 years, price only" />
        </Card>
      )}

      <div className="mt-3 flex flex-col gap-3">
        {report.picks.map((p, i) => {
          const { quote: q, fundamentals: f, history: h } = live[i] ?? { quote: null, fundamentals: null, history: null };
          const fee = f?.kind === "etf" ? (f.mer != null ? `${f.mer.toFixed(2)}% a year` : "—") : f?.kind === "equity" && f.peRatio != null ? `${f.peRatio.toFixed(1)}×` : "—";
          return (
            <Card key={p.ticker} i={4 + i} as="article" className="scroll-mt-4 !p-0">
              <div id={p.ticker} className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_300px]">
                <div className="p-5 sm:p-6">
                  <div className="flex items-start gap-3">
                    <span className="num mt-1 text-[12px] font-semibold text-ink-faint">{String(i + 1).padStart(2, "0")}</span>
                    <TickerBadge ticker={p.ticker} size="lg" />
                    <div className="min-w-0">
                      <h2 className="text-[18px] leading-snug font-semibold tracking-[-0.01em]">{q?.name ?? p.ticker}</h2>
                      <p className="mt-0.5 text-[13px] text-ink-soft">{p.headline}</p>
                    </div>
                  </div>
                  <Prose text={p.why} className="mt-5" />
                  <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    <div className="well rounded-[14px] p-3.5">
                      <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-ink">
                        <Users className="size-3.5 text-tide-deep" /> Suits
                      </p>
                      <p className="mt-1.5 text-[13px] leading-relaxed text-ink-soft">{p.suits}</p>
                    </div>
                    <div className="rounded-[14px] border border-[oklch(56%_0.19_25/0.18)] bg-[oklch(56%_0.19_25/0.05)] p-3.5">
                      <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-ink">
                        <TriangleAlert className="size-3.5 text-down" /> What could go wrong
                      </p>
                      <ul className="mt-1.5 flex flex-col gap-1">
                        {p.risks.map((r) => (
                          <li key={r} className="flex gap-2 text-[13px] leading-relaxed text-ink-soft">
                            <span className="mt-[0.6em] size-1 shrink-0 rounded-full bg-down/60" />
                            {r}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>

                <aside className="border-t border-ink/8 p-5 sm:p-6 lg:border-t-0 lg:border-l">
                  <p className="text-[11.5px] font-medium text-ink-faint">Live price</p>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="num text-[26px] font-semibold tracking-[-0.02em]">{money(q?.price, q?.currency)}</span>
                    <Delta value={q?.changePercent ?? null} size="sm" />
                  </div>
                  <Sparkline points={h?.points.map((x) => x.close) ?? []} className="mt-3 h-14 w-full" />
                  <p className="mt-1 text-[11px] text-ink-faint">5 years · {pct(h?.changePercent ?? null, 1)} price only</p>
                  <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3 text-[12px]">
                    <div>
                      <dt className="text-ink-faint">{f?.kind === "etf" ? "Fee (MER)" : "P/E"}</dt>
                      <dd className="num font-semibold">{fee}</dd>
                    </div>
                    <div>
                      <dt className="text-ink-faint">Yield</dt>
                      <dd className="num font-semibold">{pct(yieldOf(f), 2, false)}</dd>
                    </div>
                    <div>
                      <dt className="text-ink-faint">Franking</dt>
                      <dd className="num font-semibold">{frankingOf(f) != null ? `${Math.round(frankingOf(f)!)}%` : "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-ink-faint">{f?.kind === "etf" ? "Fund size" : "Market cap"}</dt>
                      <dd className="num font-semibold">{compact(f?.kind === "etf" ? f.netAssets : q?.marketCap, "$")}</dd>
                    </div>
                  </dl>
                  <Link href={`/s/${p.ticker}`} className="btn btn-glass mt-5 h-8 w-full justify-center text-[12px]">
                    Full {p.ticker} page <ArrowUpRight className="size-3.5" />
                  </Link>
                </aside>
              </div>
            </Card>
          );
        })}
      </div>

      {report.considerations && report.considerations.length > 0 && (
        <Card i={4 + report.picks.length} className="mt-3">
          <CardTitle title="Worth keeping in mind" />
          <ul className="grid gap-2 sm:grid-cols-2">
            {report.considerations.map((c) => (
              <li key={c} className="well rounded-[14px] p-3.5 text-[13px] leading-relaxed text-ink-soft">
                <Prose text={c} className="!text-[13px]" />
              </li>
            ))}
          </ul>
        </Card>
      )}

      <p className="rise mx-auto mt-5 mb-2 flex max-w-2xl items-start gap-2 px-4 text-center text-[11.5px] leading-relaxed text-mist-soft">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        Written by an AI from public market data on {written}. It&apos;s research to help you think, not personal financial advice. Prices are delayed about 20 minutes, and past returns don&apos;t predict future ones.
      </p>
    </>
  );
}
