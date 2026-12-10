import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { PAGE_SIZE } from "@/lib/flags";
import { categoryWhere, getCategory, listingInclude, resolvePlace } from "@/lib/directory";
import type { SearchProvider, SearchQuery, SearchResult } from "./provider";

/** Minimum pg_trgm word similarity for a fuzzy match ("injry" → "Injury" scores 0.5). */
const FUZZY = 0.45;

/** Postgres full-text (websearch syntax) with trigram fallback for misspellings. */
export class PostgresSearchProvider implements SearchProvider {
  async search({ q, loc, cat, page = 1 }: SearchQuery): Promise<SearchResult> {
    const filters: Prisma.OrganizationWhereInput[] = [{ status: "PUBLISHED" }];
    if (loc) {
      const place = await resolvePlace(loc);
      if (place) filters.push(place.where);
    }
    if (cat) {
      const category = await getCategory(cat);
      if (category) filters.push(categoryWhere(category));
    }

    const term = q?.trim().slice(0, 200);
    let rankedIds: string[] | null = null;
    if (term) {
      // Matching on the organization itself, its attorneys and its categories.
      const rows = await prisma.$queryRaw<{ id: string }[]>(Prisma.sql`
        SELECT o.id,
               ts_rank(o."searchVector", websearch_to_tsquery('english', unaccent(${term}))) * 2
               + word_similarity(${term}, o.name)
               + COALESCE(MAX(word_similarity(${term}, a."fullName")), 0)
               + COALESCE(MAX(word_similarity(${term}, c.name)), 0)
               + CASE WHEN bool_or(c.name ILIKE '%' || ${term} || '%' OR ${term.toLowerCase()} = ANY(c.synonyms)) THEN 1 ELSE 0 END AS score
        FROM "Organization" o
        LEFT JOIN "Attorney" a ON a."organizationId" = o.id AND a.status = 'PUBLISHED'
        LEFT JOIN "OrganizationCategory" oc ON oc."organizationId" = o.id
        LEFT JOIN "Category" c ON c.id = oc."categoryId"
        WHERE o.status = 'PUBLISHED' AND (
              o."searchVector" @@ websearch_to_tsquery('english', unaccent(${term}))
           OR word_similarity(${term}, o.name) >= ${FUZZY}
           OR word_similarity(${term}, a."fullName") >= ${FUZZY}
           OR word_similarity(${term}, c.name) >= ${FUZZY}
           OR c.name ILIKE '%' || ${term} || '%'
           OR ${term.toLowerCase()} = ANY(c.synonyms))
        GROUP BY o.id
        ORDER BY score DESC, o.name ASC
        LIMIT 1000`);
      rankedIds = rows.map((r) => r.id);
      filters.push({ id: { in: rankedIds } });
    }

    const where: Prisma.OrganizationWhereInput = { AND: filters };
    const total = await prisma.organization.count({ where });
    let items;
    if (rankedIds) {
      const all = await prisma.organization.findMany({ where, include: listingInclude });
      const order = new Map(rankedIds.map((id, i) => [id, i]));
      items = all.sort((a, b) => order.get(a.id)! - order.get(b.id)!).slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    } else {
      items = await prisma.organization.findMany({ where, include: listingInclude, orderBy: { name: "asc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE });
    }
    return { items, total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
  }
}

export const searchProvider: SearchProvider = new PostgresSearchProvider();
