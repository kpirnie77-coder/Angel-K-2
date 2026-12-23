import Link from "next/link";
import { prisma } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { ImportForm } from "./import-form";
import { rollbackImport } from "../actions";

export const metadata = { title: "Imports" };
export const dynamic = "force-dynamic";

type Q = { msg?: string; n?: string; u?: string; d?: string; k?: string };

function message(q: Q) {
  if (q.msg === "imported") return `Import finished: ${q.n ?? 0} new and ${q.u ?? 0} updated listings saved.`;
  if (q.msg === "discarded") return "Preview discarded. Nothing was saved.";
  if (q.msg === "rolledback") return `Import rolled back: ${q.d ?? 0} listings removed, ${q.u ?? 0} restored${Number(q.k) ? `, ${q.k} kept because they were claimed, featured or contacted since` : ""}.`;
  return null;
}

export default async function Imports({ searchParams }: { searchParams: Promise<Q> }) {
  const q = await searchParams;
  const msg = message(q);
  const jobs = await prisma.ingestJob.findMany({ where: { status: { not: "PREVIEW" } }, orderBy: { startedAt: "desc" }, take: 25 });
  return (
    <div>
      <h1 className="text-3xl font-bold">Imports</h1>
      {msg ? (
        <p role="status" className="mt-4 rounded-lg border-2 border-success p-3 font-semibold">
          {msg}
        </p>
      ) : null}
      <p className="mt-2 max-w-2xl">
        Upload a CSV in either format described in <code>docs/CSV_FORMAT.md</code>; the format is detected from the header row. You&apos;ll see what would change before anything is saved. Rows that are not legal providers, or match no legal category, are imported but held unpublished. Possible duplicates go to the Duplicates queue.
      </p>
      <ImportForm />
      <p className="mt-4">
        <Link href="/admin/imports/held" className="link">Review held listings</Link>: rows held back from earlier imports, re-checked and ready to publish.
      </p>
      <p className="mt-2">
        <Link href="/admin/imports/practice-areas" className="link">Add researched practice areas</Link>: practice areas found on firm websites and directory profiles for listings that came in with none.
      </p>
      <p className="mt-2">
        <Link href="/admin/imports/logos" className="link">Logos and headshots</Link>: pull each firm&apos;s own logo from its website, and review or remove the logos listings show.
      </p>
      <section aria-labelledby="jobs-h" className="mt-10">
        <h2 id="jobs-h" className="text-2xl font-bold">
          History
        </h2>
        <p className="mt-1 text-muted-foreground">Rolling back removes the listings an import created and restores the fields it changed. Listings claimed, featured or contacted since are kept, and later manual edits are not undone.</p>
        <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Import history table">
          <table className="mt-3 w-full min-w-[760px] text-left text-sm">
            <caption className="sr-only">Last 25 import jobs</caption>
            <thead>
              <tr className="border-b-2 border-border">
                <th scope="col" className="py-2 pr-4">Source</th>
                <th scope="col" className="py-2 pr-4">Started</th>
                <th scope="col" className="py-2 pr-4">Status</th>
                <th scope="col" className="py-2 pr-4">Seen</th>
                <th scope="col" className="py-2 pr-4">Created</th>
                <th scope="col" className="py-2 pr-4">Updated</th>
                <th scope="col" className="py-2 pr-4">Skipped</th>
                <th scope="col" className="py-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id} className="border-b border-border">
                  <td className="py-2 pr-4">{j.sourceName}</td>
                  <td className="py-2 pr-4">{j.startedAt.toLocaleString("en-US")}</td>
                  <td className="py-2 pr-4">{j.status === "ROLLED_BACK" ? "rolled back" : j.status.toLowerCase()}</td>
                  <td className="py-2 pr-4">{j.recordsSeen}</td>
                  <td className="py-2 pr-4">{j.recordsCreated}</td>
                  <td className="py-2 pr-4">{j.recordsUpdated}</td>
                  <td className="py-2 pr-4">{j.recordsSkipped}</td>
                  <td className="py-2">
                    {j.status === "SUCCEEDED" && j.changes ? (
                      <form action={rollbackImport}>
                        <input type="hidden" name="jobId" value={j.id} />
                        <Button type="submit" variant="outline">
                          Roll back<span className="sr-only"> import from {j.startedAt.toLocaleString("en-US")}</span>
                        </Button>
                      </form>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
