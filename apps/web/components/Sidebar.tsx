"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGrid, GitCompareArrows, TerminalSquare, Plug, FolderGit2, Sparkles, FileText } from "lucide-react";
import { Logo } from "./Logo";
import { REPO_URL } from "@/lib/shoal";

const NAV = [
  { group: "Market", items: [
    { href: "/", label: "Overview", icon: LayoutGrid },
    { href: "/ask", label: "Ask", icon: Sparkles },
    { href: "/reports", label: "Reports", icon: FileText },
    { href: "/compare", label: "Compare", icon: GitCompareArrows },
  ] },
  { group: "Developers", items: [
    { href: "/playground", label: "Playground", icon: TerminalSquare },
    { href: "/connect", label: "Connect to Claude", icon: Plug },
  ] },
];

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/" || pathname.startsWith("/s/");
  return pathname.startsWith(href);
}

export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="glass-dark sticky top-4 hidden h-[calc(100dvh-2rem)] w-60 shrink-0 flex-col rounded-[28px] p-3 text-mist lg:flex">
      <Link href="/" className="flex items-center gap-2.5 rounded-[18px] px-2.5 py-2">
        <span className="grid size-9 place-items-center rounded-[12px] bg-white/12 text-tide ring-1 ring-white/15">
          <Logo />
        </span>
        <span className="leading-tight">
          <span className="block text-[15px] font-semibold tracking-tight">Shoal</span>
          <span className="block text-[11px] text-mist-faint">ASX data for agents</span>
        </span>
      </Link>

      <nav className="mt-5 flex flex-col gap-5">
        {NAV.map((g) => (
          <div key={g.group}>
            <p className="px-3 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-mist-faint">{g.group}</p>
            <ul className="flex flex-col gap-0.5">
              {g.items.map(({ href, label, icon: Icon }) => {
                const active = isActive(pathname, href);
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      className={
                        "flex h-9 items-center gap-2.5 rounded-[12px] px-3 text-[13px] font-medium transition-colors duration-150 " +
                        (active
                          ? "bg-tide text-ink shadow-[inset_0_1px_0_rgb(255_255_255/0.5),0_6px_18px_-8px_oklch(80%_0.12_205/0.8)]"
                          : "text-mist-soft hover:bg-white/8 hover:text-mist")
                      }
                    >
                      <Icon className="size-4" strokeWidth={active ? 2.2 : 1.9} />
                      {label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="mt-auto rounded-[18px] border border-white/12 bg-white/6 p-3">
        <p className="text-[12px] font-medium text-mist">Open source · MIT</p>
        <p className="mt-0.5 text-[11px] leading-snug text-mist-faint">Six MCP tools over live ASX data. No API key.</p>
        <a href={REPO_URL} className="btn mt-2.5 h-8 w-full justify-center bg-white/90 px-3 text-[12px] text-ink hover:bg-white">
          <FolderGit2 className="size-3.5" strokeWidth={2.2} /> View on GitHub
        </a>
      </div>
    </aside>
  );
}

/** Below lg the sidebar folds into a row of pills under the top bar. */
export function MobileNav() {
  const pathname = usePathname();
  const items = NAV.flatMap((g) => g.items);
  return (
    <nav className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 lg:hidden [mask:linear-gradient(90deg,black_85%,transparent)]">
      {items.map(({ href, label, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            className={
              "glass-dark flex h-9 shrink-0 items-center gap-2 rounded-full px-3.5 text-[13px] font-medium " +
              (active ? "!bg-tide text-ink" : "text-mist-soft")
            }
          >
            <Icon className="size-4" /> {label}
          </Link>
        );
      })}
    </nav>
  );
}
