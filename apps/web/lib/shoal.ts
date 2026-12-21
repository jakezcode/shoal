import { Shoal } from "@shoal/core";

/** One client per server process, so its 30-second cache is shared across requests. */
const g = globalThis as unknown as { __shoal?: Shoal };
export const shoal = g.__shoal ?? (g.__shoal = new Shoal());

export const WATCHLIST = ["CBA", "BHP", "CSL", "NAB", "WBC", "ANZ", "MQG", "WES", "RIO", "FMG", "VAS", "IVV"];

export const REPO_URL = "https://github.com/jakezcode/shoal";
