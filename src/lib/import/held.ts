import type { PrismaClient } from "@prisma/client";
import { COUNTIES, lookupCity } from "@/data/idaho-geography";
import { CENSUS_CITIES } from "@/data/census-idaho";
import { NON_LEGAL_NAME } from "@/data/seed-review";
import { TAXONOMY } from "@/data/taxonomy";
import { REVIEW, dedupeScore, namedBranches } from "@/lib/dedupe";
import { mapPracticeAreas, slugify } from "@/lib/normalize";

/**
 * Listings the first import held back: rows with no matching practice area, and rows in towns
 * that weren't in the Idaho lookup yet. This re-checks them with the current taxonomy and
 * geography, reads practice areas from the firm's own name where it says one, and publishes
 * the ones that aren't possible duplicates of a published listing.
 */
const HELD_REASON = /^(Held unpublished: no legal category matched|Needs review: city )/;

/** Not law practices, even though they came in with the legal listings. */
const NOT_A_LAW_PRACTICE = /\b(legalshield|idshield|pre-?paid legal|tax resolution)\b/i;

/** Practice areas a firm's name states outright, e.g. "Litster Frost Injury Lawyers". */
const NAME_RULES: [RegExp, string[]][] = [
  [/\b(personal injury|injury|accident)\b/i, ["personal-injury"]],
  [/\bcar accident/i, ["car-accidents"]],
  [/\b(family law|divorce)\b/i, ["family-law"]],
  [/\bdivorce\b/i, ["divorce"]],
  [/\bbankruptcy\b/i, ["bankruptcy"]],
  [/\bimmigration\b/i, ["immigration-law"]],
  [/\bpatents?\b/i, ["intellectual-property"]],
  [/\b(estate planning|estates?|wills|trusts|legacy)\b/i, ["estate-planning"]],
  [/\bprobate\b/i, ["probate"]],
  [/\belder\b|\bsenior\b/i, ["elder-law"]],
  [/\bdui\b/i, ["criminal-defense", "dui-defense"]],
  [/\bcriminal\b|\bpublic defenders?\b/i, ["criminal-defense"]],
  [/\bemployment\b/i, ["employment-law"]],
  [/\bdisability\b/i, ["social-security-disability"]],
  [/\bworkers'? ?comp/i, ["workers-compensation"]],
  [/\bwater (law|lawyer)/i, ["water-law"]],
  [/\bmediation\b/i, ["mediation-arbitration"]],
  [/\blegal aid\b/i, ["legal-aid"]],
  [/\bprosecuting attorney\b/i, ["government-municipal-law"]],
];

export function practiceAreasFromName(name: string): string[] {
  const out: string[] = [];
  for (const [re, slugs] of NAME_RULES) if (re.test(name)) for (const s of slugs) if (!out.includes(s)) out.push(s);
  return out;
}

export type HeldDecision = {
  id: string;
  name: string;
  city: string;
  action: "publish" | "skip";
  reason: string;
  categorySlugs: string[];
  categoriesFrom: "source" | "name" | "none";
  county?: string;
  newCity?: boolean;
  hasCategories?: boolean;
};

type Db = PrismaClient;

export async function planHeld(db: Db): Promise<HeldDecision[]> {
  const [held, published, pairs, cities] = await Promise.all([
    db.organization.findMany({
      where: { status: { in: ["UNPUBLISHED", "DRAFT"] }, statusReason: { not: null } },
      select: { id: true, name: true, city: true, phone: true, postalCode: true, website: true, statusReason: true, categories: { select: { categoryId: true } }, sourceRecords: { select: { payload: true }, orderBy: { retrievedAt: "asc" }, take: 1 } },
      orderBy: [{ city: "asc" }, { name: "asc" }],
    }),
    db.organization.findMany({ where: { status: "PUBLISHED" }, select: { id: true, name: true, city: true, phone: true, postalCode: true, website: true } }),
    db.duplicateCandidate.findMany({ where: { status: "PENDING" }, select: { aId: true, bId: true } }),
    db.region.findMany({ where: { type: "CITY" }, select: { name: true } }),
  ]);
  const publishedIds = new Set(published.map((p) => p.id));
  const knownCities = new Set(cities.map((c) => c.name));
  const taken: typeof published = [...published];
  const out: HeldDecision[] = [];

  for (const o of held.filter((h) => HELD_REASON.test(h.statusReason ?? ""))) {
    const base = { id: o.id, name: o.name, city: o.city, categorySlugs: [] as string[], categoriesFrom: "none" as const };
    if (NOT_A_LAW_PRACTICE.test(o.name) || NON_LEGAL_NAME.test(o.name)) {
      out.push({ ...base, action: "skip", reason: "Not a law practice" });
      continue;
    }
    const hit = lookupCity(o.city);
    if (!hit) {
      out.push({ ...base, action: "skip", reason: `Town "${o.city}" is not in the Idaho lookup` });
      continue;
    }
    // A pending pair with a published listing, or a close match to one now, is a possible duplicate.
    const pairedWith = pairs.find((p) => (p.aId === o.id && publishedIds.has(p.bId)) || (p.bId === o.id && publishedIds.has(p.aId)));
    const close = taken.find((p) => ((p.phone && p.phone === o.phone) || p.city === hit.city) && !namedBranches(o, p) && dedupeScore(o, p).score >= REVIEW);
    if (pairedWith || close) {
      const other = close ?? published.find((p) => p.id === (pairedWith!.aId === o.id ? pairedWith!.bId : pairedWith!.aId));
      out.push({ ...base, action: "skip", reason: `Possible duplicate of "${other?.name ?? "a published listing"}"` });
      continue;
    }
    const raw = (o.sourceRecords[0]?.payload ?? {}) as Record<string, unknown>;
    const fromSource = mapPracticeAreas(typeof raw.practice_areas === "string" ? raw.practice_areas : "").matched.map((m) => m.slug);
    const fromName = practiceAreasFromName(o.name);
    const categorySlugs = fromSource.length ? [...fromSource, ...fromName.filter((s) => !fromSource.includes(s))] : fromName;
    out.push({
      ...base,
      city: hit.city,
      county: hit.county.name,
      newCity: !knownCities.has(hit.city),
      hasCategories: o.categories.length > 0,
      action: "publish",
      reason: categorySlugs.length ? "" : "Practice areas not listed in the source",
      categorySlugs,
      categoriesFrom: fromSource.length ? "source" : fromName.length ? "name" : "none",
    });
    taken.push({ id: o.id, name: o.name, city: hit.city, phone: o.phone, postalCode: o.postalCode, website: o.website });
  }
  return out;
}

/** Make sure the new taxonomy entries and towns exist as rows (the seed does the same). */
async function ensureRows(db: Db, plan: HeldDecision[]) {
  for (const [i, t] of TAXONOMY.entries()) {
    if (await db.category.findUnique({ where: { slug: t.slug }, select: { id: true } })) continue;
    const parent = t.parent ? await db.category.findUnique({ where: { slug: t.parent }, select: { id: true } }) : null;
    await db.category.create({ data: { slug: t.slug, name: t.name, kind: t.kind, description: t.description, synonyms: t.synonyms, sortOrder: i, parentId: parent?.id ?? null } });
  }
  for (const city of new Set(plan.filter((d) => d.action === "publish" && d.newCity).map((d) => d.city))) {
    const c = COUNTIES.find((x) => x.cities.includes(city))!;
    const county = await db.region.findUnique({ where: { slug: `${slugify(c.name)}-county` } });
    const g = CENSUS_CITIES[city];
    await db.region.upsert({
      where: { slug: slugify(city) },
      create: { slug: slugify(city), name: city, type: "CITY", parentId: county?.id ?? null, judicialDistrict: c.district, ...(g ? { latitude: g.lat, longitude: g.lng, population: g.population } : {}) },
      update: {},
    });
  }
}

/** Publish up to `limit` of the planned listings. Returns how many were published and how many remain. */
export async function publishHeld(db: Db, actorId: string, limit = 150) {
  const plan = await planHeld(db);
  const todo = plan.filter((d) => d.action === "publish");
  await ensureRows(db, todo);
  const cats = new Map((await db.category.findMany({ select: { id: true, slug: true } })).map((c) => [c.slug, c.id]));
  const regions = new Map((await db.region.findMany({ where: { type: "CITY" }, select: { id: true, name: true } })).map((r) => [r.name, r.id]));
  const batch = todo.slice(0, limit);
  for (let i = 0; i < batch.length; i += 25) {
    await Promise.all(
      batch.slice(i, i + 25).map(async (d) => {
        const ids = d.categorySlugs.map((s) => cats.get(s)).filter((x): x is string => Boolean(x));
        await db.$transaction([
          db.organization.update({
            where: { id: d.id },
            data: { status: "PUBLISHED", statusReason: null, city: d.city, county: d.county, regionId: regions.get(d.city) ?? null },
          }),
          db.organizationCategory.createMany({ data: ids.map((categoryId, n) => ({ organizationId: d.id, categoryId, isPrimary: !d.hasCategories && n === 0 })), skipDuplicates: true }),
          db.attorney.updateMany({ where: { organizationId: d.id }, data: { status: "PUBLISHED" } }),
          db.auditLog.create({ data: { actorId, action: "listing.publish_held", entityType: "Organization", entityId: d.id, after: { categories: d.categorySlugs, from: d.categoriesFrom } } }),
        ]);
      }),
    );
  }
  return { published: batch.length, remaining: todo.length - batch.length };
}
