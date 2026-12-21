"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Search, CornerDownLeft } from "lucide-react";
import type { MarketStatus, SearchResult } from "@shoal/core";
import { callTool } from "@/lib/call-tool";
import { Logo } from "./Logo";
import { compact } from "@/lib/format";

export function Topbar({ status }: { status: MarketStatus }) {
  return (
    <header className="glass-dark relative z-30 flex h-14 items-center gap-3 rounded-[22px] px-2.5 text-mist">
      <Link href="/" className="grid size-9 shrink-0 place-items-center rounded-[14px] bg-white/12 text-tide lg:hidden" aria-label="Shoal home">
        <Logo />
      </Link>
      <SearchBox />
      <div className="ml-auto flex items-center gap-2 pr-1.5">
        <span className="hidden items-center gap-2 rounded-full border border-white/12 bg-white/6 px-3 py-1.5 text-[12px] text-mist-soft sm:flex">
          <span className={"relative size-1.5 rounded-full " + (status.open ? "bg-[oklch(80%_0.17_155)]" : "bg-mist-faint")}>
            {status.open && <span className="absolute inset-0 animate-ping rounded-full bg-[oklch(80%_0.17_155)] opacity-60 motion-reduce:hidden" />}
          </span>
          {status.label} <span className="num text-mist-faint">· {status.sydneyTime} Sydney</span>
        </span>
      </div>
    </header>
  );
}

/**
 * ⌘K search. Opens instantly with no animation: it's used constantly, and
 * anything slower than the keypress feels like lag.
 */
function SearchBox() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const term = q.trim();
    if (!term) {
      setResults([]);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await callTool<SearchResult[]>("search_securities", { query: term, limit: 7 }, ctrl.signal);
        setResults(res.ok ? res.result : []);
        setActive(0);
      } catch {
        /* aborted by the next keystroke */
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 140);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  function go(ticker: string) {
    setOpen(false);
    setQ("");
    input.current?.blur();
    router.push(`/s/${ticker}`);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      const pick = results[active];
      if (pick) go(pick.ticker);
      else if (/^[a-z0-9]{3,6}$/i.test(q.trim())) go(q.trim().toUpperCase());
    } else if (e.key === "Escape") {
      setOpen(false);
      input.current?.blur();
    }
  }

  const showList = open && q.trim().length > 0;

  return (
    <div className="relative w-full max-w-md">
      <label className="flex h-10 items-center gap-2.5 rounded-[14px] border border-white/12 bg-white/7 px-3 text-mist-soft transition-colors focus-within:border-white/30 focus-within:bg-white/12">
        <Search className="size-4 shrink-0" />
        <input
          ref={input}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={onKeyDown}
          placeholder="Search companies and ETFs"
          className="w-full bg-transparent text-[13px] text-mist outline-none placeholder:text-mist-faint"
          role="combobox"
          aria-expanded={showList}
          aria-controls="search-results"
          aria-autocomplete="list"
          spellCheck={false}
          autoComplete="off"
        />
        <kbd className="hidden shrink-0 rounded-md border border-white/15 px-1.5 py-0.5 font-sans text-[10.5px] text-mist-faint sm:block">⌘K</kbd>
      </label>

      {showList && (
        <div id="search-results" role="listbox" className="card absolute top-12 left-0 w-full overflow-hidden rounded-[18px] p-1.5 !bg-white/92 backdrop-blur-xl">
          {results.length === 0 ? (
            <p className="px-3 py-3 text-[13px] text-ink-faint">{loading ? "Searching…" : "No matches."}</p>
          ) : (
            results.map((r, i) => (
              <button
                key={r.ticker}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => go(r.ticker)}
                onMouseEnter={() => setActive(i)}
                className={"flex w-full items-center gap-3 rounded-[12px] px-2.5 py-2 text-left " + (i === active ? "bg-ink/6" : "")}
              >
                <span className="grid h-7 min-w-12 shrink-0 place-items-center rounded-[8px] bg-ink px-1.5 text-[11px] font-semibold tracking-wide text-white">
                  {r.market === "ASX" ? r.ticker : r.ticker.slice(0, r.ticker.lastIndexOf("."))}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-ink">{r.name}</span>
                  <span className="block truncate text-[11.5px] text-ink-faint">
                    {r.market !== "ASX" && <span className="font-medium text-tide-deep">{r.market} · </span>}
                    {r.kind === "etf" ? "ETF" : (r.industry ?? (r.market === "ASX" ? "Listed security" : "Shares"))}
                    {r.marketCap ? ` · ${compact(r.marketCap, "$")}` : ""}
                  </span>
                </span>
                {i === active && <CornerDownLeft className="size-3.5 text-ink-faint" />}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
