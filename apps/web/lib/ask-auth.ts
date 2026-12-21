import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Ask is private: every question must carry the passcode in SHOAL_ASK_PASSCODE.
 * With no passcode configured, Ask is off for everyone, so a missing setting can't open it up.
 */
export function checkAskPasscode(req: Request): { ok: true } | { ok: false; status: 401 | 403; error: string } {
  const expected = process.env.SHOAL_ASK_PASSCODE;
  if (!expected) return { ok: false, status: 403, error: "Ask is private and switched off on this deploy." };
  const given = req.headers.get("x-shoal-passcode") ?? "";
  // Compare digests so the check takes the same time whatever was typed.
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  if (!given || !timingSafeEqual(a, b)) return { ok: false, status: 401, error: "Wrong passcode." };
  return { ok: true };
}
