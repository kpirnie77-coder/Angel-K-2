import { liveRatings } from "@/lib/ratings";

/**
 * Third-party ratings, fetched live and shown only when SHOW_THIRD_PARTY_RATINGS=true.
 * Each carries its source's name and a link back, as Google's and Yelp's terms require.
 */
export async function RatingsElsewhere({ profiles }: { profiles: { sourceName: string; sourceId: string | null; url: string }[] }) {
  const ratings = await liveRatings(profiles);
  if (!ratings.length) return null;
  return (
    <section aria-labelledby="rating-heading">
      <h2 id="rating-heading" className="text-xl font-bold">
        Ratings on other sites
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">Ratings belong to the sites shown. IdahoLegal.org does not rate or endorse providers.</p>
      <ul className="mt-2 space-y-2">
        {ratings.map((r) => (
          <li key={r.source}>
            {/* TODO(POST-LAUNCH): swap the text attributions for Google's and Yelp's official brand assets. */}
            <span className="font-semibold">{r.source === "Google" ? "Google" : "Yelp"}</span>: {r.rating.toFixed(1)} out of 5 from {r.count.toLocaleString("en-US")} reviews.{" "}
            <a href={r.url} className="link" rel="nofollow noopener">
              Read reviews on {r.source}
              <span className="sr-only"> (external site)</span>
            </a>
            {r.source === "Google" ? <span className="block text-xs text-muted-foreground">Rating data from Google</span> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
