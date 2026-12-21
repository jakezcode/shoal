import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { pct, tone } from "@/lib/format";

export function PageHeader({
  title,
  subtitle,
  children,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="rise flex flex-wrap items-end justify-between gap-4 px-3 pt-3 pb-5 sm:px-4 sm:pt-4">
      <div className="min-w-0">
        <h1 className="text-[26px] font-semibold tracking-[-0.02em] text-white sm:text-[30px]">{title}</h1>
        {subtitle && <p className="mt-1 text-[13px] text-mist-soft">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Card({
  children,
  className = "",
  i = 0,
  as: Tag = "section",
}: {
  children: React.ReactNode;
  className?: string;
  i?: number;
  as?: "section" | "div" | "article";
}) {
  return (
    <Tag className={`card rise min-w-0 rounded-[20px] p-5 ${className}`} style={{ "--i": i } as React.CSSProperties}>
      {children}
    </Tag>
  );
}

export function CardTitle({ title, hint, children }: { title: string; hint?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
        {hint && <p className="mt-0.5 text-[12px] text-ink-faint">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

const TONE = {
  up: "text-up bg-[oklch(55%_0.14_158/0.1)]",
  down: "text-down bg-[oklch(56%_0.19_25/0.1)]",
  flat: "text-ink-soft bg-ink/6",
};

/** A coloured change pill. Arrow and sign both carry the direction, so it reads without colour. */
export function Delta({ value, digits = 2, size = "md" }: { value: number | null; digits?: number; size?: "sm" | "md" }) {
  const t = tone(value);
  const Icon = t === "up" ? ArrowUpRight : t === "down" ? ArrowDownRight : Minus;
  return (
    <span
      className={`num inline-flex items-center gap-0.5 rounded-full font-semibold ${TONE[t]} ${
        size === "sm" ? "px-1.5 py-0.5 text-[11px]" : "px-2 py-0.5 text-[12px]"
      }`}
    >
      <Icon className={size === "sm" ? "size-3" : "size-3.5"} strokeWidth={2.4} />
      {pct(value, digits, false)}
    </span>
  );
}

export function TickerBadge({ ticker, size = "md" }: { ticker: string; size?: "md" | "lg" }) {
  return (
    <span
      className={
        "grid shrink-0 place-items-center rounded-[10px] bg-ink font-semibold tracking-wide text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.14)] " +
        (size === "lg" ? "h-12 min-w-14 px-2 text-[15px]" : "h-8 min-w-12 px-1.5 text-[11.5px]")
      }
    >
      {ticker.includes(".") ? (
        <span className="leading-none">
          {ticker.slice(0, ticker.lastIndexOf("."))}
          <span className="ml-px text-[0.75em] font-medium text-white/55">{ticker.slice(ticker.lastIndexOf("."))}</span>
        </span>
      ) : (
        ticker
      )}
    </span>
  );
}

/** Label over value, the basic unit of every stat card. */
export function Stat({ label, value, note }: { label: string; value: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-[11.5px] font-medium text-ink-faint">{label}</p>
      <p className="num mt-0.5 truncate text-[15px] font-semibold text-ink">{value}</p>
      {note && <p className="mt-0.5 truncate text-[11px] text-ink-faint">{note}</p>}
    </div>
  );
}

/** Where today's price sits in a low–high range. */
export function RangeBar({ low, high, value }: { low: number | null; high: number | null; value: number }) {
  if (low == null || high == null || high <= low) return <div className="well h-1.5 rounded-full" />;
  const p = Math.min(Math.max((value - low) / (high - low), 0), 1) * 100;
  return (
    <div className="relative mt-3 h-1.5 rounded-full bg-ink/8">
      <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-tide-deep/30 to-tide-deep/70" style={{ width: `${p}%` }} />
      <div
        className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-tide-deep shadow"
        style={{ left: `${p}%` }}
      />
    </div>
  );
}

/** Progress ring for a single percentage (franking, breadth). */
export function Ring({ value, label, size = 132 }: { value: number; label: string; size?: number }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  const v = Math.min(Math.max(value, 0), 100);
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="rgb(12 40 56 / 0.08)" strokeWidth="7" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="url(#ring)"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={`${(v / 100) * c} ${c}`}
        />
        <defs>
          <linearGradient id="ring" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0%" stopColor="oklch(80% 0.12 205)" />
            <stop offset="100%" stopColor="oklch(50% 0.1 225)" />
          </linearGradient>
        </defs>
      </svg>
      <div className="text-center">
        <p className="num font-semibold tracking-tight text-ink" style={{ fontSize: Math.round(size * 0.18) }}>
          {Math.round(v)}%
        </p>
        <p className="text-[10.5px] text-ink-faint">{label}</p>
      </div>
    </div>
  );
}

export function Sparkline({ points, className = "h-8 w-24" }: { points: number[]; className?: string }) {
  if (points.length < 2) return <div className={className} />;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const d = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${((i / (points.length - 1)) * 100).toFixed(2)},${(30 - ((p - min) / span) * 26 - 2).toFixed(2)}`)
    .join(" ");
  const up = points[points.length - 1]! >= points[0]!;
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className={className} aria-hidden>
      <path d={d} fill="none" stroke={up ? "var(--color-up)" : "var(--color-down)"} strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}
