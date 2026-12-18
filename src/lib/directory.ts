import { cache } from "react";
import type { Prisma, Region } from "@prisma/client";
import { prisma } from "@/lib/db";
import { INDEX_THRESHOLD, PAGE_SIZE } from "@/lib/flags";
import { nearest } from "@/lib/geo";

export type Audience = "lawyers" | "firms" | "services" | "all";

export const AUDIENCE_TYPES: Record<Audience, Prisma.OrganizationWhereInput> = {
  lawyers: { entityType: { in: ["FIRM", "SOLO"] } },
  firms: { entityType: "FIRM" },
  services: { entityType: { in: ["SERVICE", "NONPROFIT", "GOV", "COURT"] } },
  all: {},
};

export type Place =
  | { kind: "state"; name: "Idaho"; slug: "idaho"; where: Prisma.OrganizationWhereInput }
  | { kind: "region"; region: Region; name: string; slug: string; counties: Region[]; where: Prisma.OrganizationWhereInput }
  | { kind: "county"; region: Region; name: string; slug: string; countyName: string; parent: Region | null; cities: Region[]; where: Prisma.OrganizationWhereInput }
  | { kind: "city"; region: Region; name: string; slug: string; county: Region; parent: Region | null; siblings: Region[]; where: Prisma.OrganizationWhereInput };

export const STATE: Place = { kind: "state", name: "Idaho", slug: "idaho", where: {} };

export const bareCounty = (name: string) => name.replace(/ County$/, "");

/** Resolve a URL segment to a region, county or city. Cached per request. */
export const resolvePlace = cache(async (slug: string): Promise<Place | null> => {
  const region = await prisma.region.findUnique({ where: { slug }, include: { parent: { include: { parent: true } }, children: { orderBy: { name: "asc" } } } });
  if (!region) return null;
  if (region.type === "REGION") {
    return { kind: "region", region, name: region.name, slug, counties: region.children, where: { county: { in: region.children.map((c) => bareCounty(c.name)) } } };
  }
  if (region.type === "COUNTY") {
    const countyName = bareCounty(region.name);
    return { kind: "county", region, name: region.name, slug, countyName, parent: region.parent, cities: region.children, where: { county: countyName } };
  }
  if (region.type === "CITY" && region.parent) {
    // Nearest cities by Census coordinates (across county lines); same-county cities if coordinates are missing.
    const allCities = await prisma.region.findMany({ where: { type: "CITY" }, orderBy: { name: "asc" } });
    const siblings = nearest(region, allCities) ?? allCities.filter((c) => c.parentId === region.parentId && c.id !== region.id);
    return { kind: "city", region, name: region.name, slug, county: region.parent, parent: region.parent.parent, siblings, where: { city: region.name } };
  }
  return null;
});

export const getCategory = cache(async (slug: string) =>
  prisma.category.findFirst({ where: { slug, kind: { in: ["PRACTICE_AREA", "SERVICE_TYPE"] } }, include: { children: true, parent: true } }),
);

export function categoryWhere(cat: { id: string; children: { id: string }[] }): Prisma.OrganizationWhereInput {
  return { categories: { some: { categoryId: { in: [cat.id, ...cat.children.map((c) => c.id)] } } } };
}

export const listingInclude = {
  categories: { include: { category: { select: { name: true, slug: true } } }, orderBy: { isPrimary: "desc" } },
} satisfies Prisma.OrganizationInclude;

export type ListingSummary = Prisma.OrganizationGetPayload<{ include: typeof listingInclude }>;

export async function listOrganizations(where: Prisma.OrganizationWhereInput, page = 1) {
  const full: Prisma.OrganizationWhereInput = { AND: [{ status: "PUBLISHED" }, where] };
  const [items, total] = await Promise.all([
    prisma.organization.findMany({
      where: full,
      include: listingInclude,
      // Organic order is alphabetical and is never affected by payment.
      orderBy: [{ name: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.organization.count({ where: full }),
  ]);
  return { items, total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export function countPublished(where: Prisma.OrganizationWhereInput) {
  return prisma.organization.count({ where: { AND: [{ status: "PUBLISHED" }, where] } });
}

/** Indexation guardrail: programmatic pages need ≥ INDEX_THRESHOLD published listings. */
export function isIndexable(total: number) {
  return total >= INDEX_THRESHOLD;
}

/** Practice areas with the most published listings within a place. */
export async function topCategories(where: Prisma.OrganizationWhereInput, limit = 10) {
  const rows = await prisma.organizationCategory.groupBy({
    by: ["categoryId"],
    where: { organization: { AND: [{ status: "PUBLISHED" }, where] }, category: { kind: "PRACTICE_AREA" } },
    _count: { categoryId: true },
    orderBy: { _count: { categoryId: "desc" } },
    take: limit,
  });
  const cats = await prisma.category.findMany({ where: { id: { in: rows.map((r) => r.categoryId) } } });
  return rows.map((r) => ({ category: cats.find((c) => c.id === r.categoryId)!, count: r._count.categoryId })).filter((r) => r.category);
}

/** Cities ranked by published listing count. */
export async function topCities(limit = 12) {
  const rows = await prisma.organization.groupBy({
    by: ["city"],
    where: { status: "PUBLISHED" },
    _count: { city: true },
    orderBy: { _count: { city: "desc" } },
    take: limit,
  });
  const regions = await prisma.region.findMany({ where: { type: "CITY", name: { in: rows.map((r) => r.city) } } });
  return rows.flatMap((r) => {
    const reg = regions.find((x) => x.name === r.city);
    return reg ? [{ region: reg, count: r._count.city }] : [];
  });
}

/** For practice-area hubs: places that have listings in this category. */
export async function placesForCategory(where: Prisma.OrganizationWhereInput) {
  const [cities, counties] = await Promise.all([
    prisma.organization.groupBy({ by: ["city"], where: { AND: [{ status: "PUBLISHED" }, where] }, _count: { city: true }, orderBy: { _count: { city: "desc" } } }),
    prisma.organization.groupBy({ by: ["county"], where: { AND: [{ status: "PUBLISHED" }, where] }, _count: { county: true }, orderBy: { _count: { county: "desc" } } }),
  ]);
  const regions = await prisma.region.findMany({
    where: { OR: [{ type: "CITY", name: { in: cities.map((c) => c.city) } }, { type: "COUNTY", name: { in: counties.map((c) => `${c.county} County`) } }] },
  });
  const find = (type: "CITY" | "COUNTY", name: string) => regions.find((r) => r.type === type && r.name === name);
  return {
    cities: cities.flatMap((c) => (find("CITY", c.city) ? [{ region: find("CITY", c.city)!, count: c._count.city }] : [])),
    counties: counties.flatMap((c) => (find("COUNTY", `${c.county} County`) ? [{ region: find("COUNTY", `${c.county} County`)!, count: c._count.county }] : [])),
  };
}

/** URL for a place under /lawyers. */
export function placeHref(slug: string) {
  return `/lawyers/${slug}`;
}
