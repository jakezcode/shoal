"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Copy, Loader2, Play } from "lucide-react";
import type { toolCatalogue } from "@shoal/core";
import { callTool, type ToolResponse } from "@/lib/call-tool";
import { JsonView } from "./JsonView";

type Tool = ReturnType<typeof toolCatalogue>[number];
type Prop = { type?: string; description?: string; enum?: string[]; items?: { type?: string }; minimum?: number; maximum?: number };
type Schema = { properties?: Record<string, Prop>; required?: string[] };
type Values = Record<string, string | boolean>;

function defaults(tool: Tool, prefill: Record<string, string> = {}): Values {
  const out: Values = {};
  const ex = tool.example as Record<string, unknown>;
  const props = (tool.inputSchema as Schema).properties ?? {};
  for (const key of Object.keys(props)) {
    const v = prefill[key] ?? ex[key];
    if (typeof v === "boolean") out[key] = v;
    else if (Array.isArray(v)) out[key] = v.join(", ");
    else if (v != null) out[key] = String(v);
    else out[key] = props[key]?.type === "boolean" ? false : "";
  }
  return out;
}

/** Turn form strings back into the types the schema wants. Empty optional fields are left out. */
function toArgs(tool: Tool, values: Values): Record<string, unknown> {
  const props = (tool.inputSchema as Schema).properties ?? {};
  const args: Record<string, unknown> = {};
  for (const [key, prop] of Object.entries(props)) {
    const v = values[key];
    if (prop.type === "boolean") {
      if (v === true) args[key] = true;
    } else if (typeof v === "string" && v.trim() !== "") {
      if (prop.type === "integer" || prop.type === "number") args[key] = Number(v);
      else if (prop.type === "array") args[key] = v.split(/[,\s]+/).filter(Boolean);
      else args[key] = v.trim();
    }
  }
  return args;
}

export function Playground({
  catalogue,
  initialTool,
  prefill,
}: {
  catalogue: Tool[];
  initialTool: string;
  prefill: Record<string, string>;
}) {
  const [name, setName] = useState(initialTool);
  const tool = catalogue.find((t) => t.name === name) ?? catalogue[0]!;
  const [values, setValues] = useState<Values>(() => defaults(tool, prefill));
  const [res, setRes] = useState<ToolResponse<unknown> | null>(null);
  const [running, setRunning] = useState(false);
  const [view, setView] = useState<"mcp" | "http">("mcp");

  const args = useMemo(() => toArgs(tool, values), [tool, values]);
  const schema = tool.inputSchema as Schema;
  const required = new Set(schema.required ?? []);

  function choose(t: Tool) {
    setName(t.name);
    setValues(defaults(t));
    setRes(null);
  }

  const run = useCallback(async () => {
    setRunning(true);
    try {
      setRes(await callTool(tool.name, args));
    } finally {
      setRunning(false);
    }
  }, [tool.name, args]);

  // Run once on load so the page never opens on an empty response.
  useEffect(() => {
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        void run();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [run]);

  const request =
    view === "mcp"
      ? { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: tool.name, arguments: args } }
      : `curl -X POST https://<your-deploy>/api/tools/${tool.name} \\\n  -H 'content-type: application/json' \\\n  -d '${JSON.stringify(args)}'`;

  const lines = res?.ok ? JSON.stringify(res.result, null, 2).split("\n").length : 0;

  return (
    <div className="grid gap-3 lg:grid-cols-[220px_minmax(0,1fr)]">
      {/* Tool list */}
      <nav className="card rise flex gap-1 overflow-x-auto rounded-[20px] p-1.5 lg:flex-col lg:overflow-visible" style={{ "--i": 1 } as React.CSSProperties}>
        <p className="hidden px-3 pt-2.5 pb-1.5 text-[10.5px] font-semibold tracking-[0.12em] text-ink-faint uppercase lg:block">Tools</p>
        {catalogue.map((t) => (
          <button
            key={t.name}
            onClick={() => choose(t)}
            aria-pressed={t.name === name}
            className={
              "shrink-0 rounded-[14px] px-3 py-2.5 text-left transition-colors duration-150 " +
              (t.name === name ? "bg-ink text-white" : "hover:bg-ink/5")
            }
          >
            <span className="block text-[13px] font-semibold">{t.title}</span>
            <span className={"block font-mono text-[11px] " + (t.name === name ? "text-mist-faint" : "text-ink-faint")}>{t.name}</span>
          </button>
        ))}
      </nav>

      <div className="grid min-w-0 gap-3 xl:grid-cols-[minmax(0,350px)_minmax(0,1fr)]">
        {/* Arguments */}
        <section className="card rise flex flex-col rounded-[20px] p-5" style={{ "--i": 2 } as React.CSSProperties}>
          <h2 className="text-[15px] font-semibold tracking-[-0.01em]">{tool.title}</h2>
          <p className="mt-1 text-[12.5px] leading-relaxed text-ink-soft">{tool.description}</p>

          <form
            className="mt-5 flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void run();
            }}
          >
            {Object.entries(schema.properties ?? {}).map(([key, prop]) => (
              <Field
                key={key}
                name={key}
                prop={prop}
                required={required.has(key)}
                value={values[key] ?? ""}
                onChange={(v) => setValues((s) => ({ ...s, [key]: v }))}
              />
            ))}
            <div className="flex items-center gap-3 pt-1">
              <button type="submit" className="btn btn-ink" disabled={running}>
                {running ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-3.5 fill-current" />}
                Run tool
              </button>
              <span className="text-[11.5px] text-ink-faint">or ⌘ Enter</span>
            </div>
          </form>

          <div className="mt-6 border-t border-ink/8 pt-4">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[12px] font-semibold">Request</p>
              <div className="seg">
                <button aria-pressed={view === "mcp"} onClick={() => setView("mcp")}>MCP</button>
                <button aria-pressed={view === "http"} onClick={() => setView("http")}>HTTP</button>
              </div>
            </div>
            <div className="overflow-x-auto rounded-[14px] bg-ink p-3.5">
              <JsonView value={request} />
            </div>
          </div>
        </section>

        {/* Response */}
        <section className="rise flex min-h-[420px] min-w-0 flex-col overflow-hidden rounded-[20px] border border-white/12 bg-[oklch(21%_0.03_232/0.88)] shadow-[0_24px_50px_-24px_rgb(0_10_20/0.7)]" style={{ "--i": 3 } as React.CSSProperties}>
          <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
            <div className="flex gap-1.5" aria-hidden>
              <i className="size-2.5 rounded-full bg-white/15" />
              <i className="size-2.5 rounded-full bg-white/15" />
              <i className="size-2.5 rounded-full bg-white/15" />
            </div>
            <p className="font-mono text-[12px] text-mist-soft">response</p>
            {res && (
              <span
                className={
                  "rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold " +
                  (res.ok ? "bg-[oklch(70%_0.15_155/0.18)] text-[oklch(85%_0.14_155)]" : "bg-[oklch(65%_0.19_25/0.2)] text-[oklch(82%_0.12_25)]")
                }
              >
                {res.ok ? "ok" : res.error.code}
              </span>
            )}
            <span className="num ml-auto font-mono text-[11.5px] text-mist-faint">
              {running ? "running…" : res?.ms != null ? `${res.ms < 3 ? "cached" : `${res.ms} ms`}${lines ? ` · ${lines} lines` : ""}` : ""}
            </span>
            {res && <CopyButton text={JSON.stringify(res.ok ? res.result : res.error, null, 2)} />}
          </div>
          <div
            className="min-h-0 flex-1 overflow-auto p-4 transition-[opacity,filter] duration-200"
            style={{ opacity: running ? 0.5 : 1, filter: running ? "blur(2px)" : "none", maxHeight: 640 }}
          >
            {res ? (
              res.ok ? (
                <JsonView value={res.result} />
              ) : (
                <p className="font-mono text-[12.5px] leading-relaxed text-[oklch(82%_0.12_25)]">{res.error.message}</p>
              )
            ) : (
              <p className="font-mono text-[12px] text-mist-faint">Waiting for the first call…</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function Field({
  name,
  prop,
  required,
  value,
  onChange,
}: {
  name: string;
  prop: Prop;
  required: boolean;
  value: string | boolean;
  onChange: (v: string | boolean) => void;
}) {
  const id = `f-${name}`;
  const label = (
    <span className="flex items-baseline gap-2">
      <span className="font-mono text-[12px] font-semibold">{name}</span>
      <span className="text-[11px] text-ink-faint">
        {prop.type === "array" ? "list" : prop.type}
        {required ? "" : " · optional"}
      </span>
    </span>
  );

  if (prop.type === "boolean") {
    return (
      <label htmlFor={id} className="flex cursor-pointer items-start gap-3">
        <input id={id} type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-4 accent-[var(--color-ink)]" />
        <span>
          {label}
          {prop.description && <span className="mt-0.5 block text-[11.5px] text-ink-faint">{prop.description}</span>}
        </span>
      </label>
    );
  }

  return (
    <label htmlFor={id} className="block">
      {label}
      {prop.enum ? (
        <div className="seg mt-1.5 flex w-fit flex-wrap">
          {prop.enum.map((opt) => (
            <button type="button" key={opt} aria-pressed={value === opt} onClick={() => onChange(value === opt ? "" : opt)}>
              {opt}
            </button>
          ))}
        </div>
      ) : (
        <input
          id={id}
          value={String(value)}
          onChange={(e) => onChange(e.target.value)}
          inputMode={prop.type === "integer" || prop.type === "number" ? "numeric" : undefined}
          spellCheck={false}
          autoComplete="off"
          className="well mt-1.5 h-10 w-full rounded-[12px] px-3 font-mono text-[13px] text-ink outline-none transition-[border-color,background-color] focus:border-tide-deep/50 focus:bg-white/60"
        />
      )}
      {prop.description && <span className="mt-1 block text-[11.5px] leading-snug text-ink-faint">{prop.description}</span>}
    </label>
  );
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1400);
      }}
      className="grid size-7 place-items-center rounded-lg text-mist-faint transition-colors hover:bg-white/10 hover:text-mist"
      aria-label="Copy response"
    >
      {/* The outgoing icon blurs as it swaps, so the change reads as one motion. */}
      <span className="relative size-3.5">
        <Copy className="absolute inset-0 size-3.5 transition-[opacity,filter,transform] duration-200" style={{ opacity: done ? 0 : 1, filter: done ? "blur(4px)" : "none", transform: done ? "scale(0.8)" : "none" }} />
        <Check className="absolute inset-0 size-3.5 text-[oklch(85%_0.14_155)] transition-[opacity,filter,transform] duration-200" style={{ opacity: done ? 1 : 0, filter: done ? "none" : "blur(4px)", transform: done ? "none" : "scale(0.8)" }} />
      </span>
    </button>
  );
}
