import type { PrismaClient } from "@prisma/client";
import { politeFetch, type Fetcher } from "@/lib/enrich/http";
import { WEBSITE_SOURCE, WEBSITE_TTL_DAYS, extractFromHtml } from "@/lib/enrich/firm-website";
import { inspectImage, logoProblem, MIME } from "./inspect";
import { contentHash, type putObject } from "./r2";
import { storeImage } from "./store";

/**
 * Automatic logo pass. For published listings that have a website and no logo, read the logo
 * the firm itself publishes on its own home page (schema.org logo, apple-touch-icon, icon, or
 * its social share image) and show it. Same checks as a hand-approved logo (lib/images/inspect).
 * Every logo added this way is listed in Admin → Imports → Logos, where an editor can remove it.
 * Each listing is looked at once (logoCheckedAt); a removed logo is never re-added automatically.
 */

/** Order of preference: the firm's declared logo first, the share image last. */
export const AUTO_PREFERENCE = ["schema.org logo", "apple-touch-icon", "icon", "og:image"];
/** Share images wider or taller than this are banners or photos, not logos. */
const MAX_ASPECT = 2.2;
const MAX_TRIES_PER_SITE = 6;
export const AUTO_LICENSE_PREFIX = "The firm's own image from its website";

// Directory, review and social sites: never a firm's own website or image host.
const NOT_FIRM_HOSTS = [
  "justia.com", "avvo.com", "google.com", "goo.gl", "bbb.org", "facebook.com", "fbcdn.net", "linkedin.com", "licdn.com",
  "yelp.com", "findlaw.com", "lawyers.com", "martindale.com", "superlawyers.com", "nolo.com", "lawinfo.com", "lawyer.com",
  "instagram.com", "twitter.com", "x.com", "youtube.com", "gravatar.com",
  // Employer sites of in-house lawyers: the company's logo isn't the lawyer's.
  "wabtec.com",
];

const hostOf = (u: string) => {
  try {
    return new URL(/^https?:\/\//i.test(u) ? u : `https://${u}`).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
};
const matches = (host: string, list: string[]) => list.some((d) => host === d || host.endsWith(`.${d}`));

/** Why a listing's website isn't used for an automatic logo, or null when it can be. */
export function websiteProblem(website: string | null): string | null {
  if (!website) return "no website";
  const host = hostOf(website);
  if (!host) return "website address unreadable";
  // Universities and government offices: their seal belongs to the institution, not the person listed.
  if (/\.(edu|gov|mil)$/.test(host) || /\.(gov|state)\.[a-z]{2}\.us$/.test(host)) return "institution website";
  if (matches(host, NOT_FIRM_HOSTS)) return "not the firm's own website";
  return null;
}

export type Candidate = { url: string; from: string };

// Website builders and CDNs that host a firm's own files on another domain.
const SITE_BUILDER_HOSTS = ["squarespace.com", "squarespace-cdn.com", "wixstatic.com", "cloudfront.net", "wp.com", "filesafe.space", "godaddysites.com", "img1.wsimg.com", "weebly.com", "editmysite.com"];
/** Last two labels of a host name, e.g. cdn.firm.com → firm.com. */
const siteOf = (host: string) => host.split(".").slice(-2).join(".");

/**
 * Candidates in preference order, one per URL. An image must be on the firm's own domain
 * (or a subdomain of it) or on a known website builder's file host: a hacked site can point
 * its share image at a spam domain, and that must never reach a listing.
 */
export function rankCandidates(cands: Candidate[], website?: string): Candidate[] {
  const seen = new Set<string>();
  const own = website ? hostOf(website) : null;
  return cands
    .filter((c) => {
      const h = hostOf(c.url);
      if (!h || matches(h, NOT_FIRM_HOSTS) || seen.has(c.url)) return false;
      if (own && siteOf(h) !== siteOf(own) && !matches(h, SITE_BUILDER_HOSTS)) return false;
      seen.add(c.url);
      return AUTO_PREFERENCE.includes(c.from);
    })
    .sort((a, b) => AUTO_PREFERENCE.indexOf(a.from) - AUTO_PREFERENCE.indexOf(b.from));
}

/** Why a downloaded file can't be an automatic logo, or null when it can. */
export function autoLogoProblem(bytes: Uint8Array, from: string): string | null {
  const p = logoProblem(bytes);
  if (p) return p;
  const info = inspectImage(bytes)!;
  const ratio = Math.max(info.width, info.height) / Math.min(info.width, info.height);
  if (from === "og:image" && ratio > MAX_ASPECT) return `Share image is a wide banner (${info.width}×${info.height}).`;
  return null;
}

const normalizeSite = (w: string) => (/^https?:\/\//i.test(w) ? w : `https://${w}`).replace(/#.*$/, "");

type Picked = { ok: true; bytes: Uint8Array; url: string; from: string } | { ok: false; note: string };

async function pickForSite(db: PrismaClient, website: string, orgIds: string[], opts: { fetcher?: Fetcher; minDelayMs?: number; now: Date }): Promise<Picked> {
  // Reuse logo candidates the website reader already stored (fresh within 90 days), else read the home page.
  const rec = await db.sourceRecord.findFirst({
    where: { organizationId: { in: orgIds }, sourceName: WEBSITE_SOURCE, retrievedAt: { gt: new Date(opts.now.getTime() - WEBSITE_TTL_DAYS * 864e5) } },
    orderBy: { retrievedAt: "desc" },
    select: { payload: true },
  });
  let cands = ((rec?.payload ?? {}) as { logoCandidates?: Candidate[] }).logoCandidates;
  if (!cands) {
    const page = await politeFetch(normalizeSite(website), { fetcher: opts.fetcher, minDelayMs: opts.minDelayMs });
    if (!page.ok) return { ok: false, note: `Website not read: ${page.reason}` };
    if (!/html/i.test(page.contentType || "text/html")) return { ok: false, note: "Website isn't an HTML page" };
    cands = extractFromHtml(page.text, page.finalUrl).logoCandidates;
  }
  const ranked = rankCandidates(cands, website).slice(0, MAX_TRIES_PER_SITE);
  if (!ranked.length) return { ok: false, note: "No logo found on the website" };
  const problems: string[] = [];
  for (const c of ranked) {
    const r = await politeFetch(c.url, { fetcher: opts.fetcher, minDelayMs: opts.minDelayMs, accept: "image/png,image/jpeg,image/webp,image/gif", binary: true });
    if (!r.ok || !r.bytes?.length) {
      problems.push(`${c.from}: couldn't download (${r.ok ? "empty file" : r.reason})`);
      continue;
    }
    const problem = autoLogoProblem(r.bytes, c.from);
    if (!problem) return { ok: true, bytes: r.bytes, url: c.url, from: c.from };
    problems.push(`${c.from}: ${problem}`);
  }
  return { ok: false, note: `No usable logo. ${problems.join("; ")}`.slice(0, 500) };
}

export type AutoLogoResult = { sites: number; listings: number; added: number; none: number; remaining: number };

/**
 * Look at the next `limit` websites (all listings that share a website are handled together).
 * Sites are read a few at a time; politeFetch keeps each site's own robots.txt and pacing.
 */
export async function autoLogoBatch(db: PrismaClient, opts: { limit?: number; concurrency?: number; fetcher?: Fetcher; minDelayMs?: number; upload?: typeof putObject; now?: Date; actorId?: string | null } = {}): Promise<AutoLogoResult> {
  const now = opts.now ?? new Date();
  const limit = opts.limit ?? 20;
  const pending = await db.organization.findMany({
    where: { status: "PUBLISHED", logoUrl: null, logoCheckedAt: null, website: { not: null } },
    select: { id: true, website: true },
    orderBy: { createdAt: "asc" },
  });
  // Listings whose website can't be used are marked once and skipped from then on.
  const skip = pending.filter((o) => websiteProblem(o.website));
  for (const o of skip) await db.organization.update({ where: { id: o.id }, data: { logoCheckedAt: now, logoCheckNote: `Skipped: ${websiteProblem(o.website)}` } });

  const groups = new Map<string, string[]>();
  for (const o of pending) {
    if (websiteProblem(o.website)) continue;
    const k = normalizeSite(o.website!).replace(/^https?:\/\/(www\.)?/i, "").replace(/\/+$/, "").toLowerCase();
    groups.set(k, [...(groups.get(k) ?? []), o.id]);
  }
  const batch = [...groups.entries()].slice(0, limit);
  const upload = opts.upload ?? storeImage;
  let added = 0;
  let none = 0;
  let listings = 0;

  const work = async ([site, ids]: [string, string[]]) => {
    const picked = await pickForSite(db, site, ids, { fetcher: opts.fetcher, minDelayMs: opts.minDelayMs, now });
    listings += ids.length;
    if (!picked.ok) {
      none += ids.length;
      await db.organization.updateMany({ where: { id: { in: ids } }, data: { logoCheckedAt: now, logoCheckNote: picked.note } });
      return;
    }
    const info = inspectImage(picked.bytes)!;
    const key = `logos/site/${contentHash(picked.bytes)}.${info.type === "jpeg" ? "jpg" : info.type}`;
    const url = await upload(key, picked.bytes, MIME[info.type]);
    const note = `${AUTO_LICENSE_PREFIX} (${picked.from}). Added automatically; editors review it in Admin → Imports → Logos.`;
    // Only listings still without a logo (an owner or editor may have added one meanwhile).
    const r = await db.organization.updateMany({ where: { id: { in: ids }, logoUrl: null }, data: { logoUrl: url, imageSourceUrl: picked.url, imageLicenseNote: note, logoCheckedAt: now, logoCheckNote: `Added from ${picked.from}` } });
    added += r.count;
    await db.auditLog.createMany({ data: ids.map((id) => ({ actorId: opts.actorId ?? null, action: "listing.logo.auto", entityType: "Organization", entityId: id, after: { logoUrl: url, sourceUrl: picked.url, from: picked.from, width: info.width, height: info.height } })) });
  };

  const queue = [...batch];
  const workers = Array.from({ length: Math.min(opts.concurrency ?? 5, queue.length) }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      try {
        await work(next);
      } catch (e) {
        none += next[1].length;
        await db.organization.updateMany({ where: { id: { in: next[1] } }, data: { logoCheckedAt: now, logoCheckNote: `Error: ${(e as Error).message}`.slice(0, 300) } });
      }
    }
  });
  await Promise.all(workers);
  return { sites: batch.length, listings, added, none, remaining: Math.max(0, groups.size - batch.length) };
}

/** Counts for the admin page. */
export async function autoLogoStats(db: PrismaClient) {
  const base = { status: "PUBLISHED" as const };
  const [published, withWebsite, withLogo, auto, owner, waiting] = await Promise.all([
    db.organization.count({ where: base }),
    db.organization.count({ where: { ...base, website: { not: null } } }),
    db.organization.count({ where: { ...base, logoUrl: { not: null } } }),
    db.organization.count({ where: { ...base, logoUrl: { not: null }, imageLicenseNote: { startsWith: AUTO_LICENSE_PREFIX } } }),
    db.organization.count({ where: { ...base, logoUrl: { not: null }, imageLicenseNote: { startsWith: OWNER_LICENSE_PREFIX } } }),
    db.organization.count({ where: { ...base, logoUrl: null, logoCheckedAt: null, website: { not: null } } }),
  ]);
  return { published, withWebsite, withLogo, auto, owner, waiting };
}

export const OWNER_LICENSE_PREFIX = "Uploaded by the listing's owner";
