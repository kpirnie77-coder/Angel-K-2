import type { Metadata } from "next";
import { ListingCard } from "@/components/listing-card";
import { Pagination } from "@/components/pagination";
import { SearchForm } from "@/components/search-form";
import { searchProvider } from "@/lib/search/postgres";
import { parsePage } from "@/lib/redirects";
import { pluralize } from "@/lib/utils";

// Search result pages are never indexed (thin, infinite URL space).
export const metadata: Metadata = { title: "Search Idaho Lawyers & Legal Services", robots: { index: false, follow: true } };

type Props = { searchParams: Promise<{ q?: string; loc?: string; cat?: string; page?: string }> };

export default async function SearchPage({ searchParams }: Props) {
  const sp = await searchParams;
  const q = sp.q?.trim() ?? "";
  const loc = sp.loc ?? "";
  const cat = sp.cat ?? "";
  const page = parsePage(sp.page);
  const hasQuery = Boolean(q || loc || cat);
  const result = hasQuery ? await searchProvider.search({ q, loc, cat, page }) : null;
  const qs = (p: number) => {
    const u = new URLSearchParams();
    if (q) u.set("q", q);
    if (loc) u.set("loc", loc);
    if (cat) u.set("cat", cat);
    if (p > 1) u.set("page", String(p));
    return `/search?${u}`;
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-3xl font-bold">Search the directory</h1>
      <div className="mt-6">
        <SearchForm q={q} loc={loc} cat={cat} />
      </div>
      {result ? (
        <section aria-labelledby="results-heading" className="mt-10">
          <h2 id="results-heading" className="text-2xl font-bold">
            Results
          </h2>
          {/* Announced to screen readers after the page loads with new results. */}
          <p role="status" className="mt-1 text-muted-foreground">
            {pluralize(result.total, "listing")} found{q ? ` for “${q}”` : ""}
            {result.pages > 1 ? `, page ${result.page} of ${result.pages}` : ""}.
          </p>
          {result.items.length ? (
            <ul className="mt-4 space-y-3">
              {result.items.map((o) => (
                <li key={o.id}>
                  <ListingCard org={o} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4">Try a broader term, a nearby city, or “All of Idaho”.</p>
          )}
          <Pagination page={result.page} pages={result.pages} href={qs} />
        </section>
      ) : (
        <p className="mt-8 text-muted-foreground">Enter a name, a legal issue such as “divorce” or “DUI”, or pick a location or category.</p>
      )}
    </div>
  );
}
