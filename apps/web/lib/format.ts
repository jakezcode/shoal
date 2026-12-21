const aud2 = new Intl.NumberFormat("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const aud3 = new Intl.NumberFormat("en-AU", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const whole = new Intl.NumberFormat("en-AU", { maximumFractionDigits: 0 });

/** Penny stocks trade in tenths of a cent, so show three decimals under a dollar. */
export function price(v: number | null | undefined): string {
  if (v == null) return "—";
  return (Math.abs(v) < 1 ? aud3 : aud2).format(v);
}

const SYMBOLS: Record<string, string> = { AUD: "$", USD: "US$", GBP: "£", EUR: "€", JPY: "¥", CAD: "C$", NZD: "NZ$", HKD: "HK$" };

/** The prefix for a currency: "$" for AUD (the home currency), "US$", "£" and so on overseas. */
export function currencySymbol(currency = "AUD"): string {
  return SYMBOLS[currency] ?? `${currency} `;
}

export function money(v: number | null | undefined, currency = "AUD"): string {
  return v == null ? "—" : `${currencySymbol(currency)}${price(v)}`;
}

/** ASX codes (CBA) and overseas codes with a market suffix (AAPL.US, VOD.L). Mirrors core's normaliseTicker. */
export const CODE = /^(?:[A-Z0-9]{3,6}|[A-Z0-9][A-Z0-9.-]{0,9}\.(?:US|L|TO|NZ|HK|T|DE|PA|AS))$/;

export function compact(v: number | null | undefined, prefix = ""): string {
  if (v == null) return "—";
  const abs = Math.abs(v);
  const [div, unit] =
    abs >= 1e12 ? [1e12, "T"] : abs >= 1e9 ? [1e9, "B"] : abs >= 1e6 ? [1e6, "M"] : abs >= 1e3 ? [1e3, "K"] : [1, ""];
  const scaled = v / div;
  const digits = unit === "" ? 0 : Math.abs(scaled) >= 100 ? 0 : 1;
  return `${prefix}${scaled.toFixed(digits)}${unit}`;
}

export function pct(v: number | null | undefined, digits = 2, signed = true): string {
  if (v == null) return "—";
  const sign = signed && v > 0 ? "+" : v < 0 ? "−" : "";
  return `${sign}${Math.abs(v).toFixed(digits)}%`;
}

export function int(v: number | null | undefined): string {
  return v == null ? "—" : whole.format(v);
}

export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "Australia/Sydney" });
}

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-AU", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Australia/Sydney",
  });
}

export function tone(v: number | null | undefined): "up" | "down" | "flat" {
  if (v == null || Math.abs(v) < 0.005) return "flat";
  return v > 0 ? "up" : "down";
}

export function greeting(now = new Date()): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", hour: "2-digit", hour12: false }).format(now),
  ) % 24;
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function sydneyToday(now = new Date()): string {
  return now.toLocaleDateString("en-AU", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Australia/Sydney",
  });
}
