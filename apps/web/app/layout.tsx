import type { Metadata, Viewport } from "next";
import { Instrument_Sans, JetBrains_Mono } from "next/font/google";
import { marketStatus } from "@shoal/core";
import { Sidebar, MobileNav } from "@/components/Sidebar";
import { Topbar } from "@/components/Topbar";
import "./globals.css";

const sans = Instrument_Sans({ subsets: ["latin"], variable: "--font-instrument", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Shoal — ASX market data for AI agents", template: "%s · Shoal" },
  description:
    "An open-source MCP server that gives Claude and other agents live ASX quotes, fundamentals, announcements and price history. With a playground to try every tool.",
};

export const dynamic = "force-dynamic";

export const viewport: Viewport = { themeColor: "#123447" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const status = marketStatus();
  return (
    <html lang="en-AU" className={`${sans.variable} ${mono.variable}`}>
      <body className="font-sans">
        <div className="water" aria-hidden>
          <span />
          <span />
          <span />
        </div>
        <div className="mx-auto flex max-w-[1500px] gap-4 p-3 sm:p-4">
          <Sidebar />
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <Topbar status={status} />
            <MobileNav />
            <main className="glass-pane min-h-[calc(100dvh-6.5rem)] rounded-[32px] p-3 sm:p-4">{children}</main>
          </div>
        </div>
      </body>
    </html>
  );
}
