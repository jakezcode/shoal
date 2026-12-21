import Link from "next/link";
import type { Metadata } from "next";
import { TerminalSquare } from "lucide-react";
import { ShoalError, type Fundamentals, type Quote } from "@shoal/core";
import { shoal } from "@/lib/shoal";
import { compact, money, pct } from "@/lib/format";
import { normaliseTicker } from "@shoal/core";
import { Card, CardTitle, Delta, PageHeader } from "@/components/ui";
import { CompareChart, SERIES_COLOURS, type Series } from "@/components/CompareChart";
import { TickerPicker } from "@/components/TickerPicker";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Compare" };

type Row = { quote: Quote; fundamentals: Fundamentals | null; oneYearChangePercent: number | null };

const DEFAULT = ["VAS", "A200", "IOZ"];

function parse(t: string | string[] | undefined): string[] {
  const raw = (Array.isArray(t) ? t.join(",") : (t ?? "")).toUpperCase();
  const valid = (x: string) => {
    try {
      return normaliseTicker(x);
    } catch {
      return null;
    }
  };
  const list = [...new Set(raw.split(/[,\s]+/).map(valid).filter((x): x is string => x !== null))].slice(0, 5);
  return list.length >= 2 ? list : DEFAULT;
}

export default async function ComparePage({ searchParams }: { searchParams: Promise<{ t?: string | string[] }> }) {
  const tickers = parse((await searchParams).t);

  let rows: Row[] = [];
  let error: string | null = null;
  try {
    rows = await shoal.compare(tickers);
  } catch (err) {
    error = err instanceof ShoalError ? err.message : "The data feed didn't answer. Try again in a moment.";
  }
  const series: Series[] = (
    await Promise.all(
      rows.map((r) =>
        shoal
          .history(r.quote.ticker, "1y")
          .then((h) => ({ ticker: r.quote.ticker, dates: h.points.map((p) => p.date), values: h.points.map((p) => p.close) }))
          .catch(() => null),
      ),
    )
  ).filter((s): s is Series => s !== null);

  const allEtf = rows.length > 0 && rows.every((r) => r.fundamentals?.kind === "etf");

  const metrics: Array<{ label: string; get: (r: Row) => React.ReactNode; best?: (rows: Row[]) => number | null }> = [
    { label: "Price", get: (r) => money(r.quote.price, r.quote.currency) },
    ...(rows.some((r) => r.quote.currency !== "AUD") ? [{ label: "Price in AUD", get: (r: Row) => money(r.quote.priceAud) }] : []),
    { label: "Today", get: (r) => <Delta value={r.quote.changePercent} size="sm" /> },
    { label: "1-year move (price only)", get: (r) => pct(r.oneYearChangePercent, 1), best: bestBy((r) => r.oneYearChangePercent, "max") },
    allEtf
      ? { label: "Fee (MER)", get: (r) => (r.fundamentals?.kind === "etf" && r.fundamentals.mer != null ? `${r.fundamentals.mer.toFixed(2)}%` : "—"), best: bestBy((r) => (r.fundamentals?.kind === "etf" ? r.fundamentals.mer : null), "min") }
      : { label: "P/E", get: (r) => (r.fundamentals?.kind === "equity" && r.fundamentals.peRatio != null ? `${r.fundamentals.peRatio.toFixed(1)}×` : "—") },
    {
      label: "Yield",
      get: (r) => pct(r.fundamentals?.kind === "etf" ? r.fundamentals.distributionYieldPercent : r.fundamentals?.dividendYieldPercent, 2, false),
      best: bestBy((r) => (r.fundamentals?.kind === "etf" ? r.fundamentals.distributionYieldPercent : r.fundamentals?.dividendYieldPercent ?? null), "max"),
    },
    {
      label: "Franking",
      get: (r) => {
        const d = r.fundamentals?.kind === "etf" ? r.fundamentals.lastDistribution : r.fundamentals?.lastDividend;
        return d?.frankingPercent != null ? `${Math.round(d.frankingPercent)}%` : "—";
      },
    },
    {
      label: allEtf ? "Fund size" : "Market cap",
      get: (r) => compact(r.fundamentals?.kind === "etf" ? r.fundamentals.netAssets : r.quote.marketCap, "$"),
    },
    ...(allEtf ? [{ label: "Tracks", get: (r: Row) => (r.fundamentals?.kind === "etf" ? r.fundamentals.trackingIndex ?? "—" : "—") }] : []),
  ];

  return (
    <>
      <PageHeader title="Compare" subtitle="Up to five codes side by side, ASX or overseas (AAPL.US, VOD.L). Every line starts at 100 a year ago.">
        <Link href={`/playground?tool=compare_securities&tickers=${tickers.join(",")}`} className="btn btn-ink">
          <TerminalSquare className="size-4" /> Same call in playground
        </Link>
      </PageHeader>

      <div className="rise px-3 pb-4 sm:px-4" style={{ "--i": 1 } as React.CSSProperties}>
        <TickerPicker tickers={tickers} />
      </div>

      {error ? (
        <Card i={2}>
          <p className="text-[14px] font-semibold">Couldn&apos;t compare those</p>
          <p className="mt-1 text-[13px] text-ink-soft">{error}</p>
        </Card>
      ) : (
        <>
          <Card i={2}>
            <CompareChart series={series} />
          </Card>
          <Card i={3} className="mt-3 !px-2 !pb-2 sm:!px-3">
            <div className="px-2">
              <CardTitle title="Side by side" hint="The best value in a row is highlighted where better is clear-cut." />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-[13px]">
                <thead>
                  <tr>
                    <th className="w-44" />
                    {rows.map((r, k) => (
                      <th key={r.quote.ticker} className="px-3 pb-3 text-left align-bottom">
                        <Link href={`/s/${r.quote.ticker}`} className="group flex items-center gap-2">
                          <i className="size-2.5 shrink-0 rounded-full" style={{ background: SERIES_COLOURS[k] }} />
                          <span>
                            <span className="block text-[14px] font-semibold group-hover:underline">{r.quote.ticker}</span>
                            <span className="block max-w-[180px] truncate text-[11px] font-normal text-ink-faint">{r.quote.name}</span>
                          </span>
                        </Link>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {metrics.map((m) => {
                    const best = m.best?.(rows);
                    return (
                      <tr key={m.label} className="border-t border-ink/6">
                        <td className="px-3 py-2.5 text-[12px] text-ink-faint">{m.label}</td>
                        {rows.map((r, k) => (
                          <td key={r.quote.ticker} className="num px-3 py-2.5 font-medium">
                            <span className={best === k ? "rounded-md bg-tide/30 px-1.5 py-0.5 font-semibold" : ""}>{m.get(r)}</span>
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </>
  );
}

function bestBy(get: (r: Row) => number | null, dir: "min" | "max") {
  return (rows: Row[]): number | null => {
    const values = rows.map(get);
    const present = values.filter((v): v is number => v != null);
    // When every value ties there's no winner to point at.
    if (present.length < 2 || present.every((v) => v === present[0])) return null;
    const target = dir === "max" ? Math.max(...present) : Math.min(...present);
    return values.indexOf(target);
  };
}
