import { Prisma } from "@prisma/client";

/**
 * Thin-listing guardrail (owner decision, 2026-12-30, after AdSense's "low value content" review).
 *
 * A listing page that shows nothing but a name, an address and practice areas adds little a
 * searcher can't get elsewhere, so it renders `noindex, follow` and stays out of the listing
 * sitemaps and IndexNow. Visitors can still open it, and it goes back into the index by itself
 * the moment it gains a real detail: a phone number, website, description, hours, logo, a
 * published attorney, a claim by its owner, or (attorneys) a bio, headshot or Bar roster check.
 *
 * The Prisma filters and the plain functions below must agree; tests/listing-quality.test.ts
 * checks them against the same cases.
 */

export const PUBLISHED_ATTORNEY: Prisma.AttorneyWhereInput = { status: "PUBLISHED", OR: [{ organizationId: null }, { organization: { status: "PUBLISHED" } }] };

const filled = (s: string | null | undefined) => typeof s === "string" && s.trim().length > 0;

/** Organization filter: published listings with at least one real detail beyond name, address and practice areas. */
export const orgIndexableWhere: Prisma.OrganizationWhereInput = {
  status: "PUBLISHED",
  OR: [
    { isClaimed: true },
    { AND: [{ description: { not: null } }, { NOT: { description: "" } }] },
    { AND: [{ website: { not: null } }, { NOT: { website: "" } }] },
    { AND: [{ phone: { not: null } }, { NOT: { phone: "" } }] },
    { AND: [{ logoUrl: { not: null } }, { NOT: { logoUrl: "" } }] },
    { NOT: { hours: { equals: Prisma.AnyNull } } },
    { attorneys: { some: { status: "PUBLISHED" } } },
  ],
};

/** Attorney filter: published attorney pages with a real detail of their own or a firm that has one. */
export const attorneyIndexableWhere: Prisma.AttorneyWhereInput = {
  AND: [
    PUBLISHED_ATTORNEY,
    {
      OR: [
        { AND: [{ licenseVerifiedAt: { not: null } }, { NOT: { barStatus: "UNKNOWN" } }] },
        { AND: [{ bio: { not: null } }, { NOT: { bio: "" } }] },
        { AND: [{ headshotUrl: { not: null } }, { NOT: { headshotUrl: "" } }] },
        { AND: [{ website: { not: null } }, { NOT: { website: "" } }] },
        { AND: [{ phone: { not: null } }, { NOT: { phone: "" } }] },
        { organization: { OR: [{ AND: [{ phone: { not: null } }, { NOT: { phone: "" } }] }, { AND: [{ website: { not: null } }, { NOT: { website: "" } }] }] } },
      ],
    },
  ],
};

export type OrgQualityFields = {
  isClaimed: boolean;
  description: string | null;
  website: string | null;
  phone: string | null;
  logoUrl: string | null;
  hours: Prisma.JsonValue | null;
  attorneys: { status?: string }[];
};

export function isOrgIndexable(o: OrgQualityFields): boolean {
  return (
    o.isClaimed ||
    filled(o.description) ||
    filled(o.website) ||
    filled(o.phone) ||
    filled(o.logoUrl) ||
    (o.hours !== null && o.hours !== undefined) ||
    o.attorneys.some((a) => a.status === undefined || a.status === "PUBLISHED")
  );
}

export type AttorneyQualityFields = {
  licenseVerifiedAt: Date | null;
  barStatus: string;
  bio: string | null;
  headshotUrl: string | null;
  website: string | null;
  phone: string | null;
  organization: { phone: string | null; website: string | null } | null;
};

export function isAttorneyIndexable(a: AttorneyQualityFields): boolean {
  return (
    (a.licenseVerifiedAt !== null && a.barStatus !== "UNKNOWN") ||
    filled(a.bio) ||
    filled(a.headshotUrl) ||
    filled(a.website) ||
    filled(a.phone) ||
    (a.organization !== null && (filled(a.organization.phone) || filled(a.organization.website)))
  );
}
