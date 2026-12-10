/** Server-side feature flags. Read at request time so they can change without a rebuild. */
export const flags = {
  /** Live Google / Yelp ratings for matched listings (lib/ratings.ts). Off until the owner turns it on. */
  showThirdPartyRatings: () => process.env.SHOW_THIRD_PARTY_RATINGS === "true",
  adsEnabled: () => process.env.NEXT_PUBLIC_ADS_ENABLED === "true",
  annualPrice: () => process.env.FEATURE_ANNUAL_PRICE === "true",
};

/** Programmatic pages below this many published listings are noindex and left out of sitemaps. */
export const INDEX_THRESHOLD = 3;
export const PAGE_SIZE = 20;
