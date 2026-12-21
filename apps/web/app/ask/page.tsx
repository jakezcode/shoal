import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { Ask } from "@/components/Ask";

export const metadata: Metadata = { title: "Ask" };

export default async function AskPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  return (
    <>
      <PageHeader
        title="Ask Shoal"
        subtitle="Ask in plain English. Claude answers from live ASX data, using the same tools the MCP server gives any agent."
      />
      <Ask initialQuestion={q?.slice(0, 600)} />
    </>
  );
}
