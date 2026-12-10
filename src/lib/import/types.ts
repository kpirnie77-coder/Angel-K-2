/** Shared adapter contract for every ingestion source (spec §6). */
export type RawRecord = Record<string, unknown>;

export type NormalizedRecord = {
  name: string;
  legalName?: string | null;
  entityType: "FIRM" | "SOLO" | "SERVICE" | "COURT" | "GOV" | "NONPROFIT";
  description?: string | null;
  website?: string | null;
  phone?: string | null; // E.164
  email?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city: string;
  county: string | null;
  postalCode?: string | null;
  categorySlugs: string[];
  unmatchedCategories: string[];
  languages: string[];
  hours?: unknown;
  isLegal: boolean;
  attorneys: { fullName: string; barNumber?: string | null }[];
  source: { name: string; url: string; retrievedAt: Date; type: "API" | "PUBLIC_RECORD" | "MANUAL" | "USER_SUBMITTED" | "FIRM_WEBSITE"; licenseNotes?: string };
  raw: RawRecord;
};

export interface SourceAdapter<P = unknown> {
  name: string;
  license: "public-record" | "official-api" | "licensed-feed" | "link-only";
  fetch(params: P): Promise<RawRecord[]>;
  normalize(raw: RawRecord): Promise<NormalizedRecord | { skip: string }>;
  rateLimit: { requestsPerMinute: number; concurrency: number };
}
