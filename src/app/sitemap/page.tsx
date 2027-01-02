import Link from "next/link";
import { StaticPage } from "@/components/static-page";
import { prisma } from "@/lib/db";
import { pageMetadata } from "@/lib/seo";
import { TOOLS } from "@/data/tools";

export const metadata = pageMetadata({ title: "Site Map", description: "Every region, county, city and practice area in the IdahoLegal.org directory, plus our policies and provider pages, on one page.", path: "/sitemap" });
export const revalidate = 3600;

export default async function Page() {
  const [regions, cats] = await Promise.all([
    prisma.region.findMany({ where: { type: "REGION" }, orderBy: { name: "asc" }, include: { children: { orderBy: { name: "asc" }, include: { children: { orderBy: { name: "asc" } } } } } }),
    prisma.category.findMany({ where: { kind: { in: ["PRACTICE_AREA", "SERVICE_TYPE"] } }, orderBy: { name: "asc" } }),
  ]);
  return (
    <StaticPage title="Site map" path="/sitemap">
      <h2>Lawyers by location</h2>
      {regions.map((r) => (
        <section key={r.id} aria-labelledby={`r-${r.slug}`}>
          <h3 id={`r-${r.slug}`} className="mt-4 text-xl font-bold"><Link href={`/lawyers/${r.slug}`}>{r.name}</Link></h3>
          <ul>
            {r.children.map((c) => (
              <li key={c.id}>
                <Link href={`/lawyers/${c.slug}`}>{c.name}</Link>:{" "}
                {c.children.map((city, i) => (
                  <span key={city.id}>{i > 0 ? ", " : ""}<Link href={`/lawyers/${city.slug}`}>{city.name}</Link></span>
                ))}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <h2>Practice areas and services</h2>
      <ul>{cats.map((c) => <li key={c.id}><Link href={`/${c.slug}`}>{c.name}</Link></li>)}</ul>
      <h2>Free legal tools</h2>
      <ul>{[{ path: "/tools", name: "All free legal tools" }, ...TOOLS].map((t) => <li key={t.path}><Link href={t.path}>{t.name}</Link></li>)}</ul>
      <h2>About and policies</h2>
      <ul>
        {[["/about", "About"], ["/advertise", "Featured listings"], ["/editorial-policy", "Editorial policy"], ["/advertising-disclosure", "Advertising disclosure"], ["/disclaimer", "Disclaimer"], ["/privacy", "Privacy"], ["/terms", "Terms of use"], ["/dmca", "DMCA and copyright"], ["/affiliate-disclaimer", "Affiliate disclaimer"], ["/accessibility", "Accessibility"], ["/contact", "Contact"]].map(([h, l]) => <li key={h}><Link href={h}>{l}</Link></li>)}
      </ul>
    </StaticPage>
  );
}
