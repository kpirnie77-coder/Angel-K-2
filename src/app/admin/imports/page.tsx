import { prisma } from "@/lib/db";
import { ImportForm } from "./import-form";

export const metadata = { title: "Imports" };
export const dynamic = "force-dynamic";

export default async function Imports() {
  const jobs = await prisma.ingestJob.findMany({ orderBy: { startedAt: "desc" }, take: 25 });
  return (
    <div>
      <h1 className="text-3xl font-bold">Imports</h1>
      <p className="mt-2 max-w-2xl">Upload a CSV in the format described in <code>docs/CSV_FORMAT.md</code>. Rows that match an existing listing by phone number, or by name and city, update it. Rows marked non-legal, or with no matching legal category, are imported but held unpublished.</p>
      {/* TODO(PHASE-3): column mapping, diff preview before commit, rollback, and the Idaho State Bar / firm-website / Google Places / Yelp adapters. */}
      <ImportForm />
      <section aria-labelledby="jobs-h" className="mt-10">
        <h2 id="jobs-h" className="text-2xl font-bold">History</h2>
        <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Import history table">
          <table className="mt-3 w-full min-w-[640px] text-left text-sm">
            <caption className="sr-only">Last 25 import jobs</caption>
            <thead><tr className="border-b-2 border-border"><th scope="col" className="py-2 pr-4">Source</th><th scope="col" className="py-2 pr-4">Started</th><th scope="col" className="py-2 pr-4">Status</th><th scope="col" className="py-2 pr-4">Seen</th><th scope="col" className="py-2 pr-4">Created</th><th scope="col" className="py-2 pr-4">Updated</th><th scope="col" className="py-2">Skipped</th></tr></thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id} className="border-b border-border"><td className="py-2 pr-4">{j.sourceName}</td><td className="py-2 pr-4">{j.startedAt.toLocaleString("en-US")}</td><td className="py-2 pr-4">{j.status.toLowerCase()}</td><td className="py-2 pr-4">{j.recordsSeen}</td><td className="py-2 pr-4">{j.recordsCreated}</td><td className="py-2 pr-4">{j.recordsUpdated}</td><td className="py-2">{j.recordsSkipped}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
