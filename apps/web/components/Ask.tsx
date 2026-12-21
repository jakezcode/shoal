"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUp, Check, Loader2, Lock, Square, X } from "lucide-react";
import type { AskEvent } from "@/app/api/ask/route";

type Call = { id: string; name: string; input: unknown; ok?: boolean; ms?: number; summary?: string };
type Msg =
  | { role: "user"; text: string }
  | { role: "assistant"; text: string; calls: Call[]; state: "streaming" | "done" | "error"; error?: string; usage?: { input: number; output: number; rounds: number } };

const SUGGESTIONS = [
  "Is A200 or VAS cheaper to hold, and how different are they?",
  "Which of the big four banks has the best fully franked yield right now?",
  "What has BHP announced lately that moved the price?",
  "How has CSL done over five years versus the ASX 200?",
];

/** Bold and bullets only. The system prompt asks for nothing richer, so nothing richer is parsed. */
function Answer({ text }: { text: string }) {
  const inline = (s: string) =>
    s.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
      part.startsWith("**") && part.endsWith("**") ? (
        <strong key={i} className="font-semibold text-ink">{part.slice(2, -2)}</strong>
      ) : (
        <Fragment key={i}>{part}</Fragment>
      ),
    );
  const blocks = text.trim().split(/\n{2,}/);
  return (
    <div className="flex flex-col gap-3 text-[14px] leading-[1.65] text-ink-soft">
      {blocks.map((block, i) => {
        const lines = block.split("\n");
        if (lines.every((l) => /^\s*[-•]\s/.test(l))) {
          return (
            <ul key={i} className="flex flex-col gap-1.5">
              {lines.map((l, j) => (
                <li key={j} className="flex gap-2.5">
                  <span className="mt-[0.6em] size-1.5 shrink-0 rounded-full bg-tide-deep/60" />
                  <span>{inline(l.replace(/^\s*[-•]\s/, ""))}</span>
                </li>
              ))}
            </ul>
          );
        }
        return <p key={i}>{inline(block)}</p>;
      })}
    </div>
  );
}

function argsLabel(input: unknown): string {
  if (!input || typeof input !== "object") return "";
  const a = input as Record<string, unknown>;
  if (Array.isArray(a.tickers)) return a.tickers.join(", ");
  return [a.ticker, a.query, a.range].filter(Boolean).join(" · ");
}

function playgroundHref(c: Call): string {
  const a = (c.input ?? {}) as Record<string, unknown>;
  const p = new URLSearchParams({ tool: c.name });
  for (const k of ["ticker", "query", "range"]) if (typeof a[k] === "string") p.set(k, a[k] as string);
  if (Array.isArray(a.tickers)) p.set("tickers", a.tickers.join(","));
  return `/playground?${p}`;
}

/** The trace of tool calls behind an answer. Each opens the same call in the playground. */
function Trace({ calls }: { calls: Call[] }) {
  if (!calls.length) return null;
  return (
    <div className="mb-3 flex flex-wrap gap-1.5">
      {calls.map((c) => (
        <Link
          key={c.id}
          href={playgroundHref(c)}
          title={c.summary}
          className="well flex h-7 items-center gap-1.5 rounded-full pr-2.5 pl-2 font-mono text-[11px] text-ink-soft transition-colors hover:bg-white/60"
        >
          {c.ok === undefined ? (
            <Loader2 className="size-3 animate-spin text-tide-deep" />
          ) : c.ok ? (
            <Check className="size-3 text-up" strokeWidth={3} />
          ) : (
            <X className="size-3 text-down" strokeWidth={3} />
          )}
          <span className="font-semibold text-ink">{c.name}</span>
          <span className="text-ink-faint">{argsLabel(c.input)}</span>
          {c.ms !== undefined && <span className="num text-ink-faint">· {c.ms < 3 ? "cached" : `${c.ms}ms`}</span>}
        </Link>
      ))}
    </div>
  );
}

export function Ask({ initialQuestion }: { initialQuestion?: string }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const asked = useRef(false);
  // The passcode lives only in this browser. The server checks it on every question.
  const [passcode, setPasscode] = useState<string | null>(null);
  const [lockError, setLockError] = useState<string | null>(null);
  useEffect(() => setPasscode(localStorage.getItem("shoal-ask-passcode")), []);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [msgs]);

  // A link like /ask?q=... asks straight away, once unlocked.
  useEffect(() => {
    if (initialQuestion && passcode && !asked.current) {
      asked.current = true;
      void ask(initialQuestion);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuestion, passcode]);

  function patchLast(fn: (m: Extract<Msg, { role: "assistant" }>) => Extract<Msg, { role: "assistant" }>) {
    setMsgs((all) => {
      const last = all[all.length - 1];
      if (!last || last.role !== "assistant") return all;
      return [...all.slice(0, -1), fn(last)];
    });
  }

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    const history = msgs
      .filter((m) => m.role === "user" || m.state === "done")
      .map((m) => ({ role: m.role, text: m.text }));
    setMsgs((all) => [...all, { role: "user", text: q }, { role: "assistant", text: "", calls: [], state: "streaming" }]);
    setDraft("");
    setBusy(true);
    const ctrl = new AbortController();
    abort.current = ctrl;

    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "content-type": "application/json", "x-shoal-passcode": passcode ?? "" },
        body: JSON.stringify({ question: q, history }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        const body = (await res.json().catch(() => ({}))) as { error?: string; locked?: boolean };
        if (body.locked) {
          // Wrong or missing passcode: drop this exchange and go back to the lock screen.
          localStorage.removeItem("shoal-ask-passcode");
          setPasscode(null);
          setLockError(body.error ?? "Locked.");
          setMsgs((all) => all.slice(0, -2));
          return;
        }
        patchLast((m) => ({ ...m, state: "error", error: body.error ?? `The server answered ${res.status}.` }));
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          const e = JSON.parse(line) as AskEvent;
          if (e.type === "text") patchLast((m) => ({ ...m, text: m.text + e.text }));
          else if (e.type === "tool_call") patchLast((m) => ({ ...m, calls: [...m.calls, { id: e.id, name: e.name, input: e.input }] }));
          else if (e.type === "tool_result")
            patchLast((m) => ({ ...m, calls: m.calls.map((c) => (c.id === e.id ? { ...c, ok: e.ok, ms: e.ms, summary: e.summary } : c)) }));
          else if (e.type === "done") patchLast((m) => ({ ...m, state: "done", usage: e.usage }));
          else if (e.type === "error") patchLast((m) => ({ ...m, state: "error", error: e.message }));
        }
      }
      patchLast((m) => (m.state === "streaming" ? { ...m, state: "done" } : m));
    } catch (err) {
      if ((err as Error).name === "AbortError") patchLast((m) => ({ ...m, state: "done", text: m.text || "Stopped." }));
      else patchLast((m) => ({ ...m, state: "error", error: "Couldn't reach the server." }));
    } finally {
      setBusy(false);
      abort.current = null;
      box.current?.focus();
    }
  }

  const empty = msgs.length === 0;

  if (!passcode) {
    return (
      <form
        className="card rise mx-auto w-full max-w-md rounded-[20px] p-6"
        onSubmit={(e) => {
          e.preventDefault();
          const v = String(new FormData(e.currentTarget).get("code") ?? "").trim();
          if (!v) return;
          localStorage.setItem("shoal-ask-passcode", v);
          setLockError(null);
          setPasscode(v);
        }}
      >
        <span className="grid size-10 place-items-center rounded-[12px] bg-ink text-white">
          <Lock className="size-4.5" />
        </span>
        <p className="mt-4 text-[15px] font-semibold">Ask is private for now</p>
        <p className="mt-1 text-[12.5px] leading-relaxed text-ink-faint">
          Asking calls Claude, which costs money per question, so it&apos;s behind a passcode. Everything else in Shoal is open.
        </p>
        <div className="mt-4 flex gap-2">
          <input
            name="code"
            type="password"
            autoComplete="current-password"
            placeholder="Passcode"
            className="well h-10 min-w-0 flex-1 rounded-[12px] px-3 text-[14px] text-ink outline-none focus:border-tide-deep/50 focus:bg-white/60"
          />
          <button type="submit" className="btn btn-ink h-10">Unlock</button>
        </div>
        {lockError && <p className="mt-2 text-[12px] text-down">{lockError}</p>}
      </form>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
      {empty ? (
        <div className="card rise rounded-[20px] p-5" style={{ "--i": 1 } as React.CSSProperties}>
          <p className="text-[14px] font-semibold">Try one of these</p>
          <p className="mt-0.5 text-[12px] text-ink-faint">Claude decides which of Shoal&apos;s six tools to call. You&apos;ll see each call as it happens.</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {SUGGESTIONS.map((s) => (
              <button key={s} onClick={() => ask(s)} className="card rounded-[14px] p-3 text-left text-[13px] leading-snug !shadow-none">
                {s}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {msgs.map((m, i) =>
            m.role === "user" ? (
              <div key={i} className="flex justify-end">
                <p className="max-w-[85%] rounded-[18px] rounded-br-[6px] bg-ink px-4 py-2.5 text-[14px] leading-relaxed text-white shadow-[0_8px_20px_-12px_rgb(10_30_45/0.7)]">
                  {m.text}
                </p>
              </div>
            ) : (
              <div key={i} className="card rounded-[20px] p-5">
                <Trace calls={m.calls} />
                {m.text ? (
                  <Answer text={m.text} />
                ) : m.state === "streaming" ? (
                  <p className="flex items-center gap-2 text-[13px] text-ink-faint">
                    <Loader2 className="size-3.5 animate-spin" /> {m.calls.length ? "Reading the data…" : "Thinking…"}
                  </p>
                ) : null}
                {m.state === "error" && <p className="mt-2 text-[13px] text-down">{m.error}</p>}
                {m.state === "done" && m.usage && (
                  <p className="num mt-4 border-t border-ink/8 pt-3 text-[11px] text-ink-faint">
                    {m.calls.length} tool call{m.calls.length === 1 ? "" : "s"} · {m.usage.rounds} round{m.usage.rounds === 1 ? "" : "s"} ·{" "}
                    {(m.usage.input / 1000).toFixed(1)}k in / {(m.usage.output / 1000).toFixed(1)}k out tokens · market info, not advice
                  </p>
                )}
              </div>
            ),
          )}
        </div>
      )}
      <div ref={end} />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(draft);
        }}
        className="glass-dark sticky bottom-4 flex items-end gap-2 rounded-[22px] p-2 pl-4 transition-[border-color] focus-within:!border-white/35"
      >
        <textarea
          ref={box}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void ask(draft);
            }
          }}
          rows={1}
          maxLength={600}
          placeholder="Ask about any ASX company or ETF…"
          className="max-h-40 min-h-10 flex-1 resize-none bg-transparent py-2.5 text-[14px] text-mist outline-none focus-visible:outline-none [field-sizing:content] placeholder:text-mist-faint"
        />
        {busy ? (
          <button type="button" onClick={() => abort.current?.abort()} className="btn h-10 w-10 justify-center bg-white/90 p-0 text-ink" aria-label="Stop">
            <Square className="size-3.5 fill-current" />
          </button>
        ) : (
          <button type="submit" disabled={!draft.trim()} className="btn h-10 w-10 justify-center bg-tide p-0 text-ink" aria-label="Ask">
            <ArrowUp className="size-5" strokeWidth={2.4} />
          </button>
        )}
      </form>
    </div>
  );
}
