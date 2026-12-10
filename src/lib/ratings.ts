import { flags } from "@/lib/flags";

/**
 * Live third-party ratings. Nothing here is written to the database.
 * Google: fetched per request (Places content may not be cached).
 * Yelp: cached up to 24 hours, the most Yelp's API terms allow.
 * Shown only when SHOW_THIRD_PARTY_RATINGS=true, each with its source's attribution and link,
 * and never emitted as AggregateRating structured data.
 */
/**
 * Yelp's official star image for a rating (Yelp requires its branded stars; generic stars are
 * not allowed). Files are Yelp's "Review Ribbon" desktop 20 px set, unmodified, renamed by value.
 */
export function yelpStars(rating: number) {
  const r = Math.min(5, Math.max(0, Math.round(rating * 2) / 2));
  const name = String(r).replace(".", "_");
  return { value: r, src: `/brand/yelp/stars_${name}@1x.png`, src2x: `/brand/yelp/stars_${name}@2x.png` };
}

export type LiveRating = { source: "Google" | "Yelp"; rating: number; count: number; url: string };

export async function liveRatings(profiles: { sourceName: string; sourceId: string | null; url: string }[]): Promise<LiveRating[]> {
  if (!flags.showThirdPartyRatings()) return [];
  const out: LiveRating[] = [];
  await Promise.all(
    profiles.map(async (p) => {
      if (!p.sourceId) return;
      try {
        if (p.sourceName === "Google" && process.env.GOOGLE_PLACES_API_KEY) {
          const r = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(p.sourceId)}`, {
            headers: { "X-Goog-Api-Key": process.env.GOOGLE_PLACES_API_KEY, "X-Goog-FieldMask": "rating,userRatingCount,googleMapsUri" },
            cache: "no-store",
            signal: AbortSignal.timeout(3000),
          });
          const j = (await r.json()) as { rating?: number; userRatingCount?: number; googleMapsUri?: string };
          if (r.ok && j.rating && j.userRatingCount) out.push({ source: "Google", rating: j.rating, count: j.userRatingCount, url: j.googleMapsUri ?? p.url });
        }
        if (p.sourceName === "Yelp" && process.env.YELP_API_KEY) {
          const r = await fetch(`https://api.yelp.com/v3/businesses/${encodeURIComponent(p.sourceId)}`, {
            headers: { authorization: `Bearer ${process.env.YELP_API_KEY}` },
            next: { revalidate: 86_400 },
            signal: AbortSignal.timeout(3000),
          });
          const j = (await r.json()) as { rating?: number; review_count?: number; url?: string };
          if (r.ok && j.rating && j.review_count) out.push({ source: "Yelp", rating: j.rating, count: j.review_count, url: j.url ?? p.url });
        }
      } catch {
        // A slow or failed provider just means no rating is shown.
      }
    }),
  );
  return out.sort((a, b) => a.source.localeCompare(b.source));
}
