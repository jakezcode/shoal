"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { CODE } from "@/lib/format";

/** Edits the ?t= list. The page re-renders on the server with the new codes. */
export function TickerPicker({ tickers }: { tickers: string[] }) {
  const router = useRouter();
  const [draft, setDraft] = useState("");
  const set = (next: string[]) => router.push(`/compare?t=${next.join(",")}`);

  function add() {
    const t = draft.trim().toUpperCase();
    setDraft("");
    if (CODE.test(t) && !tickers.includes(t) && tickers.length < 5) set([...tickers, t]);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {tickers.map((t) => (
        <span key={t} className="flex h-9 items-center gap-1 rounded-full border border-white/20 bg-white/14 pr-1 pl-3.5 text-[13px] font-semibold text-white">
          {t}
          <button
            onClick={() => set(tickers.filter((x) => x !== t))}
            disabled={tickers.length <= 2}
            aria-label={`Remove ${t}`}
            className="grid size-7 place-items-center rounded-full text-mist-soft transition-colors hover:bg-white/15 hover:text-white disabled:opacity-30"
          >
            <X className="size-3.5" />
          </button>
        </span>
      ))}
      {tickers.length < 5 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
          className="flex h-9 items-center rounded-full border border-dashed border-white/30 pr-1 pl-3.5"
        >
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Add code"
            maxLength={13}
            className="w-24 bg-transparent text-[13px] font-semibold text-white uppercase outline-none placeholder:font-normal placeholder:text-mist-faint placeholder:normal-case"
          />
          <button type="submit" aria-label="Add" className="grid size-7 place-items-center rounded-full text-mist-soft hover:bg-white/15 hover:text-white">
            <Plus className="size-3.5" />
          </button>
        </form>
      )}
    </div>
  );
}
