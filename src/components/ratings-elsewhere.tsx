import { liveRatings } from "@/lib/ratings";

/**
 * Yelp's API display rules require its official logo and star images. They live on
 * terms.yelp.com and s3-media0.fl.yelpcdn.com, which the build sandbox can't reach, so
 * Yelp ratings stay off until those files are added under public/brand/yelp/.
 * TODO(POST-LAUNCH): add Yelp's assets per its display requirements, then set this to true.
 */
const YELP_ASSETS_READY = false;

/**
 * Third-party ratings, fetched live and shown only when SHOW_THIRD_PARTY_RATINGS=true.
 * Each carries its source's attribution and a link back, as Google's and Yelp's terms require.
 *
 * Google: the official Google Maps logo, unmodified (public/brand/google-maps/, from Google's
 * "Google_Maps_Attribution_Assets.zip"), 18 px high (allowed 16–19), the non-outlined version on
 * a plain background (dark gray in light theme, white in dark), at least 10 px clear space on
 * the left, right and top and 5 px below, labelled "Google Maps", and set apart with a border.
 */
export async function RatingsElsewhere({ profiles }: { profiles: { sourceName: string; sourceId: string | null; url: string }[] }) {
  const ratings = (await liveRatings(profiles)).filter((r) => r.source === "Google" || YELP_ASSETS_READY);
  if (!ratings.length) return null;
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
              {/* eslint-disable-next-line @next/next/no-img-element -- Google's logo must be served unmodified */}
              <img src="/brand/google-maps/GoogleMaps_Logo_DarkGray.svg" alt="Google Maps" translate="no" width={98} height={18} className="mt-[10px] mb-[5px] block dark:hidden" />
              {/* eslint-disable-next-line @next/next/no-img-element -- Google's logo must be served unmodified */}
              <img src="/brand/google-maps/GoogleMaps_Logo_White.svg" alt="Google Maps" translate="no" width={98} height={18} className="mt-[10px] mb-[5px] hidden dark:block" />
            </li>
          ) : (
            <li key={r.source}>
              <span className="font-semibold">Yelp</span>: {r.rating.toFixed(1)} out of 5 from {r.count.toLocaleString("en-US")} reviews.{" "}
              <a href={r.url} className="link" rel="nofollow noopener">
                Read reviews on Yelp
                <span className="sr-only"> (external site)</span>
              </a>
            </li>
          ),
        )}
      </ul>
    </section>
  );
}
