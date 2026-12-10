/* eslint-disable @next/next/no-img-element -- Google's and Yelp's brand files must be served unmodified */
import { liveRatings, yelpStars, type LiveRating } from "@/lib/ratings";

/**
 * Third-party ratings, fetched live and shown only when SHOW_THIRD_PARTY_RATINGS=true.
 * Each source stands alone (never blended into an overall score) with its own attribution and link.
 *
 * Google (Places policies): the official Google Maps logo, unmodified (public/brand/google-maps/, from
 * Google's "Google_Maps_Attribution_Assets.zip"), 18 px high (allowed 16–19), the non-outlined version on
 * a plain background (dark gray in light theme, white in dark), at least 10 px clear space on the left,
 * right and top and 5 px below, labelled "Google Maps", and set apart with a border.
 *
 * Yelp (terms.yelp.com/developers/display_requirements): Yelp's branded stars (ReviewRibbon_v2.zip,
 * never generic stars) beside the review count, the Yelp logo (yelp_logos.zip from yelp.com/brand)
 * visible and linking to the business's Yelp page, and a "Read reviews" link straight to that page.
 */
export async function RatingsElsewhere({ profiles }: { profiles: { sourceName: string; sourceId: string | null; url: string }[] }) {
  const ratings = await liveRatings(profiles);
  if (!ratings.length) return null;
  return <RatingsList ratings={ratings} />;
}

export function RatingsList({ ratings }: { ratings: LiveRating[] }) {
  return (
    <section aria-labelledby="rating-heading">
      <h2 id="rating-heading" className="text-xl font-bold">
        Ratings on other sites
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">Ratings belong to the sites shown. IdahoLegal.org does not rate or endorse providers.</p>
      <ul className="mt-2 space-y-2">
        {ratings.map((r) =>
          r.source === "Google" ? (
            <li key={r.source} className="rounded-md border border-border p-3">
              <p>
                {r.rating.toFixed(1)} out of 5 from {r.count.toLocaleString("en-US")} reviews.{" "}
                <a href={r.url} className="link" rel="nofollow noopener">
                  Read reviews on <span translate="no">Google Maps</span>
                  <span className="sr-only"> (external site)</span>
                </a>
              </p>
              <img src="/brand/google-maps/GoogleMaps_Logo_DarkGray.svg" alt="Google Maps" translate="no" width={98} height={18} className="mt-[10px] mb-[5px] block dark:hidden" />
              <img src="/brand/google-maps/GoogleMaps_Logo_White.svg" alt="Google Maps" translate="no" width={98} height={18} className="mt-[10px] mb-[5px] hidden dark:block" />
            </li>
          ) : (
            <YelpRating key={r.source} rating={r.rating} count={r.count} url={r.url} />
          ),
        )}
      </ul>
    </section>
  );
}

function YelpRating({ rating, count, url }: { rating: number; count: number; url: string }) {
  const stars = yelpStars(rating);
  return (
    <li className="rounded-md border border-border p-3">
      <a href={url} rel="nofollow noopener" className="inline-block rounded-sm">
        <img src="/brand/yelp/yelp_logo.svg" alt="Yelp" width={62} height={24} className="block dark:hidden" />
        <img src="/brand/yelp/yelp_logo_dark_bg.svg" alt="Yelp" width={62} height={24} className="hidden dark:block" />
        <span className="sr-only"> (external site)</span>
      </a>
      <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
        <img src={stars.src} srcSet={`${stars.src2x} 2x`} alt={`${stars.value} out of 5 stars on Yelp`} width={108} height={20} />
        <span>
          {count.toLocaleString("en-US")} {count === 1 ? "review" : "reviews"}
        </span>
      </p>
      <a href={url} className="link mt-1 inline-block" rel="nofollow noopener">
        Read reviews on Yelp
        <span className="sr-only"> (external site)</span>
      </a>
    </li>
  );
}
