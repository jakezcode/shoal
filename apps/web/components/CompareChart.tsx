"use client";

import { useEffect, useRef, useState } from "react";

export const SERIES_COLOURS = [
  "oklch(48% 0.1 222)",
  "oklch(68% 0.15 55)",
  "oklch(55% 0.14 158)",
  "oklch(55% 0.17 320)",
  "oklch(60% 0.03 250)",
];

export type Series = { ticker: string; dates: string[]; values: number[] };

const H = 280;
const PAD = { top: 14, right: 12, bottom: 26, left: 44 };

/** Every line rebased to 100 at the start, so different prices share one scale. */
export function CompareChart({ series, label = "1 year, price only" }: { series: Series[]; label?: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(700);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setWidth(Math.max(280, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = Math.min(...series.map((s) => s.values.length));
  if (!series.length || n < 2) return <div className="well grid h-[280px] place-items-center rounded-[14px] text-[13px] text-ink-faint">Not enough history to chart.</div>;

  const rebased = series.map((s) => {
    const v = s.values.slice(-n);
    return v.map((x) => (x / v[0]!) * 100);
  });
  const dates = series[0]!.dates.slice(-n);
  const all = rebased.flat();
  const lo = Math.floor(Math.min(...all) / 5) * 5;
  const hi = Math.ceil(Math.max(...all) / 5) * 5;
  const iw = width - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (i / (n - 1)) * iw;
  const y = (v: number) => PAD.top + (1 - (v - lo) / (hi - lo || 1)) * ih;
  const step = (hi - lo) / 4;
  const ticks = [0, 1, 2, 3, 4].map((k) => lo + k * step);

  return (
    <div ref={wrap} className="w-full overflow-hidden">
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1.5">
        {series.map((s, k) => {
          const v = rebased[k]![hover ?? n - 1]!;
          return (
            <span key={s.ticker} className="flex items-center gap-1.5 text-[12px]">
              <i className="size-2.5 rounded-full" style={{ background: SERIES_COLOURS[k] }} />
              <span className="font-semibold">{s.ticker}</span>
              <span className={"num " + (v >= 100 ? "text-up" : "text-down")}>
                {v >= 100 ? "+" : "−"}
                {Math.abs(v - 100).toFixed(1)}%
              </span>
            </span>
          );
        })}
        <span className="num ml-auto text-[12px] text-ink-faint">
          {hover != null ? new Date(`${dates[hover]}T00:00:00`).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }) : label}
        </span>
      </div>
      <svg
        width={width}
        height={H}
        className="block touch-none select-none"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const rel = Math.min(Math.max((e.clientX - r.left - PAD.left) / iw, 0), 1);
          setHover(Math.round(rel * (n - 1)));
        }}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label={`One-year price change: ${series.map((s, k) => `${s.ticker} ${(rebased[k]![n - 1]! - 100).toFixed(1)}%`).join(", ")}`}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke={t === 100 ? "rgb(12 40 56 / 0.25)" : "rgb(12 40 56 / 0.08)"} strokeDasharray={t === 100 ? undefined : "2 4"} />
            <text x={PAD.left - 10} y={y(t)} dy="0.32em" textAnchor="end" className="num fill-ink-faint text-[10.5px]">
              {Math.round(t)}
            </text>
          </g>
        ))}
        {[0, Math.floor((n - 1) / 2), n - 1].map((i, k) => (
          <text key={i} x={x(i)} y={H - 6} textAnchor={k === 0 ? "start" : k === 2 ? "end" : "middle"} className="fill-ink-faint text-[10.5px]">
            {new Date(`${dates[i]}T00:00:00`).toLocaleDateString("en-AU", { month: "short", year: "2-digit" })}
          </text>
        ))}
        {rebased.map((v, k) => (
          <path
            key={series[k]!.ticker}
            d={v.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p).toFixed(1)}`).join("")}
            fill="none"
            stroke={SERIES_COLOURS[k]}
            strokeWidth="2"
            strokeLinejoin="round"
          />
        ))}
        {hover != null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={H - PAD.bottom} stroke="rgb(12 40 56 / 0.25)" />
            {rebased.map((v, k) => (
              <circle key={k} cx={x(hover)} cy={y(v[hover]!)} r="3.5" fill="white" stroke={SERIES_COLOURS[k]} strokeWidth="2" />
            ))}
          </g>
        )}
      </svg>
    </div>
  );
}
