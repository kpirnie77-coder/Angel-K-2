import { prisma } from "@/lib/db";
import { TOOLS } from "@/data/tools";
import { INDEX_THRESHOLD } from "@/lib/flags";
import { livePostWhere } from "@/lib/blog/live";
import { sourcesOf } from "@/lib/blog/posts";
import { FEATURED_STEPS, featuredOfferTerms } from "@/lib/featured-offer";
import { listingCount, practiceAreaHubs } from "@/lib/sitemap";
import { siteUrl } from "@/lib/utils";
import { SITE_DISCLAIMER } from "@/data/disclaimers";

/**
 * /llms.txt and /llms-full.txt (https://llmstxt.org): a plain Markdown map of the site for AI
 * agents, and the full text of its guides. Only public, indexable pages are linked, and listing
 * details stay on the listing pages themselves.
 */

const fmt = (d: Date) => d.toISOString().slice(0, 10);

async function indexablePracticeAreas() {
  const statewide = new Set((await practiceAreaHubs()).map((e) => new URL(e.loc).pathname).filter((p) => p.split("/").length === 2));
  const cats = await prisma.category.findMany({ where: { kind: { in: ["PRACTICE_AREA", "SERVICE_TYPE"] } }, orderBy: { name: "asc" }, select: { slug: true, name: true, description: true } });
  return cats.filter((c) => statewide.has(`/${c.slug}`));
}

/** Cities with the most published firms, solo attorneys and services (at least the index threshold). */
async function topCities(limit = 20) {
  const [groups, cities] = await Promise.all([
    prisma.organization.groupBy({ by: ["city"], where: { status: "PUBLISHED", entityType: { in: ["FIRM", "SOLO"] } }, _count: { _all: true } }),
    prisma.region.findMany({ where: { type: "CITY" }, select: { name: true, slug: true } }),
  ]);
  const slugOf = new Map(cities.map((c) => [c.name, c.slug]));
  return groups
    .filter((g) => g._count._all >= INDEX_THRESHOLD && slugOf.has(g.city))
    .sort((a, b) => b._count._all - a._count._all || a.city.localeCompare(b.city))
    .slice(0, limit)
    .map((g) => ({ name: g.city, slug: slugOf.get(g.city)!, count: g._count._all }));
}

const ABOUT = [
  "IdahoLegal.org is an independent, statewide directory of attorneys, law firms and legal service providers in Idaho, organized by region, county, city and practice area, with a blog of Idaho legal news and plain-language guides.",
  "Listings are built from public records and official sources, such as the Idaho State Bar's public attorney roster, providers' own websites and official business-data services. Every listing shows the sources used and the date they were last checked. The site never invents listings, ratings, reviews or credentials and does not copy content from other directories.",
  "Regular listings are sorted alphabetically. Providers can claim, correct or remove their listing from the listing page; removal requests are honored without argument. Providers can also buy a clearly labeled featured placement, and some pages show advertising. Neither changes the order of regular listings.",
];

export async function llmsTxt(): Promise<string> {
  const [areas, cities, regions, posts, listings] = await Promise.all([
    indexablePracticeAreas(),
    topCities(),
    prisma.region.findMany({ where: { type: "REGION" }, orderBy: { name: "asc" }, select: { slug: true, name: true } }),
    prisma.blogPost.findMany({ where: livePostWhere(), orderBy: { publishedAt: "desc" }, take: 15, select: { slug: true, title: true, dek: true, publishedAt: true } }),
    listingCount(),
  ]);
  return `# IdahoLegal.org

> A statewide directory of Idaho attorneys, law firms and legal service providers, organized by location (region → county → city) and by practice area, plus Idaho legal news and guides. ${listings.toLocaleString("en-US")} listings are in the search index.

${SITE_DISCLAIMER}

${ABOUT.slice(1).join("\n\n")}

## Start here
- [Home](${siteUrl("/")}): search by name, city or practice area
- [Search](${siteUrl("/search")}): full-text search of the directory
- [Lawyers](${siteUrl("/lawyers")}): statewide attorney index
- [Law firms](${siteUrl("/law-firms")}): statewide firm index
- [Legal services](${siteUrl("/legal-services")}): non-attorney services such as mediators, process servers and court reporters
- [Idaho Legal News & Guides](${siteUrl("/blog")}): articles on Idaho law, legislation and court decisions
- [Free Idaho legal tools](${siteUrl("/tools")}): calculators and forms that run in the browser
- [About](${siteUrl("/about")}) · [Contact](${siteUrl("/contact")}) · [Accessibility](${siteUrl("/accessibility")})

## URL patterns
- ${siteUrl("/lawyers/{region|county-county|city}")}: location hubs, e.g. ${siteUrl("/lawyers/ada-county")}, ${siteUrl("/lawyers/boise")}
- ${siteUrl("/{practice-area}")}: statewide practice-area hubs, e.g. ${siteUrl("/personal-injury")}
- ${siteUrl("/{practice-area}/{city|county-county}")}: practice area by location, e.g. ${siteUrl("/personal-injury/boise")}
- ${siteUrl("/listing/{slug}")}: one attorney, firm or service, with contact details, practice areas and sources
- ${siteUrl("/blog/{slug}")}: one article

## Free tools
${TOOLS.map((t) => `- [${t.name}](${siteUrl(t.path)}): ${t.teaser} Checked ${t.lastChecked}.`).join("\n")}

## Machine-readable files
- [llms-full.txt](${siteUrl("/llms-full.txt")}): full text of this site's guides and articles in Markdown
- [Sitemap index](${siteUrl("/sitemap.xml")}): every indexable page with its last-modified date
- [RSS feed](${siteUrl("/feed.xml")}): newest articles
- [Directory (JSON)](${siteUrl("/directory.json")}) and [Directory (CSV)](${siteUrl("/directory.csv")}): every indexable listing with its type, city, county, practice areas and page URL

## Regions
${regions.map((r) => `- [${r.name}](${siteUrl(`/lawyers/${r.slug}`)})`).join("\n")}

## Largest cities
${cities.map((c) => `- [Lawyers in ${c.name}](${siteUrl(`/lawyers/${c.slug}`)}): ${c.count} firms and attorneys`).join("\n")}

## Practice areas and services
${areas.map((c) => `- [${c.name}](${siteUrl(`/${c.slug}`)})`).join("\n")}

## Latest guides
${posts.map((p) => `- [${p.title}](${siteUrl(`/blog/${p.slug}`)})${p.publishedAt ? ` (${fmt(p.publishedAt)})` : ""}${p.dek ? `: ${p.dek.replace(/\s+/g, " ").trim()}` : ""}`).join("\n")}

## For legal providers
- [Featured listings](${siteUrl("/advertise")}): ${featuredOfferTerms()[0]}
- Claim, correct or remove a listing from the links on its page.

## Policies
- [Editorial policy](${siteUrl("/editorial-policy")})
- [Advertising disclosure](${siteUrl("/advertising-disclosure")})
- [Disclaimer](${siteUrl("/disclaimer")})
- [Privacy policy](${siteUrl("/privacy")})
- [Terms of use](${siteUrl("/terms")})
- [Affiliate disclaimer](${siteUrl("/affiliate-disclaimer")})
- [DMCA and copyright policy](${siteUrl("/dmca")})
`;
}

export async function llmsFullTxt(): Promise<string> {
  const [areas, posts, listings] = await Promise.all([
    indexablePracticeAreas(),
    prisma.blogPost.findMany({
      where: livePostWhere(),
      orderBy: { publishedAt: "desc" },
      select: { slug: true, title: true, dek: true, bodyMdx: true, authorName: true, publishedAt: true, updatedAt: true, sourceCitations: true, category: { select: { name: true } } },
    }),
    listingCount(),
  ]);
  const articles = posts.map((p) => {
    const sources = sourcesOf(p);
    const meta = [
      `URL: ${siteUrl(`/blog/${p.slug}`)}`,
      p.publishedAt ? `Published: ${fmt(p.publishedAt)}` : null,
      p.publishedAt && p.updatedAt.getTime() - p.publishedAt.getTime() > 864e5 ? `Updated: ${fmt(p.updatedAt)}` : null,
      p.category ? `Category: ${p.category.name}` : null,
      `Author: ${p.authorName}`,
    ].filter(Boolean);
    return `## ${p.title}

${meta.join("  \n")}

${p.dek ? `${p.dek.trim()}\n\n` : ""}${p.bodyMdx.trim()}
${sources.length ? `\n### Sources\n${sources.map((s) => `- [${s.title}](${s.url})${s.publisher ? `, ${s.publisher}` : ""}`).join("\n")}\n` : ""}`;
  });
  return `# IdahoLegal.org: full text

> The full text of IdahoLegal.org's guides and articles, for AI agents and other readers. The page map is at ${siteUrl("/llms.txt")}. Generated ${fmt(new Date())}.

${SITE_DISCLAIMER}

## About IdahoLegal.org

${ABOUT.join("\n\n")}

The directory has ${listings.toLocaleString("en-US")} listings in the search index. Each listing page (${siteUrl("/listing/{slug}")}) shows the provider's contact details, practice areas, location, county courthouse and the sources behind the listing. The full list, with page URLs, is at ${siteUrl("/directory.json")} and ${siteUrl("/directory.csv")}.

## Featured listings for legal providers

${featuredOfferTerms().map((t) => `- ${t}`).join("\n")}

How to get featured (${siteUrl("/advertise")}):
${FEATURED_STEPS.map((s, i) => `${i + 1}. ${s.name}: ${s.text}`).join("\n")}

## Practice areas and services

${areas.map((c) => `### ${c.name}\n${siteUrl(`/${c.slug}`)}${c.description ? `\n\n${c.description.trim()}` : ""}`).join("\n\n")}

# Articles

${articles.join("\n\n---\n\n")}`;
}
