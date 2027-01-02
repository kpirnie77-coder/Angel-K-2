import { prisma } from "@/lib/db";
import { TOOLS } from "@/data/tools";
import { INDEX_THRESHOLD } from "@/lib/flags";
import { slugify } from "@/lib/normalize";
import { siteUrl } from "@/lib/utils";
import { livePostWhere } from "@/lib/blog/live";
import { attorneyIndexableWhere, orgIndexableWhere } from "@/lib/listing-quality";

export type SitemapEntry = { loc: string; lastmod?: Date };
export const LISTINGS_PER_SITEMAP = 5000;
const STATIC_LASTMOD = new Date("2026-12-10");

export function urlset(entries: SitemapEntry[]) {
  const body = entries
    .map((e) => `<url><loc>${escapeXml(e.loc)}</loc>${e.lastmod ? `<lastmod>${e.lastmod.toISOString()}</lastmod>` : ""}</url>`)
    .join("");
  return xml(`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>`);
}

export function sitemapIndex(entries: SitemapEntry[]) {
  const body = entries.map((e) => `<sitemap><loc>${escapeXml(e.loc)}</loc>${e.lastmod ? `<lastmod>${e.lastmod.toISOString()}</lastmod>` : ""}</sitemap>`).join("");
  return xml(`<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</sitemapindex>`);
}

function xml(s: string) {
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>${s}`, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}

function escapeXml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const max = (a?: Date, b?: Date) => (!a ? b : !b ? a : a > b ? a : b);

type Bucket = { count: number; lastmod?: Date };
function bump(map: Map<string, Bucket>, key: string, d: Date) {
  const b = map.get(key) ?? { count: 0 };
  b.count++;
  b.lastmod = max(b.lastmod, d);
  map.set(key, b);
}

/**
 * When each hand-written page's text last changed (from its git history). Update the date when
 * you change what a page says, so crawlers get an honest <lastmod>.
 */
const STATIC_PAGE_DATES: Record<string, string> = {
  "/advertise": "2027-01-01",
  "/about": "2026-12-10",
  "/contact": "2026-12-10",
  "/privacy": "2026-12-18",
  "/terms": "2026-12-18",
  "/accessibility": "2026-12-10",
  "/disclaimer": "2026-12-10",
  "/editorial-policy": "2026-12-19",
  "/advertising-disclosure": "2026-12-10",
  "/dmca": "2026-12-18",
  "/affiliate-disclaimer": "2026-12-18",
  "/tools": "2027-01-02",
  ...Object.fromEntries(TOOLS.map((t) => [t.path, t.updated])),
};

/** Newest change to published listings of the given types (all when omitted). */
async function listingsChangedAt(entityType?: ("FIRM" | "SOLO" | "SERVICE" | "COURT" | "GOV" | "NONPROFIT")[]) {
  const r = await prisma.organization.aggregate({ where: { status: "PUBLISHED", ...(entityType ? { entityType: { in: entityType } } : {}) }, _max: { updatedAt: true } });
  return r._max.updatedAt ?? undefined;
}

async function postsChangedAt() {
  const r = await prisma.blogPost.aggregate({ where: livePostWhere(), _max: { updatedAt: true, publishedAt: true } });
  return max(r._max.updatedAt ?? undefined, r._max.publishedAt ?? undefined);
}

/** Lastmod for each child sitemap in the index: the newest change among the pages it lists. */
export async function sitemapLastmods() {
  const [orgs, attorneys, posts] = await Promise.all([
    listingsChangedAt(),
    prisma.attorney.aggregate({ where: attorneyIndexableWhere, _max: { updatedAt: true } }).then((r) => r._max.updatedAt ?? undefined),
    postsChangedAt(),
  ]);
  const pages = (await staticPages()).reduce<Date | undefined>((m, e) => max(m, e.lastmod), undefined);
  return { pages, hubs: orgs, listings: max(orgs, attorneys), blog: posts };
}

export async function staticPages(): Promise<SitemapEntry[]> {
  const [all, lawyers, firms, services, posts] = await Promise.all([
    listingsChangedAt(),
    listingsChangedAt(["SOLO", "FIRM"]),
    listingsChangedAt(["FIRM"]),
    listingsChangedAt(["SERVICE", "COURT", "GOV", "NONPROFIT"]),
    postsChangedAt(),
  ]);
  const dynamic: Record<string, Date | undefined> = {
    // The home page shows the newest articles and listing counts.
    "/": max(all, posts),
    "/lawyers": lawyers,
    "/law-firms": firms,
    "/legal-services": services,
    "/sitemap": max(all, posts),
  };
  return [
    ...Object.entries(dynamic).map(([p, d]) => ({ loc: siteUrl(p), lastmod: d ?? STATIC_LASTMOD })),
    ...Object.entries(STATIC_PAGE_DATES).map(([p, d]) => ({ loc: siteUrl(p), lastmod: new Date(`${d}T00:00:00Z`) })),
  ];
}

/** Region / county / city hubs under /lawyers that meet the index threshold. */
export async function locationHubs(): Promise<SitemapEntry[]> {
  const orgs = await prisma.organization.findMany({ where: { status: "PUBLISHED", entityType: { in: ["FIRM", "SOLO"] } }, select: { city: true, county: true, updatedAt: true } });
  const regions = await prisma.region.findMany({ where: { type: { in: ["REGION", "COUNTY", "CITY"] } }, select: { slug: true, name: true, type: true, parent: { select: { slug: true } } } });
  const buckets = new Map<string, Bucket>();
  const countyRegion = new Map(regions.filter((r) => r.type === "COUNTY").map((r) => [r.name.replace(/ County$/, ""), r]));
  const cityRegion = new Map(regions.filter((r) => r.type === "CITY").map((r) => [r.name, r]));
  for (const o of orgs) {
    const county = countyRegion.get(o.county);
    if (county) {
      bump(buckets, county.slug, o.updatedAt);
      if (county.parent) bump(buckets, county.parent.slug, o.updatedAt);
    }
    const city = cityRegion.get(o.city);
    if (city) bump(buckets, city.slug, o.updatedAt);
  }
  return [...buckets].filter(([, b]) => b.count >= INDEX_THRESHOLD).map(([slug, b]) => ({ loc: siteUrl(`/lawyers/${slug}`), lastmod: b.lastmod }));
}

/** Practice-area hubs: statewide, × city and × county, each only when ≥ threshold. */
export async function practiceAreaHubs(): Promise<SitemapEntry[]> {
  const [links, cats] = await Promise.all([
    prisma.organizationCategory.findMany({ where: { organization: { status: "PUBLISHED" } }, select: { categoryId: true, organizationId: true, organization: { select: { city: true, county: true, updatedAt: true } } } }),
    prisma.category.findMany({ where: { kind: { in: ["PRACTICE_AREA", "SERVICE_TYPE"] } }, select: { id: true, slug: true, parentId: true } }),
  ]);
  const cityRegions = new Set((await prisma.region.findMany({ where: { type: "CITY" }, select: { name: true } })).map((r) => r.name));
  const byId = new Map(cats.map((c) => [c.id, c]));
  const buckets = new Map<string, Bucket>();
  const seen = new Set<string>();
  for (const l of links) {
    const cat = byId.get(l.categoryId);
    if (!cat) continue;
    const slugs = [cat.slug, ...(cat.parentId && byId.get(cat.parentId) ? [byId.get(cat.parentId)!.slug] : [])];
    for (const s of slugs) {
      const keys = [`/${s}`, `/${s}/${slugify(l.organization.county)}-county`, ...(cityRegions.has(l.organization.city) ? [`/${s}/${slugify(l.organization.city)}`] : [])];
      for (const k of keys) {
        const dedupe = `${k}|${l.organizationId}`;
        if (seen.has(dedupe)) continue;
        seen.add(dedupe);
        bump(buckets, k, l.organization.updatedAt);
      }
    }
  }
  return [...buckets].filter(([, b]) => b.count >= INDEX_THRESHOLD).map(([path, b]) => ({ loc: siteUrl(path), lastmod: b.lastmod }));
}

/** Listings that belong in sitemaps and IndexNow: published and not thin (lib/listing-quality.ts). */
export async function listingCount() {
  const [orgs, attorneys] = await Promise.all([prisma.organization.count({ where: orgIndexableWhere }), prisma.attorney.count({ where: attorneyIndexableWhere })]);
  return orgs + attorneys;
}

/** Paths of every live listing page (/listing/<slug>), the same set the listing sitemaps cover. */
export async function publishedListingPaths(): Promise<string[]> {
  const [orgs, attorneys] = await Promise.all([
    prisma.organization.findMany({ where: { status: "PUBLISHED" }, select: { slug: true } }),
    prisma.attorney.findMany({ where: { status: "PUBLISHED", OR: [{ organizationId: null }, { organization: { status: "PUBLISHED" } }] }, select: { slug: true } }),
  ]);
  return [...orgs, ...attorneys].map((l) => `/listing/${l.slug}`);
}

/** Listings chunk n (1-based): organizations first, then attorneys. Thin listings are left out (lib/listing-quality.ts). */
export async function listingChunk(n: number): Promise<SitemapEntry[]> {
  const orgTotal = await prisma.organization.count({ where: orgIndexableWhere });
  const start = (n - 1) * LISTINGS_PER_SITEMAP;
  const out: SitemapEntry[] = [];
  if (start < orgTotal) {
    const orgs = await prisma.organization.findMany({ where: orgIndexableWhere, select: { slug: true, updatedAt: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], skip: start, take: LISTINGS_PER_SITEMAP });
    out.push(...orgs.map((o) => ({ loc: siteUrl(`/listing/${o.slug}`), lastmod: o.updatedAt })));
  }
  const remaining = LISTINGS_PER_SITEMAP - out.length;
  if (remaining > 0) {
    const attorneys = await prisma.attorney.findMany({
      where: attorneyIndexableWhere,
      select: { slug: true, updatedAt: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      skip: Math.max(0, start - orgTotal),
      take: remaining,
    });
    out.push(...attorneys.map((a) => ({ loc: siteUrl(`/listing/${a.slug}`), lastmod: a.updatedAt })));
  }
  return out;
}

export async function blogEntries(): Promise<SitemapEntry[]> {
  const posts = await prisma.blogPost.findMany({ where: livePostWhere(), select: { slug: true, updatedAt: true, publishedAt: true, category: { select: { slug: true } } }, orderBy: { publishedAt: "desc" } });
  const latest = (d: { updatedAt: Date; publishedAt: Date | null }) => max(d.updatedAt, d.publishedAt ?? undefined);
  const cats = new Map<string, Bucket>();
  for (const p of posts) if (p.category) bump(cats, p.category.slug.replace(/^blog-/, ""), latest(p)!);
  return [
    ...(posts.length ? [{ loc: siteUrl("/blog"), lastmod: latest(posts[0]) }] : []),
    ...[...cats].filter(([, b]) => b.count >= INDEX_THRESHOLD).map(([slug, b]) => ({ loc: siteUrl(`/blog/${slug}`), lastmod: b.lastmod })),
    ...posts.map((p) => ({ loc: siteUrl(`/blog/${p.slug}`), lastmod: latest(p) })),
  ];
}
