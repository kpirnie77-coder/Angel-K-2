/**
 * Editorial configuration for the automated blog (spec §9). Owner-editable.
 */

/**
 * Domains an article may cite. A subdomain counts (courts.idaho.gov is under
 * idaho.gov). The research step can only search and fetch these.
 */
export const SOURCE_DOMAINS = [
  // Official
  "legislature.idaho.gov",
  "isc.idaho.gov",
  "isb.idaho.gov",
  "idaho.gov",
  // Case law
  "law.justia.com",
  "courtlistener.com",
  // Reputable Idaho news
  "idahocapitalsun.com",
  "idahostatesman.com",
  "boisestatepublicradio.org",
  "idahopress.com",
  "eastidahonews.com",
  "spokesman.com",
] as const;

/** Categories where an Idaho-licensed attorney must review before publication. */
export const ATTORNEY_REVIEW_CATEGORIES = new Set(["legislation-rule-changes", "idaho-case-law"]);

export const WORDS = { min: 900, max: 1400 };
export const SOURCES = { min: 4, max: 8 };
export const INTERNAL_LINKS = { min: 2, max: 3 };

/**
 * RSS/Atom feeds the topic finder reads (politely: robots.txt, identified user
 * agent). Add more with BLOG_TOPIC_FEEDS="name|url|category,…". Google News is
 * deliberately not here: its terms don't allow automated collection.
 * Legislature and ISB (searched 2026-12-10): no official RSS/Atom feed turned up for
 * legislature.idaho.gov, and the ISB posts announcements on an HTML page
 * (isb.idaho.gov/archived-announcements/) with no feed found. Neither site could be
 * opened from the build sandbox to check for a WordPress /feed/ URL, so neither is
 * added here. The blog still cites both domains (SOURCE_DOMAINS) and the seasonal
 * angles cover the session calendar.
 * TODO(POST-LAUNCH): open https://legislature.idaho.gov/feed/ and https://isb.idaho.gov/feed/
 * in a browser; if either returns real announcements, add it here or via BLOG_TOPIC_FEEDS.
 */
export const TOPIC_FEEDS: { name: string; url: string; category: string }[] = [
  { name: "CourtListener: Idaho Supreme Court", url: "https://www.courtlistener.com/feed/court/idaho/", category: "idaho-case-law" },
  { name: "CourtListener: Idaho Court of Appeals", url: "https://www.courtlistener.com/feed/court/idahoctapp/", category: "idaho-case-law" },
  { name: "Idaho Capital Sun", url: "https://idahocapitalsun.com/feed/", category: "in-the-news" },
];

/**
 * Seasonal angles by month (1–12). Evergreen prompts, not claims: the article
 * still has to find and cite current sources.
 */
export const SEASONAL_ANGLES: Record<number, { title: string; category: string }[]> = {
  1: [{ title: "What to watch as the Idaho Legislature convenes", category: "legislation-rule-changes" }],
  2: [{ title: "Tracking bills in the Idaho Legislature: a plain-language guide", category: "know-your-rights" }],
  3: [{ title: "Idaho bills headed to the governor: what to know", category: "legislation-rule-changes" }],
  4: [{ title: "New Idaho laws and their effective dates: how to check what applies to you", category: "know-your-rights" }],
  5: [{ title: "Landlord and tenant basics in Idaho before moving season", category: "know-your-rights" }],
  6: [{ title: "Idaho laws taking effect July 1", category: "legislation-rule-changes" }],
  7: [{ title: "Boating, recreation and liability in Idaho: what the law says", category: "know-your-rights" }],
  8: [{ title: "Back to school: Idaho education law questions parents ask", category: "know-your-rights" }],
  9: [{ title: "Estate planning basics for Idaho families", category: "best-practices" }],
  10: [{ title: "Winter driving, crashes and insurance claims in Idaho", category: "know-your-rights" }],
  11: [{ title: "Interim legislative committees: what Idaho lawmakers are studying", category: "in-the-news" }],
  12: [{ title: "Year in review: notable Idaho court decisions", category: "idaho-case-law" }],
};

/** Extra feeds from the environment: "Name|https://…|category,Name|…". */
export function configuredFeeds() {
  const extra = (process.env.BLOG_TOPIC_FEEDS ?? "")
    .split(",")
    .map((s) => s.split("|").map((x) => x.trim()))
    .filter((p) => p.length === 3 && /^https:\/\//.test(p[1]))
    .map(([name, url, category]) => ({ name, url, category }));
  return [...TOPIC_FEEDS, ...extra];
}
