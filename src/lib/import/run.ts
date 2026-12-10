import type { PrismaClient, Prisma } from "@prisma/client";
import { csvAdapter } from "./csv-adapter";
import { commitRecord } from "./commit";

/** Run a CSV import end-to-end and record an IngestJob. */
export async function runCsvImport(db: PrismaClient, text: string, opts: { sourceName?: string; actorId?: string | null } = {}) {
  const job = await db.ingestJob.create({ data: { sourceName: opts.sourceName ?? csvAdapter.name } });
  const errors: string[] = [];
  let created = 0, updated = 0, skipped = 0, unpublished = 0;
  const rows = await csvAdapter.fetch({ text });
  for (const raw of rows) {
    try {
      const rec = await csvAdapter.normalize(raw);
      if ("skip" in rec) {
        skipped++;
        errors.push(rec.skip);
        continue;
      }
      if (!rec.isLegal) unpublished++;
      const r = await commitRecord(db, rec, opts.actorId ?? null);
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
  return { jobId: job.id, seen: rows.length, created, updated, skipped, heldUnpublished: unpublished, errors };
}
