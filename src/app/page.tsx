import Link from "next/link";
import { SearchForm } from "@/components/search-form";
import { FeaturedBlock } from "@/components/featured-block";
import { FeaturedArticles } from "@/components/blog/featured-articles";
import { ToolsSection } from "@/components/tools/tools-grid";
import { ButtonLink } from "@/components/ui/button";
import { prisma } from "@/lib/db";
import { topCities } from "@/lib/directory";
import { categoryNoun } from "@/lib/hubs";
import { SITE_DISCLAIMER } from "@/data/disclaimers";
import { pageMetadata } from "@/lib/seo";

// Ten minutes, like /blog, so a newly published or scheduled article reaches Featured articles quickly.
export const revalidate = 600;
export const metadata = pageMetadata({
  title: "IdahoLegal.org — Find Idaho Lawyers, Law Firms & Legal Services",
  description: "Search Idaho attorneys, law firms and legal service providers by city, county and practice area. Every listing shows its sources. A directory, not a referral service.",
  path: "/",
  absoluteTitle: true,
});

export default async function HomePage() {
  const [cities, regions, categories, total] = await Promise.all([
    topCities(12),
    prisma.region.findMany({ where: { type: "REGION" }, orderBy: { name: "asc" } }),
    prisma.category.findMany({ where: { kind: { in: ["PRACTICE_AREA", "SERVICE_TYPE"] }, parentId: null }, orderBy: { name: "asc" }, include: { children: { orderBy: { name: "asc" } } } }),
    prisma.organization.count({ where: { status: "PUBLISHED" } }),
  ]);
  const practice = categories.filter((c) => c.kind === "PRACTICE_AREA");
  const services = categories.filter((c) => c.kind === "SERVICE_TYPE");

  return (
    <>
      <section aria-labelledby="hero-heading" className="border-b border-border bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
          <h1 id="hero-heading" className="max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">
            Find an Idaho lawyer or legal service
          </h1>
          <p className="mt-4 max-w-2xl text-lg">
            Search {total > 0 ? `${total.toLocaleString("en-US")} ` : ""}attorneys, law firms and legal service providers across all 44 Idaho counties. Every listing shows where its information came from.
          </p>
          <div className="mt-8">
            <SearchForm idPrefix="hero" large />
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-14 px-4 py-12">
        <ToolsSection />

        <FeaturedArticles />

        <FeaturedBlock scope={{ scopeType: "STATE", scopeId: "idaho" }} />

        <section aria-labelledby="cities-heading">
          <h2 id="cities-heading" className="text-2xl font-bold">
            {cities.length ? "Top cities" : "Browse by region"}
          </h2>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {(cities.length ? cities.map((c) => ({ slug: c.region.slug, name: c.region.name, count: c.count })) : regions.map((r) => ({ slug: r.slug, name: r.name, count: undefined }))).map((c) => (
              <li key={c.slug}>
                <Link href={`/lawyers/${c.slug}`} className="flex min-h-11 items-center justify-between rounded-md border border-border px-4 py-2 hover:bg-surface">
                  <span className="font-semibold text-primary underline underline-offset-4">{c.name}</span>
                  {c.count !== undefined ? <span className="text-sm text-muted-foreground">{c.count} listings</span> : null}
                </Link>
              </li>
            ))}
          </ul>
          {cities.length ? (
            <p className="mt-4">
              Or browse by region:{" "}
              {regions.map((r, i) => (
                <span key={r.id}>
                  {i > 0 ? ", " : ""}
                  <Link href={`/lawyers/${r.slug}`} className="link">
                    {r.name}
                  </Link>
                </span>
              ))}
              .
            </p>
          ) : null}
        </section>

        <section aria-labelledby="practice-areas-heading" id="practice-areas">
          <h2 id="practice-areas-heading" className="text-2xl font-bold">
            Practice areas
          </h2>
          <ul className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
            {practice.map((c) => (
              <li key={c.id}>
                <Link href={`/${c.slug}`} className="link font-semibold">
                  {categoryNoun(c)}
                </Link>
                {c.children.length ? (
                  <ul className="ml-4 mt-1 space-y-1 text-sm">
                    {c.children.map((ch) => (
                      <li key={ch.id}>
                        <Link href={`/${ch.slug}`} className="link">
                          {ch.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="services-heading">
          <h2 id="services-heading" className="text-2xl font-bold">
            Legal services
          </h2>
          <ul className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((c) => (
              <li key={c.id}>
                <Link href={`/${c.slug}`} className="link">
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="providers-heading" className="rounded-lg border border-border bg-surface p-6">
          <h2 id="providers-heading" className="text-2xl font-bold">
            Are you an Idaho lawyer or legal service provider?
          </h2>
          <p className="mt-2 max-w-2xl">Claim your free listing to correct your details, or add a clearly labeled featured placement for $50 a month. Featured placement never changes the order of regular listings.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <ButtonLink href="/advertise">Learn about featured listings</ButtonLink>
            <ButtonLink href="/search" variant="outline">
              Find your listing
            </ButtonLink>
          </div>
        </section>

        <p className="max-w-3xl text-sm text-muted-foreground">{SITE_DISCLAIMER}</p>
      </div>
    </>
  );
}
