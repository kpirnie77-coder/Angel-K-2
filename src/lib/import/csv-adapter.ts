import Papa from "papaparse";
import { lookupCity, lookupCounty } from "@/data/idaho-geography";
import { cleanWebsite, mapPracticeAreas, titleCaseName, toE164 } from "@/lib/normalize";
import type { NormalizedRecord, RawRecord, SourceAdapter } from "./types";

/**
 * Manual / CSV import — the escape hatch (adapter priority #1).
 * Column reference: docs/CSV_FORMAT.md. Rating/review columns are ignored on
 * purpose: ratings only come from the official Google Places / Yelp adapters.
 */
const ENTITY_TYPES = new Set(["FIRM", "SOLO", "SERVICE", "COURT", "GOV", "NONPROFIT"]);

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const bool = (v: unknown, dflt: boolean) => {
  const s = str(v)?.toLowerCase();
  if (!s) return dflt;
  return ["true", "yes", "y", "1"].includes(s);
};

export const csvAdapter: SourceAdapter<{ text: string }> = {
  name: "csv-import",
  license: "public-record",
  rateLimit: { requestsPerMinute: Infinity, concurrency: 1 },

  async fetch({ text }) {
    const parsed = Papa.parse<RawRecord>(text, { header: true, skipEmptyLines: true, transformHeader: (h) => h.trim().toLowerCase().replace(/\s+/g, "_") });
    return parsed.data;
  },

  async normalize(raw): Promise<NormalizedRecord | { skip: string }> {
    const name = str(raw.name);
    if (!name) return { skip: "missing name" };
    const sourceUrl = str(raw.source_url);
    if (!sourceUrl) return { skip: `"${name}": missing source_url (every listing must trace to a source)` };
    const rawCity = str(raw.city);
    if (!rawCity) return { skip: `"${name}": missing city` };

    const cityHit = lookupCity(rawCity);
    const county = cityHit?.county.name ?? (str(raw.county) ? lookupCounty(String(raw.county))?.name ?? null : null);
    const { matched, unmatched } = mapPracticeAreas(str(raw.practice_areas) ?? "");
    const et = str(raw.entity_type)?.toUpperCase();
    const entityType = (et && ENTITY_TYPES.has(et) ? et : matched.some((m) => m.kind === "PRACTICE_AREA") ? "FIRM" : "SERVICE") as NormalizedRecord["entityType"];
    const retrieved = str(raw.retrieved_at);
    const attorneys = (str(raw.attorneys) ?? "")
      .split(";")
      .map((a) => a.trim())
      .filter(Boolean)
      .map((a) => {
        const [fullName, barNumber] = a.split("|").map((x) => x.trim());
        return { fullName: titleCaseName(fullName), barNumber: barNumber || null };
      });

    let hours: unknown = undefined;
    const rawHours = str(raw.hours);
    if (rawHours) {
      try {
        hours = JSON.parse(rawHours);
      } catch {
        hours = { text: rawHours };
      }
    }

    return {
      name: titleCaseName(name),
      legalName: str(raw.legal_name),
      entityType,
      description: str(raw.description),
      website: cleanWebsite(str(raw.website)),
      phone: toE164(str(raw.phone)),
      email: str(raw.email)?.toLowerCase() ?? null,
      addressLine1: str(raw.address_line1),
      addressLine2: str(raw.address_line2),
      city: cityHit?.city ?? titleCaseName(rawCity),
      county,
      postalCode: str(raw.postal_code)?.slice(0, 10) ?? null,
      categorySlugs: matched.map((m) => m.slug),
      unmatchedCategories: unmatched,
      languages: (str(raw.languages) ?? "").split(/[;,]/).map((l) => l.trim()).filter(Boolean),
      hours,
      // A row is legal unless marked otherwise, AND it must map to at least one taxonomy category.
      isLegal: bool(raw.is_legal, true) && matched.length > 0,
      attorneys,
      source: {
        name: str(raw.source_name) ?? "Manual import",
        url: sourceUrl,
        retrievedAt: retrieved && !Number.isNaN(Date.parse(retrieved)) ? new Date(retrieved) : new Date(),
        type: "MANUAL",
      },
      raw,
    };
  },
};
