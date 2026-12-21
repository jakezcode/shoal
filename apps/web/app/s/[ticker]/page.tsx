import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ExternalLink, GitCompareArrows, TerminalSquare } from "lucide-react";
import { ShoalError, type EquityFundamentals, type EtfFundamentals, type Fundamentals } from "@shoal/core";
import { shoal } from "@/lib/shoal";
import { compact, currencySymbol, dateTime, money, pct, price, shortDate } from "@/lib/format";
import { Card, CardTitle, Delta, RangeBar, Ring, Stat, TickerBadge } from "@/components/ui";
import { PriceChart } from "@/components/PriceChart";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ ticker: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { ticker } = await params;
  return { title: decodeURIComponent(ticker).toUpperCase() };
}

export default async function SecurityPage({ params }: Props) {
  const { ticker: raw } = await params;
  const quote = await shoal.quote(decodeURIComponent(raw)).catch((err) => {
    if (err instanceof ShoalError && err.code !== "UPSTREAM") notFound();
    throw err;
  });
  const t = quote.ticker;
  const overseas = quote.market !== "ASX";
  const cur = quote.currency;
  // Fundamentals and announcements are ASX-only, so overseas pages skip those calls.
  const [fundamentals, history, news] = await Promise.all([
    overseas ? null : shoal.fundamentals(t).catch(() => null),
    shoal.history(t, "1y").catch(() => null),
    overseas ? null : shoal.announcements(t, { count: 8 }).catch(() => null),
  ]);

  const etf = fundamentals?.kind === "etf" ? fundamentals : null;
  const eq = fundamentals?.kind === "equity" ? fundamentals : null;
  const compareWith = overseas ? ["IVV", "VGS"] : etf ? ["VAS", "A200", "IOZ"] : ["CBA", "NAB", "BHP"];
  const peers = [t, ...compareWith.filter((x) => x !== t)].slice(0, 3).join(",");

  return (
    <>
      <div className="rise flex flex-wrap items-end justify-between gap-4 px-3 pt-3 pb-5 sm:px-4 sm:pt-4">
        <div className="flex min-w-0 items-center gap-4">
          <TickerBadge ticker={t} size="lg" />
          <div className="min-w-0">
            <h1 className="truncate text-[24px] font-semibold tracking-[-0.02em] text-white sm:text-[28px]">{quote.name}</h1>
            <p className="mt-0.5 truncate text-[13px] text-mist-soft">
              {overseas
                ? `${quote.kind === "etf" ? "ETF" : "Shares"} · ${quote.market} · priced in ${cur}`
                : etf
                  ? `ETF · tracks ${etf.trackingIndex ?? "an index"}`
                  : [...new Set([quote.sector, quote.industry].filter(Boolean))].join(" · ") || "ASX-listed"}
              {quote.listedOn && ` · listed ${new Date(quote.listedOn).getFullYear()}`}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/compare?t=${peers}`} className="btn btn-glass">
            <GitCompareArrows className="size-4" /> Compare
          </Link>
          <Link href={`/playground?tool=get_quote&ticker=${t}`} className="btn btn-ink">
            <TerminalSquare className="size-4" /> Call in playground
          </Link>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <Card i={1} className="!p-4">
          <p className="text-[11.5px] font-medium text-ink-faint">Last price</p>
          <p className="num mt-1.5 text-[30px] font-semibold leading-none tracking-[-0.03em]">{money(quote.price, cur)}</p>
          <div className="mt-2 flex items-center gap-2 text-[11.5px] text-ink-faint">
            <Delta value={quote.changePercent} size="sm" />
            <span className="num">
              {quote.change >= 0 ? "+" : "−"}
              {currencySymbol(cur)}
              {Math.abs(quote.change).toFixed(2)} · {overseas && quote.lastTradeAt ? `last trade ${dateTime(quote.lastTradeAt)}` : dateTime(quote.fetchedAt)}
            </span>
          </div>
        </Card>
        <Card i={2} className="!p-4">
          <div className="flex justify-between text-[11.5px] font-medium text-ink-faint">
            <span>Day range</span>
            {!overseas && <span className="num">bid {price(quote.bid)} · ask {price(quote.ask)}</span>}
          </div>
          <RangeBar low={quote.dayLow} high={quote.dayHigh} value={quote.price} />
          <div className="num mt-2 flex justify-between text-[12px] font-semibold">
            <span>{money(quote.dayLow, cur)}</span>
            <span>{money(quote.dayHigh, cur)}</span>
          </div>
        </Card>
        <Card i={3} className="!p-4">
          <p className="text-[11.5px] font-medium text-ink-faint">52-week range</p>
          <RangeBar low={quote.week52Low} high={quote.week52High} value={quote.price} />
          <div className="num mt-2 flex justify-between text-[12px] font-semibold">
            <span>{money(quote.week52Low, cur)}</span>
            <span>{money(quote.week52High, cur)}</span>
          </div>
        </Card>
        <Card i={4} className="!p-4">
          <div className="grid grid-cols-2 gap-3">
            {overseas ? (
              <Stat label="In Australian dollars" value={money(quote.priceAud)} note="at today's rate" />
            ) : (
              <Stat label="Market cap" value={compact(quote.marketCap, "$")} />
            )}
            <Stat
              label="Volume"
              value={compact(quote.volume)}
              note={quote.averageVolume ? `avg ${compact(quote.averageVolume)}` : undefined}
            />
          </div>
          <p className="mt-3 text-[11px] text-ink-faint">{overseas ? "Volume is the latest session." : "Volume is today so far."}</p>
        </Card>
      </div>

      <div className="mt-3 grid gap-3 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Card i={5}>
          <PriceChart ticker={t} initial={history} />
        </Card>
        <Card i={6}>
          {fundamentals ? (
            <FundamentalsPanel f={fundamentals} />
          ) : overseas ? (
            <>
              <CardTitle title="Overseas share" />
              <p className="text-[13px] leading-relaxed text-ink-soft">
                Shoal has live prices and charts for overseas shares. Fees, dividends, franking and announcements come from the ASX&apos;s own data, so they&apos;re ASX-only.
              </p>
              <p className="mt-3 text-[13px] leading-relaxed text-ink-soft">
                Prices are in {cur}. Change over a period moves with the exchange rate too, once you count it in Australian dollars.
              </p>
            </>
          ) : (
            <p className="text-[13px] text-ink-faint">No fundamentals for this security.</p>
          )}
        </Card>
      </div>

      <div className={"mt-3 grid gap-3 " + ((eq && eq.financials.length > 0) || etf ? "xl:grid-cols-[320px_minmax(0,1fr)]" : "")}>
        {eq && eq.financials.length > 0 ? (
          <Card i={7}>
            <Financials f={eq} />
          </Card>
        ) : etf ? (
          <Card i={7}>
            <EtfRisk f={etf} />
          </Card>
        ) : null}
        {!overseas && (
        <Card i={8} className="!pb-3">
          <CardTitle title="Announcements" hint="Newest first. Price-sensitive ones are marked.">
            {news && (
              <a href={news.url} target="_blank" rel="noreferrer" className="btn btn-glass h-8 px-3 text-[12px]">
                All on asx.com.au <ExternalLink className="size-3.5" />
              </a>
            )}
          </CardTitle>
          {news && news.items.length > 0 ? (
            <ul className="-mx-2">
              {news.items.map((a) => (
                <li key={a.date + a.headline} className="flex items-start gap-3 rounded-[12px] px-2 py-2.5">
                  <span className="num w-14 shrink-0 pt-px text-[11.5px] text-ink-faint">{shortDate(a.date)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-medium leading-snug">{a.headline}</span>
                    <span className="mt-0.5 block text-[11px] text-ink-faint">
                      {a.type}
                      {a.fileSize ? ` · ${a.fileSize}` : ""}
                    </span>
                  </span>
                  {a.priceSensitive && (
                    <span className="shrink-0 rounded-full bg-[oklch(56%_0.19_25/0.1)] px-2 py-0.5 text-[10.5px] font-semibold text-down">
                      Price-sensitive
                    </span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-ink-faint">No recent announcements.</p>
          )}
        </Card>
        )}
      </div>
    </>
  );
}

function FundamentalsPanel({ f }: { f: Fundamentals }) {
  if (f.kind === "etf") {
    const d = f.lastDistribution;
    return (
      <>
        <CardTitle title="Fund" hint={f.fundType ?? undefined} />
        <div className="grid grid-cols-2 gap-x-4 gap-y-4">
          <Stat label="Fee (MER)" value={f.mer != null ? `${f.mer.toFixed(2)}% p.a.` : "—"} note={f.mer != null ? `$${(f.mer * 100).toFixed(0)} a year per $10k` : undefined} />
          <Stat label="Fund size" value={compact(f.netAssets, "$")} />
          <Stat label="NAV" value={money(f.nav)} />
          <Stat label="Premium / discount" value={pct(f.premiumDiscountPercent)} note="1-month average" />
          <Stat label="Distribution yield" value={pct(f.distributionYieldPercent, 2, false)} />
          <Stat label="Return YTD" value={pct(f.returnYearToDatePercent)} />
        </div>
        {d && <Distribution label="Last distribution" amount={d.amount} currency={d.currency} franking={d.frankingPercent} paid={d.payDate} />}
      </>
    );
  }
  const d = f.lastDividend;
  return (
    <>
      <CardTitle title="Valuation" hint={f.reportingCurrency !== "AUD" ? `Reports in ${f.reportingCurrency}` : "Trailing twelve months"} />
      <div className="grid grid-cols-2 gap-x-4 gap-y-4">
        <Stat label="P/E ratio" value={f.peRatio != null ? `${f.peRatio.toFixed(1)}×` : "—"} />
        <Stat label="EPS" value={f.earningsPerShare != null ? `${f.reportingCurrency === "AUD" ? "$" : f.reportingCurrency + " "}${price(f.earningsPerShare)}` : "—"} />
        <Stat label="Dividend yield" value={pct(f.dividendYieldPercent, 2, false)} />
        <Stat label="Shares on issue" value={compact(f.sharesOutstanding)} />
      </div>
      {d && <Distribution label="Last dividend" amount={d.amount} currency={d.currency} franking={d.frankingPercent} paid={d.payDate} />}
    </>
  );
}

function Distribution({
  label,
  amount,
  currency,
  franking,
  paid,
}: {
  label: string;
  amount: number;
  currency: string;
  franking: number | null;
  paid: string | null;
}) {
  return (
    <div className="well mt-5 flex items-center gap-4 rounded-[14px] p-3">
      <Ring value={franking ?? 0} label="franked" size={88} />
      <div className="min-w-0">
        <p className="text-[11.5px] font-medium text-ink-faint">{label}</p>
        <p className="num text-[17px] font-semibold">
          {currency === "AUD" ? "$" : `${currency} `}
          {amount.toFixed(4).replace(/0{1,2}$/, "")}
        </p>
        {paid && <p className="text-[11px] text-ink-faint">paid {shortDate(paid)} {new Date(paid).getFullYear()}</p>}
      </div>
    </div>
  );
}

function Financials({ f }: { f: EquityFundamentals }) {
  const rows = [...f.financials].reverse();
  const max = Math.max(...rows.map((r) => Math.max(r.revenue, r.netIncome)));
  const cur = rows[0]?.currency ?? "AUD";
  return (
    <>
      <CardTitle title="Revenue and profit" hint={`Full years, ${cur}`} />
      <div className="flex h-40 items-end gap-3">
        {rows.map((r) => (
          <div key={r.period} className="flex flex-1 flex-col items-center gap-1.5">
            <div className="flex h-32 w-full items-end justify-center gap-1">
              <div className="w-3.5 rounded-t-[5px] bg-tide-deep/35" style={{ height: `${(r.revenue / max) * 100}%` }} title={`Revenue ${compact(r.revenue)}`} />
              <div className="w-3.5 rounded-t-[5px] bg-tide-deep" style={{ height: `${(Math.max(r.netIncome, 0) / max) * 100}%` }} title={`Net income ${compact(r.netIncome)}`} />
            </div>
            <span className="num text-[10.5px] text-ink-faint">{r.period.replace(/A$/, "")}</span>
          </div>
        ))}
      </div>
      <div className="mt-3 flex gap-4 text-[11px] text-ink-faint">
        <span className="flex items-center gap-1.5"><i className="size-2 rounded-sm bg-tide-deep/35" /> Revenue {compact(rows.at(-1)?.revenue)}</span>
        <span className="flex items-center gap-1.5"><i className="size-2 rounded-sm bg-tide-deep" /> Net income {compact(rows.at(-1)?.netIncome)}</span>
      </div>
    </>
  );
}

function EtfRisk({ f }: { f: EtfFundamentals }) {
  return (
    <>
      <CardTitle title="How it behaves" hint="Measured against its index" />
      <div className="grid grid-cols-2 gap-4">
        <Stat label="Beta" value={f.beta?.toFixed(2) ?? "—"} note="1.00 moves with the market" />
        <Stat label="Tracking error" value={f.trackingError != null ? `${f.trackingError.toFixed(2)}%` : "—"} note="Lower is tighter" />
      </div>
      <p className="well mt-5 rounded-[14px] p-3 text-[12px] leading-relaxed text-ink-soft">
        Holdings aren&apos;t in the ASX feed. The issuer&apos;s fund page lists the top ten and the sector split.
      </p>
    </>
  );
}
