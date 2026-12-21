import Link from "next/link";
import { PageHeader } from "@/components/ui";

export default function NotFound() {
  return (
    <>
      <PageHeader title="Not on the ASX" subtitle="That code isn't listed, or it's been delisted. Try searching by company name." />
      <div className="px-3 sm:px-4">
        <Link href="/" className="btn btn-glass">Back to overview</Link>
      </div>
    </>
  );
}
