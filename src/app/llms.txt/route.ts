import { prisma } from "@/lib/db";
import { siteUrl } from "@/lib/utils";
import { SITE_DISCLAIMER } from "@/data/disclaimers";

export const revalidate = 86400;

export async function GET() {
  const cats = await prisma.category.findMany({ where: { kind: { in: ["PRACTICE_AREA", "SERVICE_TYPE"] } }, orderBy: { name: "asc" }, select: { slug: true, name: true } });
  const regions = await prisma.region.findMany({ where: { type: "REGION" }, orderBy: { name: "asc" }, select: { slug: true, name: true } });
  const body = `# IdahoLegal.org

> A statewide directory of Idaho attorneys, law firms and legal service providers, organized by location (region → county → city) and by practice area.

${SITE_DISCLAIMER}

Every listing cites its sources (name, URL, retrieval date). Featured listings are paid, labeled "Featured", and never affect organic order. Third-party ratings are not shown until official integrations are live.

## URL structure
- ${siteUrl("/lawyers")}: statewide attorney index
- ${siteUrl("/lawyers/{region|county-county|city}")}: location hubs, e.g. ${siteUrl("/lawyers/ada-county")}, ${siteUrl("/lawyers/boise")}
- ${siteUrl("/{practice-area}")}: statewide practice-area hubs, e.g. ${siteUrl("/personal-injury")}
- ${siteUrl("/{practice-area}/{city|county-county}")}: practice area by location
- ${siteUrl("/listing/{slug}")}: individual attorney, firm or service profile
- ${siteUrl("/blog")}: Idaho legal news and guides (human-reviewed)
- ${siteUrl("/sitemap.xml")}: sitemap index

## Regions
${regions.map((r) => `- [${r.name}](${siteUrl(`/lawyers/${r.slug}`)})`).join("\n")}

## Practice areas and services
${cats.map((c) => `- [${c.name}](${siteUrl(`/${c.slug}`)})`).join("\n")}

## Policies
- [Editorial policy](${siteUrl("/editorial-policy")})
- [Advertising disclosure](${siteUrl("/advertising-disclosure")})
- [Affiliate disclaimer](${siteUrl("/affiliate-disclaimer")})
- [DMCA and copyright policy](${siteUrl("/dmca")})
- [Disclaimer](${siteUrl("/disclaimer")})
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
