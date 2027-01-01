import { prisma } from "@/lib/db";
import { attorneyIndexableWhere, orgIndexableWhere } from "@/lib/listing-quality";
import { siteUrl } from "@/lib/utils";

/**
 * Public directory export (/directory.json, /directory.csv) for search and AI agents.
 * Only listings that are in the search index (lib/listing-quality.ts), and only the fields a
 * reader needs to find the right page: no phone, email or street address. Those stay on the
 * listing page itself, where the disclaimer and sources sit beside them.
 */
export const TYPE_LABEL = { FIRM: "Law firm", SOLO: "Solo attorney", SERVICE: "Legal service provider", COURT: "Court", GOV: "Government office", NONPROFIT: "Nonprofit legal organization" } as const;

export type DirectoryRow = {
  name: string;
  type: string;
  organization: string | null;
  city: string | null;
  county: string | null;
  practiceAreas: string[];
  url: string;
  website: string | null;
  updated: string;
};

export async function directoryRows(): Promise<DirectoryRow[]> {
  const [orgs, attorneys] = await Promise.all([
    prisma.organization.findMany({
      where: orgIndexableWhere,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      select: { slug: true, name: true, entityType: true, city: true, county: true, website: true, updatedAt: true, categories: { orderBy: { isPrimary: "desc" }, select: { category: { select: { name: true } } } } },
    }),
    prisma.attorney.findMany({
      where: attorneyIndexableWhere,
      orderBy: [{ fullName: "asc" }, { id: "asc" }],
      select: {
        slug: true,
        fullName: true,
        website: true,
        updatedAt: true,
        organization: { select: { name: true, city: true, county: true, status: true, categories: { orderBy: { isPrimary: "desc" }, select: { category: { select: { name: true } } } } } },
      },
    }),
  ]);
  const rows: DirectoryRow[] = orgs.map((o) => ({
    name: o.name,
    type: TYPE_LABEL[o.entityType],
    organization: null,
    city: o.city,
    county: o.county ? `${o.county} County` : null,
    practiceAreas: o.categories.map((c) => c.category.name),
    url: siteUrl(`/listing/${o.slug}`),
    website: o.website || null,
    updated: o.updatedAt.toISOString(),
  }));
  for (const a of attorneys) {
    const org = a.organization?.status === "PUBLISHED" ? a.organization : null;
    rows.push({
      name: a.fullName,
      type: "Attorney",
      organization: org?.name ?? null,
      city: org?.city ?? null,
      county: org?.county ? `${org.county} County` : null,
      practiceAreas: org?.categories.map((c) => c.category.name) ?? [],
      url: siteUrl(`/listing/${a.slug}`),
      website: a.website || null,
      updated: a.updatedAt.toISOString(),
    });
  }
  return rows;
}

const CSV_COLUMNS = ["name", "type", "organization", "city", "county", "practice_areas", "url", "website", "updated"] as const;

/** RFC 4180 CSV. Cells that a spreadsheet would run as a formula get a leading apostrophe. */
export function directoryCsv(rows: DirectoryRow[]): string {
  const cell = (v: string | null) => {
    let s = v ?? "";
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = rows.map((r) => [r.name, r.type, r.organization, r.city, r.county, r.practiceAreas.join("; "), r.url, r.website, r.updated].map(cell).join(","));
  return [CSV_COLUMNS.join(","), ...lines].join("\r\n") + "\r\n";
}
