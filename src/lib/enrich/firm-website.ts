import type { Prisma, PrismaClient } from "@prisma/client";
import { mapPracticeAreas } from "@/lib/normalize";
import { politeFetch, type Fetcher } from "./http";

/**
 * Firm-website enrichment (adapter priority #3). Reads only the firm's own home page, only
 * where robots.txt allows, at most once per 90 days. It takes facts, not prose:
 * practice areas named in the site's headings and navigation, hours and phone from the
 * site's own schema.org markup, and logo candidates. The exact URL read is stored.
 */
export const WEBSITE_TTL_DAYS = 90;
export const WEBSITE_SOURCE = "Firm website";

const decode = (s: string) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&apos;|&rsquo;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/&[a-z]+;|&#\d+;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function attr(tag: string, name: string) {
  return tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"))?.slice(2).find((x) => x !== undefined) ?? null;
}

function absolute(href: string | null, base: string) {
  if (!href) return null;
  try {
    const u = new URL(href, base);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

type LdNode = Record<string, unknown>;
const LD_TYPES = /LegalService|Attorney|LocalBusiness|ProfessionalService|Organization|Lawyer/;

function flattenLd(v: unknown, out: LdNode[] = []): LdNode[] {
  if (Array.isArray(v)) v.forEach((x) => flattenLd(x, out));
  else if (v && typeof v === "object") {
    const o = v as LdNode;
    if (o["@graph"]) flattenLd(o["@graph"], out);
    out.push(o);
  }
  return out;
}

export type WebsiteFacts = {
  title: string | null;
  practiceAreaSlugs: string[];
  telephone: string | null;
  openingHours: string[];
  logoCandidates: { url: string; from: string }[];
};

export function extractFromHtml(html: string, baseUrl: string): WebsiteFacts {
  const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "") || null;

  // Practice areas: whole heading / link / menu-item texts only, matched against Appendix B synonyms.
  const texts = [...html.matchAll(/<(h[1-3]|a|li)\b[^>]*>([\s\S]{1,200}?)<\/\1>/gi)].map((m) => decode(m[2])).filter((t) => t.length > 2 && t.length < 60);
  const practiceAreaSlugs = [...new Set(mapPracticeAreas(texts).matched.filter((t) => t.kind === "PRACTICE_AREA").map((t) => t.slug))];

  let telephone: string | null = null;
  const openingHours: string[] = [];
  const logoCandidates: WebsiteFacts["logoCandidates"] = [];
  for (const m of html.matchAll(/<script[^>]+type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: unknown;
    try {
      data = JSON.parse(m[1]);
    } catch {
      continue;
    }
    for (const node of flattenLd(data)) {
      if (!LD_TYPES.test(String(node["@type"] ?? ""))) continue;
      if (!telephone && typeof node.telephone === "string") telephone = node.telephone;
      const oh = node.openingHours;
      if (typeof oh === "string") openingHours.push(oh);
      else if (Array.isArray(oh)) openingHours.push(...oh.filter((x): x is string => typeof x === "string"));
      const logo = typeof node.logo === "string" ? node.logo : (node.logo as LdNode | undefined)?.url;
      const u = absolute(typeof logo === "string" ? logo : null, baseUrl);
      if (u) logoCandidates.push({ url: u, from: "schema.org logo" });
    }
  }
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if (/property\s*=\s*["']og:image["']/i.test(tag)) {
      const u = absolute(attr(tag, "content"), baseUrl);
      if (u) logoCandidates.push({ url: u, from: "og:image" });
    }
  }
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    const rel = attr(tag, "rel")?.toLowerCase() ?? "";
    if (rel.includes("apple-touch-icon") || rel === "icon") {
      const u = absolute(attr(tag, "href"), baseUrl);
      if (u) logoCandidates.push({ url: u, from: rel });
    }
  }
  return { title, practiceAreaSlugs, telephone, openingHours: [...new Set(openingHours)], logoCandidates };
}

export type EnrichResult = { status: "updated" | "fresh" | "skipped"; reason?: string; addedCategories?: string[] };

export async function enrichFromWebsite(db: PrismaClient, organizationId: string, opts: { fetcher?: Fetcher; force?: boolean; now?: Date; minDelayMs?: number } = {}): Promise<EnrichResult> {
  const now = opts.now ?? new Date();
  const org = await db.organization.findUnique({ where: { id: organizationId }, include: { categories: { include: { category: true } } } });
  if (!org?.website) return { status: "skipped", reason: "no website on file" };
  if (!opts.force) {
    const recent = await db.sourceRecord.findFirst({
      where: { organizationId, sourceName: WEBSITE_SOURCE, retrievedAt: { gt: new Date(now.getTime() - WEBSITE_TTL_DAYS * 864e5) } },
      select: { id: true },
    });
    if (recent) return { status: "fresh" };
  }

  const page = await politeFetch(org.website, { fetcher: opts.fetcher, minDelayMs: opts.minDelayMs });
  if (!page.ok) return { status: "skipped", reason: page.reason };
  if (!/html/i.test(page.contentType || "text/html")) return { status: "skipped", reason: "not an HTML page" };
  const facts = extractFromHtml(page.text, page.finalUrl);

  const have = new Set(org.categories.map((c) => c.category.slug));
  const add = facts.practiceAreaSlugs.filter((s) => !have.has(s));
  const cats = add.length ? await db.category.findMany({ where: { slug: { in: add } }, select: { id: true, slug: true } }) : [];
  const data: Prisma.OrganizationUpdateInput = {};
  if (!org.hours && facts.openingHours.length) data.hours = { text: facts.openingHours.join("; ") };
  // Redirect resolution (spec §6): keep the final URL when it stays on the same site.
  if (page.finalUrl !== org.website && new URL(page.finalUrl).host.replace(/^www\./, "") === new URL(org.website).host.replace(/^www\./, "")) data.website = page.finalUrl.replace(/\/$/, "");

  await db.$transaction([
    ...(Object.keys(data).length ? [db.organization.update({ where: { id: organizationId }, data })] : []),
    ...(cats.length ? [db.organizationCategory.createMany({ data: cats.map((c) => ({ organizationId, categoryId: c.id, isPrimary: false })), skipDuplicates: true })] : []),
    db.sourceRecord.deleteMany({ where: { organizationId, sourceName: WEBSITE_SOURCE } }),
    db.sourceRecord.create({
      data: {
        organizationId,
        sourceName: WEBSITE_SOURCE,
        sourceType: "FIRM_WEBSITE",
        sourceUrl: page.finalUrl,
        retrievedAt: now,
        ttlDays: WEBSITE_TTL_DAYS,
        // TODO(POST-LAUNCH): copy an approved logo candidate (≥ 200×200, not animated) to R2 and set logoUrl.
        payload: facts as unknown as Prisma.InputJsonValue,
        licenseNotes: "Facts read from the provider's own website; robots.txt allowed it.",
      },
    }),
    db.auditLog.create({ data: { action: "enrich.website", entityType: "Organization", entityId: organizationId, after: { url: page.finalUrl, addedCategories: cats.map((c) => c.slug), filled: Object.keys(data) } } }),
  ]);
  return { status: "updated", addedCategories: cats.map((c) => c.slug) };
}

/** Cron batch: listings with a website and no website read in the last 90 days. */
export async function enrichStaleWebsites(db: PrismaClient, opts: { limit?: number; fetcher?: Fetcher; now?: Date } = {}) {
  const now = opts.now ?? new Date();
  const cutoff = new Date(now.getTime() - WEBSITE_TTL_DAYS * 864e5);
  const orgs = await db.organization.findMany({
    where: { status: "PUBLISHED", website: { not: null }, NOT: { sourceRecords: { some: { sourceName: WEBSITE_SOURCE, retrievedAt: { gt: cutoff } } } } },
    select: { id: true },
    orderBy: { updatedAt: "asc" },
    take: opts.limit ?? 25,
  });
  const results: Record<string, number> = {};
  for (const o of orgs) {
    const r = await enrichFromWebsite(db, o.id, { fetcher: opts.fetcher, now });
    const k = r.status === "skipped" ? `skipped: ${r.reason}` : r.status;
    results[k] = (results[k] ?? 0) + 1;
    if (r.status === "skipped") {
      // Record the attempt so a blocked or broken site isn't retried every day.
      await db.sourceRecord.deleteMany({ where: { organizationId: o.id, sourceName: WEBSITE_SOURCE } });
      const org = await db.organization.findUnique({ where: { id: o.id }, select: { website: true } });
      await db.sourceRecord.create({
        data: { organizationId: o.id, sourceName: WEBSITE_SOURCE, sourceType: "FIRM_WEBSITE", sourceUrl: org?.website ?? "", retrievedAt: now, ttlDays: WEBSITE_TTL_DAYS, payload: { skipped: r.reason ?? "" }, licenseNotes: `Not read: ${r.reason}` },
      });
    }
  }
  return { checked: orgs.length, results };
}
