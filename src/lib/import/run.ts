import type { PrismaClient, Prisma } from "@prisma/client";
import Papa from "papaparse";
import { csvAdapter } from "./csv-adapter";
import { directoryCsvAdapter, isDirectoryCsv } from "./directory-csv-adapter";
import { commitRecord } from "./commit";

/** Pick the adapter from the header row: the directory-export format, or the simple format in docs/CSV_FORMAT.md. */
export function adapterFor(text: string) {
  const header = Papa.parse<string[]>(text, { preview: 1 }).data[0] ?? [];
  return isDirectoryCsv(header) ? directoryCsvAdapter : csvAdapter;
}

/** Run a CSV import end-to-end and record an IngestJob. */
export async function runCsvImport(db: PrismaClient, text: string, opts: { sourceName?: string; actorId?: string | null } = {}) {
  const adapter = adapterFor(text);
  const job = await db.ingestJob.create({ data: { sourceName: opts.sourceName ?? adapter.name } });
  const errors: string[] = [];
  let created = 0, updated = 0, skipped = 0, unpublished = 0, drafts = 0, reviewPairs = 0;
  const rows = await adapter.fetch({ text });
  for (const raw of rows) {
    try {
      const rec = await adapter.normalize(raw);
      if ("skip" in rec) {
        skipped++;
        errors.push(rec.skip);
        continue;
      }
      const r = await commitRecord(db, rec, opts.actorId ?? null);
      if (r.action !== "skipped") {
        if (rec.hold?.status === "UNPUBLISHED" || (!rec.hold && !rec.isLegal)) unpublished++;
        else if (rec.hold?.status === "DRAFT") drafts++;
      }
      reviewPairs += r.queuedForReview ?? 0;
      if (r.action === "created") created++;
      else if (r.action === "updated") updated++;
      else {
        skipped++;
        if (r.reason) errors.push(r.reason);
      }
    } catch (e) {
      skipped++;
      errors.push(`row error: ${(e as Error).message}`);
    }
  }
  await db.ingestJob.update({
    where: { id: job.id },
    data: { finishedAt: new Date(), status: "SUCCEEDED", recordsSeen: rows.length, recordsCreated: created, recordsUpdated: updated, recordsSkipped: skipped, errors: errors as Prisma.InputJsonValue },
  });
  return { jobId: job.id, adapter: adapter.name, seen: rows.length, created, updated, skipped, heldUnpublished: unpublished, heldForReview: drafts, duplicatePairsQueued: reviewPairs, errors };
}
