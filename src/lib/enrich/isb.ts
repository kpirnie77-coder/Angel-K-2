import type { BarStatus, PrismaClient } from "@prisma/client";

/**
 * Idaho State Bar (adapter priority #2): name, bar number, admission and license status only.
 *
 * Verification is admin-assisted: we link to the Bar's public roster search and an admin
 * records what it shows. We do not scrape the roster; switch to an automated adapter only
 * if the Bar offers a data feed or its terms permit automated lookups.
 * Every verified profile links back to the roster, and is re-checked monthly.
 */
export const ISB_SOURCE = "Idaho State Bar attorney roster";
export const ISB_ROSTER_URL = process.env.ISB_ROSTER_URL ?? "https://isb.idaho.gov/licensing-mcle/attorney-roster-search/";
export const REVERIFY_DAYS = 30;

export async function recordBarCheck(
  db: PrismaClient,
  attorneyId: string,
  input: { barNumber: string; status: BarStatus; admissionYear?: number | null; rosterUrl?: string | null; actorId: string | null; now?: Date },
) {
  const now = input.now ?? new Date();
  const url = input.rosterUrl || ISB_ROSTER_URL;
  const before = await db.attorney.findUniqueOrThrow({ where: { id: attorneyId }, select: { barNumber: true, barStatus: true } });
  await db.$transaction([
    db.attorney.update({
      where: { id: attorneyId },
      data: { barNumber: input.barNumber, barStatus: input.status, barAdmissionYear: input.admissionYear ?? undefined, licenseVerifiedAt: now, licenseSourceUrl: url },
    }),
    db.sourceRecord.deleteMany({ where: { attorneyId, sourceName: ISB_SOURCE } }),
    db.sourceRecord.create({
      data: {
        attorneyId,
        sourceName: ISB_SOURCE,
        sourceType: "PUBLIC_RECORD",
        sourceId: input.barNumber,
        sourceUrl: url,
        retrievedAt: now,
        ttlDays: REVERIFY_DAYS,
        payload: { barNumber: input.barNumber, status: input.status, admissionYear: input.admissionYear ?? null, checkedBy: input.actorId },
        licenseNotes: "Checked by an editor against the Idaho State Bar's public roster.",
      },
    }),
    db.auditLog.create({ data: { actorId: input.actorId, action: "attorney.bar-check", entityType: "Attorney", entityId: attorneyId, before, after: { barNumber: input.barNumber, status: input.status } } }),
  ]);
}

/** Published attorneys never checked, or last checked more than 30 days ago. */
export function dueForBarCheck(db: PrismaClient, now = new Date(), take = 50) {
  return db.attorney.findMany({
    where: { status: "PUBLISHED", OR: [{ licenseVerifiedAt: null }, { licenseVerifiedAt: { lt: new Date(now.getTime() - REVERIFY_DAYS * 864e5) } }] },
    orderBy: [{ licenseVerifiedAt: { sort: "asc", nulls: "first" } }],
    take,
    include: { organization: { select: { id: true, name: true } } },
  });
}
