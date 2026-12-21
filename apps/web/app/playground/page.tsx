import type { Metadata } from "next";
import { toolCatalogue } from "@shoal/core";
import { PageHeader } from "@/components/ui";
import { Playground } from "@/components/Playground";

export const metadata: Metadata = { title: "Playground" };

export default async function PlaygroundPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const catalogue = toolCatalogue();
  const initialTool = catalogue.find((t) => t.name === sp.tool)?.name ?? "get_quote";
  // Links from other pages pre-fill arguments, e.g. ?tool=get_quote&ticker=CBA.
  const prefill: Record<string, string> = {};
  for (const key of ["ticker", "tickers", "query", "range"]) {
    const v = sp[key];
    if (v) prefill[key] = v;
  }
  return (
    <>
      <PageHeader
        title="Playground"
        subtitle="Run any of Shoal's MCP tools against live data. What you see here is exactly what Claude gets back."
      />
      <Playground catalogue={catalogue} initialTool={initialTool} prefill={prefill} />
    </>
  );
}
