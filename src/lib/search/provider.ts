import type { ListingSummary } from "@/lib/directory";

export type SearchQuery = { q?: string; loc?: string; cat?: string; page?: number };
export type SearchResult = { items: ListingSummary[]; total: number; page: number; pages: number };

/**
 * Search backend contract. Postgres FTS + pg_trgm today; Typesense or
 * Meilisearch can implement the same interface later without touching pages.
 */
export interface SearchProvider {
  search(q: SearchQuery): Promise<SearchResult>;
}
