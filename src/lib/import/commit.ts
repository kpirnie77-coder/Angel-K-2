import type { PrismaClient, Prisma } from "@prisma/client";

export type Db = PrismaClient | Prisma.TransactionClient;
import { domainOf, nameCityKey, slugify } from "@/lib/normalize";
import { REVIEW, canAutoMerge, dedupeScore, namedBranches } from "@/lib/dedupe";
import type { NormalizedRecord } from "./types";

/** What one row did, with enough detail to undo it (see rollback.ts). */
export type RowChange = {
  id: string;
  name: string;
  /** Fields this row changed on an existing listing, with their previous values. */
  before?: Record<string, unknown>;
  /** The values it wrote, so a rollback can tell whether someone edited them since. */
  after?: Record<string, unknown>;
  sourceRecord?: { id: string; previous?: Record<string, unknown> };
  addedCategoryIds?: string[];
  status?: string;
};
export type CommitResult = { action: "created" | "updated" | "skipped"; id?: string; reason?: string; queuedForReview?: number; change?: RowChange };

async function uniqueSlug(db: Db, base: string) {
  let slug = base;
  for (let i = 2; ; i++) {
    const [o, a] = await Promise.all([
      db.organization.findUnique({ where: { slug }, select: { id: true } }),
      db.attorney.findUnique({ where: { slug }, select: { id: true } }),
    ]);
    if (!o && !a) return slug;
    slug = `${base}-${i}`;
  }
}

/**
 * Upsert one normalized record. Matching order:
 *   1. the source's stable id (SourceRecord.sourceId) from an earlier import;
 *   2. exact normalized name + city;
 *   3. duplicate scoring (lib/dedupe.ts) over listings with the same phone or city:
 *      ≥ 0.85 is the same entity, 0.65–0.85 creates the listing and queues the pair for review.
 * A shared phone alone is never enough to merge (branch offices often share one number).
 */
export async function commitRecord(db: Db, rec: NormalizedRecord, actorId: string | null = null): Promise<CommitResult> {
  const key = nameCityKey(rec.name, rec.city);
  const domain = domainOf(rec.website);

  const suppressed = await db.suppression.findFirst({
    where: { OR: [{ nameCityKey: key }, ...(rec.phone ? [{ normalizedPhone: rec.phone }] : []), ...(domain ? [{ domain }] : [])] },
  });
  if (suppressed) return { action: "skipped", reason: `"${rec.name}": on suppression list (${suppressed.reason})` };

  // "source": the same source row seen again, so it may refresh fields; "match": a different
  // row judged to be the same entity, which may only fill blanks.
  let existing: { id: string; via: "source" | "match" } | null = null;
  if (rec.externalId) {
    const src = await db.sourceRecord.findFirst({
      where: { sourceId: rec.externalId, organizationId: { not: null }, organization: { status: { not: "DUPLICATE" } } },
      select: { organizationId: true },
    });
    if (src?.organizationId) existing = { id: src.organizationId, via: "source" };
  }
  const review: { id: string; score: number; reasons: string[] }[] = [];
  if (!existing) {
    const candidates = await db.organization.findMany({
      where: { status: { not: "DUPLICATE" }, OR: [...(rec.phone ? [{ phone: rec.phone }] : []), { city: rec.city }] },
      select: { id: true, name: true, city: true, phone: true, postalCode: true, website: true },
    });
    const exact = candidates.find((c) => nameCityKey(c.name, c.city) === key);
    // Rows without a stable id (the simple CSV format) refresh on an exact name + city match, as before.
    if (exact) existing = { id: exact.id, via: rec.externalId ? "match" : "source" };
    else {
      let best: { id: string; score: number } | null = null;
      for (const c of candidates) {
        if (namedBranches(rec, c)) continue;
        const s = dedupeScore(rec, c);
        if (canAutoMerge(s, c.city === rec.city)) {
          if (!best || s.score > best.score) best = { id: c.id, score: s.score };
        } else if (s.score >= REVIEW) review.push({ id: c.id, score: s.score, reasons: s.reasons });
      }
      if (best) existing = { id: best.id, via: "match" };
    }
  }

  const cityRegion = await db.region.findFirst({ where: { type: "CITY", name: rec.city } });
  const status = rec.hold?.status ?? (!rec.isLegal ? "UNPUBLISHED" : !rec.county || !cityRegion ? "DRAFT" : "PUBLISHED");
  const statusReason =
    rec.hold?.reason ??
    (!rec.isLegal
      ? rec.categorySlugs.length === 0
        ? `Held unpublished: no legal category matched (${rec.unmatchedCategories.join(", ") || "none given"})`
        : "Held unpublished: marked non-legal in import"
      : status === "DRAFT"
        ? `Needs review: city "${rec.city}" is not in the Idaho lookup (Appendix A)`
        : null);

  const data = {
    name: rec.name,
    legalName: rec.legalName ?? null,
    entityType: rec.entityType,
    description: rec.description ?? null,
    website: rec.website ?? null,
    phone: rec.phone ?? null,
    email: rec.email ?? null,
    addressLine1: rec.addressLine1 ?? null,
    addressLine2: rec.addressLine2 ?? null,
    city: rec.city,
    county: rec.county ?? "Unknown",
    postalCode: rec.postalCode ?? null,
    regionId: cityRegion?.id ?? null,
    latitude: rec.latitude ?? null,
    longitude: rec.longitude ?? null,
    languages: rec.languages,
    hours: (rec.hours ?? undefined) as Prisma.InputJsonValue | undefined,
  };

  // Keep the record's order: its first category is the primary one.
  const categories = (await db.category.findMany({ where: { slug: { in: rec.categorySlugs } }, select: { id: true, slug: true } })).sort(
    (x, y) => rec.categorySlugs.indexOf(x.slug) - rec.categorySlugs.indexOf(y.slug),
  );
  const sourceData = {
    sourceName: rec.source.name,
    sourceType: rec.source.type,
    sourceId: rec.externalId ?? null,
    sourceUrl: rec.source.url,
    payload: rec.raw as Prisma.InputJsonValue,
    retrievedAt: rec.source.retrievedAt,
    licenseNotes: rec.source.licenseNotes ?? null,
  };

  if (existing) {
    // Re-imports only add information: empty incoming values never overwrite stored ones,
    // and status is untouched so an admin's unpublish decision sticks. A merged-in row from a
    // different source record only fills fields that are still blank.
    const current = (await db.organization.findUnique({ where: { id: existing.id } })) as Record<string, unknown> | null;
    const blank = (v: unknown) => v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0) || v === "Unknown";
    const fill = Object.fromEntries(
      Object.entries(data).filter(([k, v]) => !blank(v) && (existing.via === "source" || blank(current?.[k]))),
    );
    const before = Object.fromEntries(Object.keys(fill).filter((k) => JSON.stringify(current?.[k]) !== JSON.stringify(fill[k])).map((k) => [k, current?.[k] ?? null]));
    await db.organization.update({ where: { id: existing.id }, data: fill });
    // Same source seen again → refresh its record instead of piling up copies.
    const prior = await db.sourceRecord.findFirst({
      where: rec.externalId
        ? { organizationId: existing.id, sourceId: rec.externalId }
        : { organizationId: existing.id, sourceName: sourceData.sourceName, sourceUrl: sourceData.sourceUrl, sourceId: null },
    });
    let sourceRecord: RowChange["sourceRecord"];
    if (prior) {
      await db.sourceRecord.update({ where: { id: prior.id }, data: sourceData });
      const { sourceName, sourceType, sourceId, sourceUrl, payload, retrievedAt, licenseNotes, ttlDays } = prior;
      sourceRecord = { id: prior.id, previous: { sourceName, sourceType, sourceId, sourceUrl, payload, retrievedAt, licenseNotes, ttlDays } };
    } else sourceRecord = { id: (await db.sourceRecord.create({ data: { ...sourceData, organizationId: existing.id } })).id };
    const linked = await db.organizationCategory.findMany({ where: { organizationId: existing.id }, select: { categoryId: true, isPrimary: true } });
    const hasPrimary = linked.some((l) => l.isPrimary);
    const addedCategoryIds = categories.filter((c) => !linked.some((l) => l.categoryId === c.id)).map((c) => c.id);
    if (addedCategoryIds.length) {
      await db.organizationCategory.createMany({ data: addedCategoryIds.map((categoryId, i) => ({ organizationId: existing.id, categoryId, isPrimary: !hasPrimary && i === 0 })) });
    }
    await db.auditLog.create({ data: { actorId, action: "import.update", entityType: "Organization", entityId: existing.id, after: { source: rec.source.url } } });
    return { action: "updated", id: existing.id, change: { id: existing.id, name: String(current?.name ?? rec.name), before, after: Object.fromEntries(Object.keys(before).map((k) => [k, fill[k]])), sourceRecord, addedCategoryIds } };
  }

  const slug = await uniqueSlug(db, rec.slugHint ?? slugify(`${rec.name} ${rec.city}`));
  const org = await db.organization.create({
    data: {
      ...data,
      slug,
      status,
      statusReason,
      categories: { create: categories.map((c, i) => ({ categoryId: c.id, isPrimary: i === 0 })) },
      sourceRecords: { create: sourceData },
    },
  });

  for (const a of rec.attorneys) {
    const aslug = await uniqueSlug(db, slugify(`${a.fullName} ${rec.city}`));
    const [firstName, ...rest] = a.fullName.split(" ");
    await db.attorney.create({
      data: {
        slug: aslug,
        fullName: a.fullName,
        firstName,
        lastName: rest.at(-1) ?? null,
        // Bar numbers from a CSV are unverified until the Idaho State Bar adapter (Phase 3) confirms them.
        barNumber: a.barNumber ?? null,
        barStatus: "UNKNOWN",
        organizationId: org.id,
        status: status === "PUBLISHED" ? "PUBLISHED" : "DRAFT",
        sourceRecords: { create: sourceData },
      },
    });
  }

  for (const r of review) {
    await db.duplicateCandidate.upsert({
      where: { aId_bId: { aId: r.id, bId: org.id } },
      create: { aId: r.id, bId: org.id, score: r.score, reasons: r.reasons },
      update: {},
    });
  }

  await db.auditLog.create({ data: { actorId, action: "import.create", entityType: "Organization", entityId: org.id, after: { status, source: rec.source.url } } });
  return { action: "created", id: org.id, queuedForReview: review.length, change: { id: org.id, name: org.name, status } };
}

