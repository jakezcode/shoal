/**
 * Spend guard for the public demo: a per-visitor hourly limit plus a global daily cap.
 * It's in memory, so each server instance counts separately. That's fine as a brake
 * on casual abuse; the real ceiling is the monthly spend limit set in the Claude Console.
 */
const PER_HOUR = Number(process.env.SHOAL_ASK_PER_HOUR || 12);
const PER_DAY = Number(process.env.SHOAL_ASK_PER_DAY || 300);
const HOUR = 60 * 60 * 1000;

const visitors = new Map<string, number[]>();
let day = { start: Date.now(), count: 0 };

export const askLimiter = {
  take(key: string): { ok: true } | { ok: false; max: number; retryMins: number } {
    const now = Date.now();
    if (now - day.start > 24 * HOUR) day = { start: now, count: 0 };
    if (day.count >= PER_DAY) {
      return { ok: false, max: PER_HOUR, retryMins: Math.ceil((day.start + 24 * HOUR - now) / 60000) };
    }
    const recent = (visitors.get(key) ?? []).filter((t) => now - t < HOUR);
    if (recent.length >= PER_HOUR) {
      return { ok: false, max: PER_HOUR, retryMins: Math.ceil((recent[0]! + HOUR - now) / 60000) };
    }
    recent.push(now);
    visitors.set(key, recent);
    day.count++;
    // Keep the map from growing without bound on a long-lived instance.
    if (visitors.size > 5000) for (const [k, v] of visitors) if (now - v[v.length - 1]! > HOUR) visitors.delete(k);
    return { ok: true };
  },
};
