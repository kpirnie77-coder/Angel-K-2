/**
 * Manual review of the owner's seed CSV (December 2026), keyed by the CSV's `slug` column.
 *
 * The seed file has no is_legal column, and every aggregator row carries the same
 * templated description ("… is a law practice …"), so these decisions were made by
 * reading each row. Owner decision #6: the 25 non-legal rows import as UNPUBLISHED.
 * An admin can publish any of them from /admin/listings if the review was wrong.
 */

export type SeedOverride =
  | { action: "non-legal"; reason: string }
  | { action: "review"; reason: string }
  | { action: "reclassify"; entityType: "SERVICE" | "GOV"; categories: string[]; reason: string };

const REALTY = "Real estate brokerage or agent, not a legal provider";

export const SEED_OVERRIDES: Record<string, SeedOverride> = {
  // Real estate brokerages and agents that the aggregator filed under "real-estate-law" (20).
  "aaron-miskin-keller-williams-realty-svsi-burley": { action: "non-legal", reason: REALTY },
  "rocky-mountain-real-estate-brokerage-rupert": { action: "non-legal", reason: REALTY },
  "two-rivers-real-estate-company-weiser": { action: "non-legal", reason: REALTY },
  "stephanie-reed-real-estate-keller-williams-sun-valley-southern-idaho-realtor-ketchum": { action: "non-legal", reason: REALTY },
  "mccall-idaho-real-estate-haden-tanner-mccall": { action: "non-legal", reason: REALTY },
  "mccall-real-estate-company-mccall": { action: "non-legal", reason: REALTY },
  "joellen-and-phil-yribar-realtors-mccall-real-estate-company-mccall": { action: "non-legal", reason: REALTY },
  "engel-volkers-mccall-mccall": { action: "non-legal", reason: REALTY },
  "beck-diffin-team-of-silvercreek-realty-group-orofino": { action: "non-legal", reason: REALTY },
  "the-real-estaters-llc-orofino": { action: "non-legal", reason: REALTY },
  "united-country-steelhead-realty-orofino": { action: "non-legal", reason: REALTY },
  "property-pros-realty-montpelier": { action: "non-legal", reason: REALTY },
  "guardian-realty-soda-springs": { action: "non-legal", reason: REALTY },
  "deborah-finlayson-re-max-country-real-estate-soda-springs": { action: "non-legal", reason: REALTY },
  "mountain-retreat-real-estate-soda-springs": { action: "non-legal", reason: REALTY },
  "real-estate-bonners-ferry-pace-kerby-real-estate-inc-bonners-ferry": { action: "non-legal", reason: REALTY },
  "century-21-four-seasons-realty-bonners-ferry": { action: "non-legal", reason: REALTY },
  "era-shelman-realty-bonners-ferry": { action: "non-legal", reason: REALTY },
  "coldwell-banker-north-woods-realty-bonners-ferry": { action: "non-legal", reason: REALTY },
  "archibald-bagley-real-estate-rigby": { action: "non-legal", reason: REALTY },
  // Other businesses and offices that are not legal providers (5).
  "challis-messenger-challis": { action: "non-legal", reason: "Local newspaper, not a legal provider" },
  "tfcf-admissions-filer": { action: "non-legal", reason: "County fair admissions office, not a legal provider" },
  "city-of-new-meadows-city-hall-new-meadows": { action: "non-legal", reason: "City hall, not a legal provider" },
  "simplot-western-stockmen-s-jerome": { action: "non-legal", reason: "Farm and ranch supply store, not a legal provider" },
  jerome: { action: "non-legal", reason: "Simplot Grower Solutions (agricultural retailer), not a legal provider" },

  // Legal-adjacent services that were filed as law practices: keep them, under the right service type.
  "magic-valley-notary-filer": { action: "reclassify", entityType: "SERVICE", categories: ["notary-services"], reason: "Notary service, not a law practice" },
  "208-bail-bonds-llc-wendell": { action: "reclassify", entityType: "SERVICE", categories: ["bail-bonds"], reason: "Bail bond agency, not a law practice" },
  // A government benefits office: useful, but not a legal provider. Held for an admin decision.
  "social-security-administration-idaho-falls": { action: "review", reason: "Federal agency field office, not a legal provider: publish only as a resource if wanted" },
};

/**
 * Safety net for future imports of the same format: brokerage/realtor names are never
 * legal providers, even when an aggregator files them under real-estate law.
 */
export const NON_LEGAL_NAME = /\b(realty|realtors?|real estate (company|brokerage|group)|keller williams|re\/max|century 21|coldwell banker|engel & v[öo]lkers)\b/i;
