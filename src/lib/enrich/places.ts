import type { PrismaClient } from "@prisma/client";
import { dedupeScore } from "@/lib/dedupe";
import type { Fetcher } from "./http";

/**
 * Google Places API (New), adapter priority #4, behind GOOGLE_PLACES_API_KEY.
 * Google's terms let us keep the Place ID indefinitely but not cache other Places content,
 * so matching stores only the Place ID and a Maps link. Ratings are fetched live
 * (lib/ratings.ts) and shown only when SHOW_THIRD_PARTY_RATINGS=true, with Google attribution.
 * Google reviews are never stored.
 */
export const GOOGLE = "Google";
export const placesConfigured = () => Boolean(process.env.GOOGLE_PLACES_API_KEY);

type PlaceHit = { id: string; displayName?: { text: string }; formattedAddress?: string; nationalPhoneNumber?: string; internationalPhoneNumber?: string; websiteUri?: string; postalCode?: string };

export async function matchPlace(db: PrismaClient, organizationId: string, opts: { fetcher?: Fetcher; apiKey?: string } = {}) {
  const key = opts.apiKey ?? process.env.GOOGLE_PLACES_API_KEY;
  if (!key) return { status: "skipped" as const, reason: "GOOGLE_PLACES_API_KEY is not set" };
  const org = await db.organization.findUnique({ where: { id: organizationId } });
  if (!org) return { status: "skipped" as const, reason: "listing not found" };
  const f = opts.fetcher ?? fetch;
  const res = await f("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "X-Goog-Api-Key": key,
      // Field mask: only what matching needs (Essentials/Pro SKUs, no reviews).
      "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.internationalPhoneNumber,places.websiteUri",
    },
    body: JSON.stringify({ textQuery: [org.name, org.addressLine1, org.city, "Idaho", org.postalCode].filter(Boolean).join(", "), regionCode: "US", maxResultCount: 3 }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) return { status: "skipped" as const, reason: `Places API HTTP ${res.status}` };
  const hits = ((await res.json()) as { places?: PlaceHit[] }).places ?? [];
  const scored = hits
    .map((p) => ({
      p,
      s: dedupeScore(
        { name: org.name, phone: org.phone, postalCode: org.postalCode, website: org.website },
        { name: p.displayName?.text ?? "", phone: p.internationalPhoneNumber?.replace(/[^\d+]/g, "") ?? null, postalCode: p.formattedAddress?.match(/\b\d{5}\b/)?.[0] ?? null, website: p.websiteUri ?? null },
      ),
    }))
    .sort((a, b) => b.s.score - a.s.score);
  const best = scored[0];
  // A Places match must agree on the phone or the website, plus a similar name.
  if (!best || best.s.score < 0.65) return { status: "no-match" as const, candidates: scored.length };
  await db.externalProfile.upsert({
    where: { organizationId_sourceName: { organizationId, sourceName: GOOGLE } },
    create: { organizationId, sourceName: GOOGLE, kind: "official-api", sourceId: best.p.id, url: `https://www.google.com/maps/place/?q=place_id:${best.p.id}`, matchedAt: new Date() },
    update: { sourceId: best.p.id, url: `https://www.google.com/maps/place/?q=place_id:${best.p.id}`, matchedAt: new Date(), kind: "official-api" },
  });
  await db.auditLog.create({ data: { action: "enrich.google-match", entityType: "Organization", entityId: organizationId, after: { placeId: best.p.id, score: best.s.score } } });
  return { status: "matched" as const, placeId: best.p.id, score: best.s.score };
}
