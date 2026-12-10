import type { PrismaClient } from "@prisma/client";
import type { Fetcher } from "./http";

/**
 * Yelp Fusion, adapter priority #5, behind YELP_API_KEY. Matching stores the Yelp business
 * id and link. Rating and count are fetched live and cached for at most 24 hours, as Yelp's
 * terms allow (lib/ratings.ts), and shown only with Yelp branding and a link back.
 */
export const YELP = "Yelp";
export const yelpConfigured = () => Boolean(process.env.YELP_API_KEY);

export async function matchYelp(db: PrismaClient, organizationId: string, opts: { fetcher?: Fetcher; apiKey?: string } = {}) {
  const key = opts.apiKey ?? process.env.YELP_API_KEY;
  if (!key) return { status: "skipped" as const, reason: "YELP_API_KEY is not set" };
  const org = await db.organization.findUnique({ where: { id: organizationId } });
  if (!org) return { status: "skipped" as const, reason: "listing not found" };
  if (!org.addressLine1) return { status: "skipped" as const, reason: "Yelp matching needs a street address" };
  const q = new URLSearchParams({ name: org.name.slice(0, 64), address1: org.addressLine1.slice(0, 64), city: org.city, state: "ID", country: "US", limit: "1", match_threshold: "default" });
  if (org.postalCode) q.set("zip_code", org.postalCode.slice(0, 5));
  if (org.phone) q.set("phone", org.phone);
  const f = opts.fetcher ?? fetch;
  const res = await f(`https://api.yelp.com/v3/businesses/matches?${q}`, { headers: { authorization: `Bearer ${key}`, accept: "application/json" }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) return { status: "skipped" as const, reason: `Yelp API HTTP ${res.status}` };
  const biz = ((await res.json()) as { businesses?: { id: string; alias?: string }[] }).businesses?.[0];
  if (!biz) return { status: "no-match" as const };
  const url = `https://www.yelp.com/biz/${encodeURIComponent(biz.alias ?? biz.id)}`;
  await db.externalProfile.upsert({
    where: { organizationId_sourceName: { organizationId, sourceName: YELP } },
    create: { organizationId, sourceName: YELP, kind: "official-api", sourceId: biz.id, url, matchedAt: new Date() },
    update: { sourceId: biz.id, url, matchedAt: new Date(), kind: "official-api" },
  });
  await db.auditLog.create({ data: { action: "enrich.yelp-match", entityType: "Organization", entityId: organizationId, after: { yelpId: biz.id } } });
  return { status: "matched" as const, yelpId: biz.id };
}
