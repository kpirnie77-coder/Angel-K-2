import type { PrismaClient, Prisma } from "@prisma/client";
import { domainOf, nameCityKey, slugify } from "@/lib/normalize";
import type { NormalizedRecord } from "./types";

export type CommitResult = { action: "created" | "updated" | "skipped"; id?: string; reason?: string };

async function uniqueSlug(db: PrismaClient, base: string) {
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
 * Upsert one normalized record. Dedupe here is the cheap exact-match pass
 * (same E.164 phone, or same normalized name+city). Fuzzy scoring and the
 * review queue arrive in Phase 3.
 */
export async function commitRecord(db: PrismaClient, rec: NormalizedRecord, actorId: string | null = null): Promise<CommitResult> {
  const key = nameCityKey(rec.name, rec.city);
  const domain = domainOf(rec.website);

  const suppressed = await db.suppression.findFirst({
    where: { OR: [{ nameCityKey: key }, ...(rec.phone ? [{ normalizedPhone: rec.phone }] : []), ...(domain ? [{ domain }] : [])] },
  });
  if (suppressed) return { action: "skipped", reason: `"${rec.name}": on suppression list (${suppressed.reason})` };

  const candidates = await db.organization.findMany({
    where: { status: { not: "DUPLICATE" }, OR: [...(rec.phone ? [{ phone: rec.phone }] : []), { city: rec.city }] },
    select: { id: true, name: true, city: true, phone: true },
  });
  const existing = candidates.find((c) => (rec.phone && c.phone === rec.phone) || nameCityKey(c.name, c.city) === key);

  const cityRegion = await db.region.findFirst({ where: { type: "CITY", name: rec.city } });
  const status = !rec.isLegal ? "UNPUBLISHED" : !rec.county || !cityRegion ? "DRAFT" : "PUBLISHED";
  const statusReason = !rec.isLegal
    ? rec.categorySlugs.length === 0
      ? `Held unpublished: no legal category matched (${rec.unmatchedCategories.join(", ") || "none given"})`
      : "Held unpublished: marked non-legal in import"
    : status === "DRAFT"
      ? `Needs review: city "${rec.city}" is not in the Idaho lookup (Appendix A)`
      : null;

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
    languages: rec.languages,
    hours: (rec.hours ?? undefined) as Prisma.InputJsonValue | undefined,
  };

  const categories = await db.category.findMany({ where: { slug: { in: rec.categorySlugs } }, select: { id: true, slug: true } });
  const sourceData = {
    sourceName: rec.source.name,
    sourceType: rec.source.type,
    sourceUrl: rec.source.url,
    payload: rec.raw as Prisma.InputJsonValue,
    retrievedAt: rec.source.retrievedAt,
    licenseNotes: rec.source.licenseNotes ?? null,
  };

  if (existing) {
    // Re-imports only add information: empty incoming values never overwrite stored ones,
    // and status is untouched so an admin's unpublish decision sticks.
    const fill = Object.fromEntries(
      Object.entries(data).filter(([k, v]) => v !== null && v !== undefined && v !== "" && !(Array.isArray(v) && v.length === 0) && !(k === "county" && v === "Unknown")),
    );
    await db.organization.update({ where: { id: existing.id }, data: { ...fill, sourceRecords: { create: sourceData } } });
    for (const [i, c] of categories.entries()) {
      await db.organizationCategory.upsert({
        where: { organizationId_categoryId: { organizationId: existing.id, categoryId: c.id } },
        create: { organizationId: existing.id, categoryId: c.id, isPrimary: i === 0 },
        update: {},
      });
    }
    await db.auditLog.create({ data: { actorId, action: "import.update", entityType: "Organization", entityId: existing.id, after: { source: rec.source.url } } });
    return { action: "updated", id: existing.id };
  }

  const slug = await uniqueSlug(db, slugify(`${rec.name} ${rec.city}`));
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

  await db.auditLog.create({ data: { actorId, action: "import.create", entityType: "Organization", entityId: org.id, after: { status, source: rec.source.url } } });
  return { action: "created", id: org.id };
}

