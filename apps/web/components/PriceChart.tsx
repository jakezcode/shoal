"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { HistoryRange, PriceHistory } from "@shoal/core";
import { callTool } from "@/lib/call-tool";
import { currencySymbol, price, pct } from "@/lib/format";

const RANGES: HistoryRange[] = ["1mo", "3mo", "6mo", "1y", "5y"];
const RANGE_LABEL: Record<HistoryRange, string> = { "1mo": "1M", "3mo": "3M", "6mo": "6M", "1y": "1Y", "5y": "5Y" };

const H = 260;
const PAD = { top: 16, right: 12, bottom: 26, left: 48 };

function niceTicks(min: number, max: number, count = 4) {
  const span = max - min || Math.abs(max) || 1;
  const step0 = span / count;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) ?? step0;
  const start = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= max + step * 0.5; v += step) ticks.push(Number(v.toFixed(6)));
  return ticks;
}

export function PriceChart({
  ticker,
  initial,
  title = "Price",
}: {
  ticker: string;
  initial: PriceHistory | null;
  title?: string;
}) {
  const [range, setRange] = useState<HistoryRange>(initial?.range ?? "1y");
  const [data, setData] = useState<PriceHistory | null>(initial);
  const [error, setError] = useState<string | null>(initial ? null : "No price history available.");
  const [loading, setLoading] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const [width, setWidth] = useState(640);
  const wrap = useRef<HTMLDivElement>(null);
  // useId returns ":r1:"-style ids; colons break url(#…) references in some browsers.
  const gradId = `g${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  // Draw in real pixels rather than stretching a viewBox, so text and strokes stay sharp.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => entry && setWidth(Math.max(280, entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  async function pick(r: HistoryRange) {
    if (r === range) return;
    setRange(r);
    setLoading(true);
    const res = await callTool<PriceHistory>("get_price_history", { ticker, range: r });
    setLoading(false);
    if (res.ok) {
      setData(res.result);
      setError(null);
    } else setError(res.error.message);
  }

  const geom = useMemo(() => {
    if (!data) return null;
    const pts = data.points;
    const ticks = niceTicks(data.low, data.high);
    const yMin = Math.min(ticks[0]!, data.low);
    const yMax = Math.max(ticks[ticks.length - 1]!, data.high);
    const iw = width - PAD.left - PAD.right;
    const ih = H - PAD.top - PAD.bottom;
    const x = (i: number) => PAD.left + (i / (pts.length - 1)) * iw;
    const y = (v: number) => PAD.top + (1 - (v - yMin) / (yMax - yMin || 1)) * ih;
    const line = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.close).toFixed(1)}`).join("");
    const area = `${line}L${x(pts.length - 1).toFixed(1)},${PAD.top + ih}L${PAD.left},${PAD.top + ih}Z`;
    const labelCount = width < 480 ? 3 : 5;
    const xLabels = Array.from({ length: labelCount }, (_, k) => Math.round((k / (labelCount - 1)) * (pts.length - 1)));
    return { pts, ticks, x, y, line, area, xLabels, iw };
  }, [data, width]);

  const up = (data?.changePercent ?? 0) >= 0;
  const stroke = up ? "var(--color-tide-deep)" : "var(--color-down)";
  const hp = hover != null && geom ? geom.pts[hover] : null;

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    if (!geom) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const rel = (e.clientX - rect.left - PAD.left) / geom.iw;
    setHover(Math.round(Math.min(Math.max(rel, 0), 1) * (geom.pts.length - 1)));
  }

  const fmtDate = (d: string, long = false) =>
    new Date(`${d}T00:00:00`).toLocaleDateString("en-AU", long ? { day: "numeric", month: "short", year: "numeric" } : range === "5y" || range === "1y" ? { month: "short", year: "2-digit" } : { day: "numeric", month: "short" });

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
          <p className="num mt-0.5 text-[12px] text-ink-faint">
            {hp ? (
              <>
                {fmtDate(hp.date, true)} · <span className="font-semibold text-ink">{currencySymbol(data!.currency)}{price(hp.close)}</span>
              </>
            ) : data ? (
              <>
                {RANGE_LABEL[range]} move{" "}
                <span className={"font-semibold " + (up ? "text-up" : "text-down")}>{pct(data.changePercent)}</span> · price only
              </>
            ) : (
              " "
            )}
          </p>
        </div>
        <div className="seg" role="group" aria-label="Chart range">
          {RANGES.map((r) => (
            <button key={r} aria-pressed={r === range} onClick={() => pick(r)}>
              {RANGE_LABEL[r]}
            </button>
          ))}
        </div>
      </div>

      <div
        ref={wrap}
        className="relative w-full overflow-hidden transition-[opacity,filter] duration-200"
        style={{ opacity: loading ? 0.55 : 1, filter: loading ? "blur(2px)" : "none" }}
      >
        {error || !geom ? (
          <div className="well grid h-[260px] place-items-center rounded-[14px] text-[13px] text-ink-faint">{error}</div>
        ) : (
          <svg
            width={width}
            height={H}
            className="block touch-none select-none"
            onPointerMove={onMove}
            onPointerLeave={() => setHover(null)}
            role="img"
            aria-label={`${ticker} price over ${RANGE_LABEL[range]}: from ${currencySymbol(data!.currency)}${price(data!.first)} to ${currencySymbol(data!.currency)}${price(data!.last)}`}
          >
            <defs>
              <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
                <stop offset="100%" stopColor={stroke} stopOpacity="0" />
              </linearGradient>
            </defs>
            {geom.ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={width - PAD.right} y1={geom.y(t)} y2={geom.y(t)} stroke="rgb(12 40 56 / 0.08)" strokeDasharray="2 4" />
                <text x={PAD.left - 10} y={geom.y(t)} dy="0.32em" textAnchor="end" className="num fill-ink-faint text-[10.5px]">
                  {t >= 1000 ? Math.round(t).toLocaleString("en-AU") : price(t)}
                </text>
              </g>
            ))}
            {geom.xLabels.map((i, k) => (
              <text
                key={i}
                x={geom.x(i)}
                y={H - 6}
                textAnchor={k === 0 ? "start" : k === geom.xLabels.length - 1 ? "end" : "middle"}
                className="fill-ink-faint text-[10.5px]"
              >
                {fmtDate(geom.pts[i]!.date)}
              </text>
            ))}
            <path d={geom.area} fill={`url(#${gradId})`} />
            <path d={geom.line} fill="none" stroke={stroke} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            {hp && hover != null && (
              <g>
                <line x1={geom.x(hover)} x2={geom.x(hover)} y1={PAD.top} y2={H - PAD.bottom} stroke="rgb(12 40 56 / 0.25)" />
                <circle cx={geom.x(hover)} cy={geom.y(hp.close)} r="9" fill={stroke} opacity="0.15" />
                <circle cx={geom.x(hover)} cy={geom.y(hp.close)} r="4" fill="white" stroke={stroke} strokeWidth="2" />
              </g>
            )}
          </svg>
        )}
      </div>
    </div>
  );
}
