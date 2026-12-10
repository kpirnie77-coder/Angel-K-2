/**
 * Google Ads landing pages (spec §8). Each is a normal directory page with a
 * message-matched block under the H1: the ad's promise, one call to action
 * (jump to the listings), and, if LANDING_PHONE is set, a phone number.
 *
 * Keep the copy factual: IdahoLegal.org is a directory, not a referral service
 * (IRPC 7.2), so the CTA leads to listings, never to "get matched".
 */
export const LANDING_PAGES: Record<string, { headline: string; points: string[]; cta: string }> = {
  "/personal-injury/boise": {
    headline: "Compare Boise personal injury lawyers and contact them directly",
    points: ["Phone numbers, office addresses and practice areas for each listing", "No sign-up and no fee to use the directory", "Every listing links to its sources"],
    cta: "See Boise personal injury lawyers",
  },
  "/dui-defense/idaho-falls": {
    headline: "Find DUI defense lawyers in Idaho Falls and call them directly",
    points: ["Idaho Falls and Bonneville County DUI defense listings", "Phone numbers and office addresses on every listing", "No sign-up and no fee to use the directory"],
    cta: "See Idaho Falls DUI lawyers",
  },
};
