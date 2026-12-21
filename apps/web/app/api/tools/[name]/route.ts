import { runTool, ShoalError, toolNames, type ToolName } from "@shoal/core";
import { ZodError } from "zod";
import { shoal } from "@/lib/shoal";

export const dynamic = "force-dynamic";

const STATUS: Record<string, number> = { INVALID_TICKER: 400, NOT_FOUND: 404, UPSTREAM: 502 };

/** POST /api/tools/get_quote {"ticker":"CBA"} — the same tool an MCP client would call. */
export async function POST(req: Request, ctx: { params: Promise<{ name: string }> }) {
  const { name } = await ctx.params;
  if (!toolNames.includes(name as ToolName)) {
    return Response.json({ ok: false, error: { code: "UNKNOWN_TOOL", message: `No tool called ${name}.` } }, { status: 404 });
  }
  const args = await req.json().catch(() => ({}));
  const started = performance.now();
  try {
    const result = await runTool(shoal, name as ToolName, args);
    return Response.json({ ok: true, ms: Math.round(performance.now() - started), result });
  } catch (err) {
    const ms = Math.round(performance.now() - started);
    if (err instanceof ShoalError) {
      return Response.json({ ok: false, ms, error: { code: err.code, message: err.message } }, { status: STATUS[err.code] ?? 500 });
    }
    if (err instanceof ZodError) {
      const message = err.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ");
      return Response.json({ ok: false, ms, error: { code: "BAD_ARGUMENTS", message } }, { status: 400 });
    }
    console.error(err);
    return Response.json({ ok: false, ms, error: { code: "INTERNAL", message: "Something broke on our side." } }, { status: 500 });
  }
}
