import type { Category } from "@prisma/client";
import { categoryWhere, countPublished, getCategory, listOrganizations, placesForCategory, resolvePlace, topCategories, AUDIENCE_TYPES, STATE, type Audience, type Place } from "@/lib/directory";
import { placeFaq, placeIntro } from "@/components/hub-content";
import type { LinkGroup } from "@/components/hub-template";
import type { Crumb } from "@/components/breadcrumbs";
import { isIndexable } from "@/lib/directory";
import { prisma } from "@/lib/db";
import type { Scope } from "@/lib/featured";

const AUDIENCE_LABEL: Record<Audience, { noun: string; path: string; subject: string }> = {
  lawyers: { noun: "Lawyers", path: "/lawyers", subject: "attorneys and law firms" },
  firms: { noun: "Law Firms", path: "/law-firms", subject: "law firms" },
  services: { noun: "Legal Services", path: "/legal-services", subject: "legal service providers such as process servers, court reporters and legal aid programs" },
  all: { noun: "Legal Providers", path: "/search", subject: "attorneys, law firms and legal service providers" },
};

export function categoryNoun(cat: Pick<Category, "name" | "kind">) {
  if (cat.kind === "SERVICE_TYPE") return cat.name;
  // "Real Estate Law Lawyers" reads badly; "Real Estate Law Attorneys" does not.
  return / Law$/.test(cat.name) ? `${cat.name} Attorneys` : `${cat.name} Lawyers`;
}

function placeCrumbs(place: Place, root: Crumb): Crumb[] {
  const crumbs: Crumb[] = [{ name: "Home", href: "/" }, root];
  if (place.kind === "county" && place.parent) crumbs.push({ name: place.parent.name, href: `/lawyers/${place.parent.slug}` });
  if (place.kind === "city") {
    if (place.parent) crumbs.push({ name: place.parent.name, href: `/lawyers/${place.parent.slug}` });
    crumbs.push({ name: place.county.name, href: `/lawyers/${place.county.slug}` });
  }
  return crumbs;
}

/** Location hub: /lawyers, /law-firms, /legal-services, /lawyers/[place] */
export async function buildPlaceHub(place: Place, audience: Audience, page: number) {
  const where = { AND: [place.where, AUDIENCE_TYPES[audience]] };
  const result = await listOrganizations(where, page);
  const label = AUDIENCE_LABEL[audience];
  const title = place.kind === "state" ? `${label.noun} in Idaho` : place.kind === "region" ? `${label.noun} in ${place.name}` : `${label.noun} in ${place.name}, Idaho`;
  const path = place.kind === "state" ? label.path : `/lawyers/${place.slug}`;

  const groups: LinkGroup[] = [];
  const cats = await topCategories(place.where, 10);
  if (place.kind === "city" || place.kind === "county") {
    groups.push({ title: `Practice areas in ${place.name}`, links: cats.map((c) => ({ href: `/${c.category.slug}/${place.slug}`, label: categoryNoun(c.category), count: c.count })) });
  } else {
    groups.push({ title: "Top practice areas", links: cats.map((c) => ({ href: `/${c.category.slug}`, label: categoryNoun(c.category), count: c.count })) });
  }
  if (place.kind === "state") {
    const regions = await prisma.region.findMany({ where: { type: "REGION" }, orderBy: { name: "asc" } });
    groups.push({ title: "Regions", links: regions.map((r) => ({ href: `/lawyers/${r.slug}`, label: r.name })) });
  }
  if (place.kind === "region") groups.push({ title: `Counties in ${place.name}`, links: place.counties.map((c) => ({ href: `/lawyers/${c.slug}`, label: c.name })) });
  if (place.kind === "county") groups.push({ title: `Cities in ${place.name}`, links: place.cities.map((c) => ({ href: `/lawyers/${c.slug}`, label: c.name })) });
  if (place.kind === "city") {
    groups.push({ title: `Nearby cities in ${place.county.name}`, links: place.siblings.map((c) => ({ href: `/lawyers/${c.slug}`, label: c.name })) });
    groups.push({ title: "More in this area", links: [{ href: `/lawyers/${place.county.slug}`, label: `All of ${place.county.name}` }, { href: `/search?loc=${place.slug}`, label: `All legal services in ${place.name}` }] });
  }

  const crumbs = placeCrumbs(place, { name: label.noun, href: label.path });
  if (place.kind !== "state") crumbs.push({ name: place.name, href: path });

  const scope: Scope | null =
    place.kind === "city" ? { scopeType: "CITY", scopeId: place.slug } : place.kind === "county" ? { scopeType: "COUNTY", scopeId: place.slug } : place.kind === "state" && audience === "lawyers" ? { scopeType: "STATE", scopeId: "idaho" } : null;

  return {
    scope,
    title,
    path,
    crumbs,
    intro: placeIntro(place, result.total, null, label.subject),
    faqs: place.kind === "state" ? [] : placeFaq(place),
    groups,
    result,
    indexable: isIndexable(result.total),
  };
}

/** Practice-area hub: /[practice-area] and /[practice-area]/[place] */
export async function buildCategoryHub(categorySlug: string, placeSlug: string | null, page: number) {
  const category = await getCategory(categorySlug);
  if (!category) return null;
  const place = placeSlug ? await resolvePlace(placeSlug) : STATE;
  if (!place || place.kind === "region") return null; // contract: city or county only
  const where = { AND: [place.where, categoryWhere(category)] };
  const result = await listOrganizations(where, page);
  const noun = categoryNoun(category);
  const title = place.kind === "state" ? `${noun} in Idaho` : `${noun} in ${place.name}, Idaho`;
  const path = place.kind === "state" ? `/${category.slug}` : `/${category.slug}/${place.slug}`;

  const groups: LinkGroup[] = [];
  if (place.kind === "state") {
    const places = await placesForCategory(categoryWhere(category));
    groups.push({ title: `${noun} by city`, links: places.cities.slice(0, 20).map((c) => ({ href: `/${category.slug}/${c.region.slug}`, label: c.region.name, count: c.count })) });
    groups.push({ title: `${noun} by county`, links: places.counties.map((c) => ({ href: `/${category.slug}/${c.region.slug}`, label: c.region.name, count: c.count })) });
  } else {
    const nearby = place.kind === "city" ? place.siblings : place.cities;
    const counts = await Promise.all(nearby.map(async (n) => ({ n, count: await countPublished({ AND: [{ city: n.name }, categoryWhere(category)] }) })));
    groups.push({ title: place.kind === "city" ? "Nearby cities" : `Cities in ${place.name}`, links: counts.filter((c) => c.count > 0).map((c) => ({ href: `/${category.slug}/${c.n.slug}`, label: c.n.name, count: c.count })) });
    const up = place.kind === "city" ? [{ href: `/${category.slug}/${place.county.slug}`, label: `${noun} in ${place.county.name}` }] : [];
    groups.push({ title: "Broaden your search", links: [...up, { href: `/${category.slug}`, label: `${noun} statewide` }, { href: `/lawyers/${place.slug}`, label: `All lawyers in ${place.name}` }] });
  }
  const related = [...(category.parent ? [category.parent] : []), ...category.children];
  if (related.length) groups.push({ title: "Related practice areas", links: related.map((c) => ({ href: place.kind === "state" ? `/${c.slug}` : `/${c.slug}/${place.slug}`, label: c.name })) });

  const crumbs: Crumb[] = [{ name: "Home", href: "/" }, { name: noun, href: `/${category.slug}` }];
  if (place.kind === "city") crumbs.push({ name: place.county.name, href: `/${category.slug}/${place.county.slug}` });
  if (place.kind !== "state") crumbs.push({ name: place.name, href: path });

  const scope: Scope =
    place.kind === "state"
      ? { scopeType: "CATEGORY", scopeId: category.slug }
      : { scopeType: place.kind === "city" ? "CATEGORY_CITY" : "CATEGORY_COUNTY", scopeId: `${category.slug}:${place.slug}` };

  return {
    scope,
    category,
    place,
    title,
    path,
    crumbs,
    intro: placeIntro(place, result.total, category),
    faqs: placeFaq(place, category.kind === "PRACTICE_AREA" ? category : null),
    groups,
    result,
    indexable: isIndexable(result.total),
  };
}
