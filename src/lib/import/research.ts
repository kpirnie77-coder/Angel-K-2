import type { PrismaClient } from "@prisma/client";
import { RESEARCHED_AREAS } from "@/data/practice-area-research";

type Db = PrismaClient;

/** Directory sites whose profiles we read practice areas from (everything else is the firm's own site). */
const DIRECTORY_HOSTS = /(avvo|justia|superlawyers|bestlawyers|lawyers\.com|lawinfo|martindale|findlaw|bbb\.org|lawyer\.com|forthepeople|idahonews)/i;

function sourceLabel(url: string) {
  const host = new URL(url).hostname.replace(/^www\d?\./, "");
  return { host, type: DIRECTORY_HOSTS.test(host) ? ("MANUAL" as const) : ("FIRM_WEBSITE" as const) };
}

const key = (name: string, city: string) => `${name.trim().toLowerCase()}|${city.trim().toLowerCase()}`;

/**
 * Published listings that came in with no practice area, matched by exact name and city to the
 * practice areas found for them in a public source (the firm's own site or a directory profile).
 * Only listings that still have no category are touched.
 */
export async function planResearchedAreas(db: Db) {
  const wanted = new Map(RESEARCHED_AREAS.map((r) => [key(r.name, r.city), r]));
  const orgs = await db.organization.findMany({
    where: { status: "PUBLISHED", categories: { none: {} } },
    select: { id: true, name: true, city: true },
  });
  const matches = orgs.flatMap((o) => {
    const r = wanted.get(key(o.name, o.city));
    return r ? [{ id: o.id, name: o.name, city: o.city, areas: r.areas, source: r.source }] : [];
  });
  return { matches, withoutAreas: orgs.length, researched: RESEARCHED_AREAS.length };
}

export async function applyResearchedAreas(db: Db, actorId: string) {
  const { matches } = await planResearchedAreas(db);
  const cats = new Map((await db.category.findMany({ select: { id: true, slug: true } })).map((c) => [c.slug, c.id]));
  const now = new Date();
  for (let i = 0; i < matches.length; i += 25) {
    await Promise.all(
      matches.slice(i, i + 25).map(async (m) => {
        const ids = m.areas.map((s) => cats.get(s)).filter((x): x is string => Boolean(x));
        if (!ids.length) return;
        const { host, type } = sourceLabel(m.source);
        await db.$transaction([
          db.organizationCategory.createMany({ data: ids.map((categoryId, n) => ({ organizationId: m.id, categoryId, isPrimary: n === 0 })), skipDuplicates: true }),
          db.sourceRecord.create({
            data: { organizationId: m.id, sourceName: `Practice areas listed at ${host}`, sourceType: type, sourceUrl: m.source, payload: { practiceAreas: m.areas }, retrievedAt: now },
          }),
          db.auditLog.create({ data: { actorId, action: "listing.add_researched_areas", entityType: "Organization", entityId: m.id, after: { categories: m.areas, source: m.source } } }),
        ]);
      }),
    );
  }
  return { updated: matches.length };
}
