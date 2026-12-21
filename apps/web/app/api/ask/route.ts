import Anthropic from "@anthropic-ai/sdk";
import { marketStatus, runTool, ShoalError, toolCatalogue, toolNames, type ToolName } from "@shoal/core";
import { ZodError } from "zod";
import { shoal } from "@/lib/shoal";
import { askLimiter } from "@/lib/rate-limit";
import { checkAskPasscode } from "@/lib/ask-auth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Override with SHOAL_ASK_MODEL, e.g. claude-haiku-5-5 for a much cheaper public demo. */
const MODEL = process.env.SHOAL_ASK_MODEL || "claude-opus-5-5";
const MAX_TOOL_ROUNDS = 6; // caps cost per question: one answer can't spin forever
const MAX_QUESTION = 600;
const MAX_HISTORY = 6;

const SYSTEM = `You are Shoal, a research assistant for the Australian share market, inside the Shoal dashboard.

You have live tools over ASX data (delayed about 20 minutes, prices in AUD), plus prices and price history for overseas shares, which use a market suffix such as AAPL.US or VOD.L and are priced in their own currency with an AUD conversion. Fundamentals and announcements are ASX-only. Always look numbers up with the tools rather than relying on memory, and use search_securities first when you only have a company name. Call independent tools in parallel.

Answer like a sharp analyst talking to a smart friend: lead with the answer, then the two or three numbers that support it. Keep it under 180 words unless asked for more. Use short paragraphs and, where it helps, a short bulleted list with "- ". No headings and no tables. Bold the one or two figures that matter most with **double asterisks**.

Be exact about what the data is: price moves from the tools are price-only (they exclude dividends and franking), dual-listed miners like BHP report in USD, and ETF holdings aren't available. If a question needs data you don't have, say what's missing.

This is market information, not personal financial advice. If someone asks what they should buy or sell, give them the facts that bear on the decision and say the choice is theirs, in one line, without lecturing.`;

/** The same catalogue the MCP server exposes, in the Messages API's tool shape. */
const TOOLS: Anthropic.Beta.BetaTool[] = toolCatalogue().map((t) => {
  const { $schema: _drop, ...schema } = t.inputSchema as Record<string, unknown>;
  return {
    name: t.name,
    description: t.description,
    input_schema: schema as Anthropic.Beta.BetaTool.InputSchema,
    eager_input_streaming: true,
  };
});

type Turn = { role: "user" | "assistant"; text: string };

/** Events streamed to the browser as newline-delimited JSON. */
export type AskEvent =
  | { type: "text"; text: string }
  | { type: "tool_call"; id: string; name: string; input: unknown }
  | { type: "tool_result"; id: string; ok: boolean; ms: number; summary: string }
  | { type: "done"; usage: { input: number; output: number; rounds: number } }
  | { type: "error"; message: string };

function summarise(result: unknown): string {
  if (Array.isArray(result)) return `${result.length} result${result.length === 1 ? "" : "s"}`;
  if (result && typeof result === "object") {
    const r = result as Record<string, unknown>;
    if (Array.isArray(r.points)) return `${r.points.length} closes`;
    if (Array.isArray(r.items)) return `${r.items.length} announcements`;
    if (typeof r.price === "number") return `$${r.price}`;
    if (typeof r.kind === "string") return `${r.kind} fundamentals`;
  }
  return "ok";
}

export async function POST(req: Request) {
  const auth = checkAskPasscode(req);
  if (!auth.ok) return Response.json({ error: auth.error, locked: true }, { status: auth.status });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const limit = askLimiter.take(ip);
  if (!limit.ok) {
    return Response.json(
      { error: `That's the limit for now: ${limit.max} questions an hour on this public demo. Try again in ${limit.retryMins} min, or run Shoal yourself.` },
      { status: 429 },
    );
  }

  const body = (await req.json().catch(() => null)) as { question?: unknown; history?: unknown } | null;
  const question = typeof body?.question === "string" ? body.question.trim() : "";
  if (!question) return Response.json({ error: "Ask a question." }, { status: 400 });
  if (question.length > MAX_QUESTION) return Response.json({ error: `Keep questions under ${MAX_QUESTION} characters.` }, { status: 400 });

  // Earlier turns come back as plain text only, trimmed to the last few.
  const history = (Array.isArray(body?.history) ? (body!.history as Turn[]) : [])
    .filter((t) => (t?.role === "user" || t?.role === "assistant") && typeof t.text === "string" && t.text.trim())
    .slice(-MAX_HISTORY)
    .map((t) => ({ role: t.role, content: t.text.slice(0, 4000) }));
  while (history[0]?.role === "assistant") history.shift();

  const status = marketStatus();
  const today = new Date().toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Australia/Sydney" });
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    ...history,
    // Date and market state go in the user turn, not the system prompt, so the system prefix stays cacheable.
    { role: "user", content: `${question}\n\n(Context: today is ${today}, ${status.sydneyTime} Sydney time, ${status.label.toLowerCase()}.)` },
  ];

  // Resolves ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN or a local `ant auth login` profile.
  let client: Anthropic;
  try {
    client = new Anthropic();
  } catch {
    return Response.json({ error: "Ask isn't switched on here: the server has no Claude credentials (ANTHROPIC_API_KEY)." }, { status: 503 });
  }
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (e: AskEvent) => {
        try {
          controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
        } catch {
          /* the browser went away; the loop stops on the aborted signal */
        }
      };
      let input = 0;
      let output = 0;
      let rounds = 0;
      try {
        while (true) {
          rounds++;
          const turn = client.beta.messages.stream(
            {
              model: MODEL,
              max_tokens: 16000,
              system: SYSTEM,
              tools: TOOLS,
              messages,
              output_config: { effort: "low" }, // chat: low effort answers fast and costs least
              cache_control: { type: "ephemeral" },
              betas: ["server-side-fallback-2026-07-01"],
              fallbacks: "default", // if the model declines on policy grounds, the API retries on a fallback model
            },
            { signal: req.signal },
          );
          turn.on("text", (delta) => send({ type: "text", text: delta }));

          const message = await turn.finalMessage();
          input += message.usage.input_tokens + (message.usage.cache_read_input_tokens ?? 0);
          output += message.usage.output_tokens;

          if (message.stop_reason === "refusal") {
            send({ type: "text", text: "\n\nI can't help with that one. Try asking about a specific ASX company or ETF." });
            break;
          }
          const calls = message.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
          if (message.stop_reason !== "tool_use" || calls.length === 0) break;
          if (rounds >= MAX_TOOL_ROUNDS) {
            send({ type: "text", text: "\n\nThat needed more lookups than this demo allows per question. Try narrowing it down." });
            break;
          }

          messages.push({ role: "assistant", content: message.content });

          // Run this round's calls in parallel and return every result in one user turn.
          const results = await Promise.all(
            calls.map(async (call): Promise<Anthropic.Beta.BetaToolResultBlockParam> => {
              send({ type: "tool_call", id: call.id, name: call.name, input: call.input });
              const started = performance.now();
              try {
                if (!toolNames.includes(call.name as ToolName)) throw new ShoalError("NOT_FOUND", `No tool called ${call.name}.`);
                // runTool validates the input against the tool's zod schema before anything runs.
                const result = await runTool(shoal, call.name as ToolName, call.input);
                send({ type: "tool_result", id: call.id, ok: true, ms: Math.round(performance.now() - started), summary: summarise(result) });
                return { type: "tool_result", tool_use_id: call.id, content: JSON.stringify(result) };
              } catch (err) {
                const msg =
                  err instanceof ShoalError
                    ? `${err.code}: ${err.message}`
                    : err instanceof ZodError
                      ? `Bad arguments: ${err.issues.map((i) => `${i.path.join(".") || "input"} ${i.message}`).join("; ")}`
                      : "The data feed failed. Try again or answer without it.";
                send({ type: "tool_result", id: call.id, ok: false, ms: Math.round(performance.now() - started), summary: msg });
                return { type: "tool_result", tool_use_id: call.id, content: msg, is_error: true };
              }
            }),
          );
          messages.push({ role: "user", content: results });
        }
        send({ type: "done", usage: { input, output, rounds } });
      } catch (err) {
        if (req.signal.aborted) return;
        console.error("ask failed", err);
        const message =
          err instanceof Anthropic.CredentialsError
            ? "Ask isn't switched on here: the server has no Claude credentials (ANTHROPIC_API_KEY)."
            : err instanceof Anthropic.RateLimitError
            ? "Claude is busy right now. Try again in a moment."
            : err instanceof Anthropic.AuthenticationError
              ? "The server's Claude API key isn't valid."
              : err instanceof Anthropic.APIError
                ? `Claude returned an error (${err.status}).`
                : "Something went wrong while answering.";
        send({ type: "error", message });
      } finally {
        try {
          controller.close();
        } catch {
          /* already closed by a cancelled request */
        }
      }
    },
  });

  return new Response(stream, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" },
  });
}
