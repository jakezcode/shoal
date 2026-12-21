import Link from "next/link";
import type { Metadata } from "next";
import { FileText } from "lucide-react";
import { listReports } from "@shoal/core/reports";
import { Card, PageHeader, TickerBadge } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Reports" };

const EXAMPLES = [
  "Make me a Shoal report on the five best ASX ETFs for a beginner.",
  "Write a Shoal report comparing the big four banks for income.",
  "Do a Shoal report on BHP: what's happened this year and what to watch.",
];

export default async function ReportsPage() {
  const reports = await listReports();
  return (
    <>
      <PageHeader
        title="Reports"
        subtitle="Write-ups Claude has researched with Shoal's tools and published here. The numbers on each page stay live."
      />
      {reports.length === 0 ? (
        <Card i={1} className="mx-auto max-w-2xl">
          <span className="grid size-10 place-items-center rounded-[12px] bg-ink text-white">
            <FileText className="size-4.5" />
          </span>
          <p className="mt-4 text-[15px] font-semibold">No reports yet</p>
          <p className="mt-1 text-[13px] leading-relaxed text-ink-soft">
            With Shoal connected to Claude Code, ask for one in plain English. Claude researches it with the live data tools, publishes the page, and gives you the link.
          </p>
          <ul className="mt-4 flex flex-col gap-2">
            {EXAMPLES.map((e) => (
              <li key={e} className="well rounded-[12px] px-3.5 py-2.5 text-[13px]">&ldquo;{e}&rdquo;</li>
            ))}
          </ul>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {reports.map((r, i) => (
            <Link key={r.id} href={`/reports/${r.id}`} className="card rise flex flex-col rounded-[20px] p-5" style={{ "--i": i + 1 } as React.CSSProperties}>
              <p className="text-[11.5px] text-ink-faint">
                {new Date(r.createdAt).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "Australia/Sydney" })} ·{" "}
                {r.picks.length} pick{r.picks.length === 1 ? "" : "s"}
              </p>
              <h2 className="mt-1.5 text-[17px] leading-snug font-semibold tracking-[-0.01em]">{r.title}</h2>
              <p className="mt-2 line-clamp-3 text-[13px] leading-relaxed text-ink-soft">{r.summary.replace(/\*\*/g, "")}</p>
              <div className="mt-auto flex flex-wrap gap-1.5 pt-4">
                {r.picks.map((p) => (
                  <TickerBadge key={p.ticker} ticker={p.ticker} />
                ))}
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
