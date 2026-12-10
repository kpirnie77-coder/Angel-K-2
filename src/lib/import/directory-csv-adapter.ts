import Papa from "papaparse";
import { lookupCity, lookupCounty } from "@/data/idaho-geography";
import { NON_LEGAL_NAME, SEED_OVERRIDES } from "@/data/seed-review";
import { TAXONOMY } from "@/data/taxonomy";
import { cleanWebsite, slugify, titleCaseName, toE164 } from "@/lib/normalize";
import type { NormalizedRecord, RawRecord, SourceAdapter } from "./types";

/**
 * Directory-export CSV (the owner's seed file format): one row per listing with
 * `slug, primary_category, secondary_categories, latitude, longitude, data_quality, …`.
 * The column list is in docs/CSV_FORMAT.md.
 *
 * - `rating` and `review_count` are dropped before anything is stored (owner decision #5).
 * - `is_verified` here means "taken from a primary source", not "claimed by the provider",
 *   so it is kept in the source record and never sets Organization.isVerified.
 */
export const DIRECTORY_COLUMNS = ["slug", "primary_category", "secondary_categories", "data_quality"];

export function isDirectoryCsv(header: string[]) {
  const h = new Set(header.map((c) => c.trim().toLowerCase()));
  return DIRECTORY_COLUMNS.every((c) => h.has(c));
}

/** The export's category slugs → Appendix B slugs. */
export const CATEGORY_MAP: Record<string, string[]> = {
  "general-practice": ["general-practice"],
  "personal-injury": ["personal-injury"],
  "estate-planning": ["estate-planning"],
  "family-law-and-divorce": ["family-law", "divorce"],
  "family-law-divorce": ["family-law", "divorce"],
  "real-estate-law": ["real-estate-law"],
  "courts-and-court-services": ["courts"],
  "court-filing-services": ["courts"],
  "criminal-defense": ["criminal-defense"],
  immigration: ["immigration-law"],
  "dui-and-dwi-defense": ["dui-defense"],
  "bankruptcy-and-debt-relief": ["bankruptcy"],
  "employment-law": ["employment-law"],
  "business-and-corporate": ["business-law"],
  "social-security-disability": ["social-security-disability"],
  "water-law": ["water-law"],
  "legal-aid-and-free-legal-help": ["legal-aid"],
  "agricultural-law": ["agricultural-law"],
  "workers-compensation": ["workers-compensation"],
  "law-school-clinics": ["law-school-clinics"],
  "bar-associations-and-professional-resources": ["bar-associations"],
  "attorney-licensing-and-discipline": ["bar-associations"],
  "housing-and-landlord-tenant": ["landlord-tenant"],
  "public-benefits": ["public-benefits"],
  "appellate-law": ["appeals"],
};

const ENTITY_TYPES = new Set(["FIRM", "SOLO", "SERVICE", "COURT", "GOV", "NONPROFIT"]);
const KNOWN = new Set(TAXONOMY.map((t) => t.slug));
const DROPPED = new Set(["rating", "review_count"]);

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const num = (v: unknown) => {
  const n = Number(str(v));
  return str(v) && Number.isFinite(n) ? n : null;
};

function sourceType(name: string, url: string): NormalizedRecord["source"]["type"] {
  if (/^firm website/i.test(name)) return "FIRM_WEBSITE";
  if (/\.gov\b|idaholegalaid\.org|uidaho\.edu/i.test(url)) return "PUBLIC_RECORD";
  return "MANUAL";
}

export const directoryCsvAdapter: SourceAdapter<{ text: string }> = {
  name: "directory-csv",
  license: "public-record",
  rateLimit: { requestsPerMinute: Infinity, concurrency: 1 },

  async fetch({ text }) {
    return Papa.parse<RawRecord>(text, { header: true, skipEmptyLines: true, transformHeader: (h) => h.trim().toLowerCase() }).data;
  },

  async normalize(raw): Promise<NormalizedRecord | { skip: string }> {
    const name = str(raw.name);
    if (!name) return { skip: "missing name" };
    const sourceUrl = str(raw.source_url);
    if (!sourceUrl) return { skip: `"${name}": missing source_url (every listing must trace to a source)` };
    const rawCity = str(raw.city);
    if (!rawCity) return { skip: `"${name}": missing city` };
    const state = str(raw.state);
    if (state && state.toUpperCase() !== "ID") return { skip: `"${name}": outside Idaho (${state})` };

    const externalId = str(raw.slug);
    const override = externalId ? SEED_OVERRIDES[externalId] : undefined;

    const cityHit = lookupCity(rawCity);
    const county = cityHit?.county.name ?? (str(raw.county) ? lookupCounty(String(raw.county))?.name ?? null : null);

    const given = [str(raw.primary_category), ...(str(raw.secondary_categories) ?? "").split(";")].map((s) => s?.trim()).filter((s): s is string => !!s);
    const unmatched: string[] = [];
    let categorySlugs: string[] = [];
    for (const g of given) {
      const mapped = CATEGORY_MAP[g] ?? (KNOWN.has(g) ? [g] : null);
      if (mapped) categorySlugs.push(...mapped);
      else unmatched.push(g);
    }
    categorySlugs = [...new Set(categorySlugs)];

    let entityType = (str(raw.entity_type)?.toUpperCase() ?? "FIRM") as NormalizedRecord["entityType"];
    if (!ENTITY_TYPES.has(entityType)) entityType = "FIRM";
    let description = str(raw.description);
    let hold: NormalizedRecord["hold"] = null;

    if (override?.action === "reclassify") {
      entityType = override.entityType;
      categorySlugs = override.categories;
      // The aggregator's templated text calls these "a law practice", which is wrong.
      if (description && /is a law practice/i.test(description)) description = null;
    } else if (override?.action === "non-legal") {
      hold = { status: "UNPUBLISHED", reason: `Held unpublished: ${override.reason}` };
    } else if (override?.action === "review") {
      hold = { status: "DRAFT", reason: `Needs review: ${override.reason}` };
    } else if (NON_LEGAL_NAME.test(name)) {
      hold = { status: "UNPUBLISHED", reason: "Held unpublished: name indicates a real estate brokerage, not a legal provider" };
    }

    const hours = str(raw.hours);
    const payload = Object.fromEntries(Object.entries(raw).filter(([k]) => !DROPPED.has(k)));
    const sourceName = str(raw.source_name) ?? "Directory import";
    const notes = [str(raw.data_quality) && `data quality: ${raw.data_quality}`, str(raw.practice_notes)].filter(Boolean).join("; ");
    const retrieved = str(raw.retrieved_at);

    return {
      // Only fix casing that is clearly wrong ("holly roark bankruptcy"); leave "McCall" and "LL.M." alone.
      name: name === name.toLowerCase() || name === name.toUpperCase() ? titleCaseName(name) : name,
      entityType,
      description,
      website: cleanWebsite(str(raw.website)),
      phone: toE164(str(raw.phone)),
      email: str(raw.email)?.toLowerCase() ?? null,
      addressLine1: str(raw.address_line1),
      addressLine2: str(raw.address_line2),
      city: cityHit?.city ?? rawCity,
      county,
      postalCode: str(raw.postal_code)?.slice(0, 10) ?? null,
      categorySlugs,
      unmatchedCategories: unmatched,
      languages: (str(raw.languages) ?? "").split(";").map((l) => l.trim()).filter(Boolean),
      hours: hours ? { text: hours } : undefined,
      isLegal: hold?.status !== "UNPUBLISHED" && categorySlugs.length > 0,
      attorneys: [],
      externalId,
      // Keep the export's slug unless it is just a city name (one row has slug "jerome").
      slugHint: externalId && externalId !== slugify(rawCity) ? externalId : null,
      latitude: num(raw.latitude),
      longitude: num(raw.longitude),
      hold,
      source: {
        name: sourceName,
        url: sourceUrl,
        retrievedAt: retrieved && !Number.isNaN(Date.parse(retrieved)) ? new Date(retrieved) : new Date(),
        type: sourceType(sourceName, sourceUrl),
        licenseNotes: notes || undefined,
      },
      raw: payload,
    };
  },
};
