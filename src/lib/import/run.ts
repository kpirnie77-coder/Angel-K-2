import type { PrismaClient, Prisma } from "@prisma/client";
import Papa from "papaparse";
import { csvAdapter } from "./csv-adapter";
import { directoryCsvAdapter, isDirectoryCsv } from "./directory-csv-adapter";
import { commitRecord, type Db, type RowChange } from "./commit";

/** Pick the adapter from the header row: the directory-export format, or the simple format in docs/CSV_FORMAT.md. */
export function adapterFor(text: string) {
  const header = Papa.parse<string[]>(text, { preview: 1 }).data[0] ?? [];
  return isDirectoryCsv(header) ? directoryCsvAdapter : csvAdapter;
}

export type ImportChanges = { created: RowChange[]; updated: RowChange[] };
export type ImportSummary = {
  jobId: string;
  adapter: string;
  seen: number;
  created: number;
  updated: number;
  skipped: number;
  heldUnpublished: number;
  heldForReview: number;
  duplicatePairsQueued: number;
  errors: string[];
  changes: ImportChanges;
};

/** The row loop, shared by real imports and previews. */
async function importRows(db: Db, text: string, actorId: string | null) {
  const adapter = adapterFor(text);
  const errors: string[] = [];
  const changes: ImportChanges = { created: [], updated: [] };
  let skipped = 0, unpublished = 0, drafts = 0, reviewPairs = 0;
  const rows = await adapter.fetch({ text });
  for (const [i, raw] of rows.entries()) {
    try {
      const rec = await adapter.normalize(raw);
      if ("skip" in rec) {
        skipped++;
        errors.push(`Row ${i + 2}: ${rec.skip}`);
        continue;
      }
      const r = await commitRecord(db, rec, actorId);
      if (r.action === "skipped") {
        skipped++;
        if (r.reason) errors.push(`Row ${i + 2}: ${r.reason}`);
        continue;
      }
      if (rec.hold?.status === "UNPUBLISHED" || (!rec.hold && !rec.isLegal)) unpublished++;
      else if (rec.hold?.status === "DRAFT") drafts++;
      reviewPairs += r.queuedForReview ?? 0;
      if (r.change) changes[r.action === "created" ? "created" : "updated"].push(r.change);
    } catch (e) {
      skipped++;
      errors.push(`Row ${i + 2}: ${(e as Error).message}`);
    }
  }
  return {
    adapter: adapter.name,
    seen: rows.length,
    created: changes.created.length,
    updated: changes.updated.length,
    skipped,
    heldUnpublished: unpublished,
    heldForReview: drafts,
    duplicatePairsQueued: reviewPairs,
    errors,
    changes,
  };
}

/** Run a CSV import end-to-end and record an IngestJob (with its changes, for rollback). */
export async function runCsvImport(db: PrismaClient, text: string, opts: { sourceName?: string; actorId?: string | null; jobId?: string } = {}): Promise<ImportSummary> {
  const job = opts.jobId
    ? await db.ingestJob.update({ where: { id: opts.jobId }, data: { status: "RUNNING", startedAt: new Date() } })
    : await db.ingestJob.create({ data: { sourceName: opts.sourceName ?? adapterFor(text).name, actorId: opts.actorId ?? null } });
  try {
    const r = await importRows(db, text, opts.actorId ?? null);
    await db.ingestJob.update({
      where: { id: job.id },
      data: {
        finishedAt: new Date(),
        status: "SUCCEEDED",
        recordsSeen: r.seen,
        recordsCreated: r.created,
        recordsUpdated: r.updated,
        recordsSkipped: r.skipped,
        errors: r.errors as Prisma.InputJsonValue,
        changes: r.changes as unknown as Prisma.InputJsonValue,
        pendingText: null,
      },
    });
    return { jobId: job.id, ...r };
  } catch (e) {
    await db.ingestJob.update({ where: { id: job.id }, data: { finishedAt: new Date(), status: "FAILED", errors: [(e as Error).message], pendingText: null } });
    throw e;
  }
}

class PreviewDone extends Error {
  constructor(readonly result: Awaited<ReturnType<typeof importRows>>) {
    super("preview");
  }
}

/**
 * Dry run: the whole import runs inside a transaction that is then rolled back, so the
 * preview shows exactly what a real run would do (same matching, holds and duplicates).
 * The file is kept on the job until the admin commits or discards it.
 */
export async function previewCsvImport(db: PrismaClient, text: string, opts: { sourceName: string; actorId: string | null }): Promise<ImportSummary> {
  let result: Awaited<ReturnType<typeof importRows>>;
  try {
    await db.$transaction(
      async (tx) => {
        throw new PreviewDone(await importRows(tx, text, opts.actorId));
      },
      { timeout: 10 * 60_000, maxWait: 30_000 },
    );
    throw new Error("unreachable");
  } catch (e) {
    if (!(e instanceof PreviewDone)) throw e;
    result = e.result;
  }
  const job = await db.ingestJob.create({
    data: {
      sourceName: opts.sourceName,
      actorId: opts.actorId,
      status: "PREVIEW",
      recordsSeen: result.seen,
      recordsCreated: result.created,
      recordsUpdated: result.updated,
      recordsSkipped: result.skipped,
      errors: result.errors as Prisma.InputJsonValue,
      changes: result.changes as unknown as Prisma.InputJsonValue,
      pendingText: text,
    },
  });
  return { jobId: job.id, ...result };
}

/** Commit a previewed file. */
export async function commitPreview(db: PrismaClient, jobId: string, actorId: string | null) {
  const job = await db.ingestJob.findUnique({ where: { id: jobId } });
  if (!job || job.status !== "PREVIEW" || !job.pendingText) throw new Error("That preview has already been used or discarded.");
  return runCsvImport(db, job.pendingText, { jobId, actorId });
}
