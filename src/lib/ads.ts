import { flags } from "@/lib/flags";
import type { AdVariant } from "@/components/ads/ad-slot";

/**
 * Which ad slots a directory page may show (spec §8): none below 3 listings,
 * and never more ads than listings on the page. Pages that must never show
 * ads (checkout, dashboard, claim, privacy, terms, admin, /advertise) simply
 * don't call this.
 */
export function hubAdSlots(listingsOnPage: number): Set<AdVariant> {
  const out = new Set<AdVariant>();
  if (!flags.adsEnabled() || listingsOnPage < 3) return out;
  out.add("leaderboard");
  if (listingsOnPage >= 4) out.add("sidebar");
  if (listingsOnPage >= 6) out.add("in-article");
  if (listingsOnPage >= 8) out.add("footer");
  return out;
}

/** Pages AdSense Auto ads never runs on (spec §8): checkout, accounts, claims, legal and policy pages. */
export const NO_AUTO_ADS = [
  "/advertise",
  "/dashboard",
  "/claim",
  "/admin",
  "/signin",
  "/contact",
  "/privacy",
  "/terms",
  "/disclaimer",
  "/advertising-disclosure",
  "/affiliate-disclaimer",
  "/dmca",
  "/accessibility",
  "/api",
];

export function autoAdsAllowed(path: string) {
  return !NO_AUTO_ADS.some((p) => path === p || path.startsWith(`${p}/`));
}
