import { listingCount, LISTINGS_PER_SITEMAP, sitemapIndex } from "@/lib/sitemap";
import { siteUrl } from "@/lib/utils";

export const revalidate = 3600;

export async function GET() {
  const chunks = Math.max(1, Math.ceil((await listingCount()) / LISTINGS_PER_SITEMAP));
  return sitemapIndex([
    { loc: siteUrl("/sitemap-pages.xml") },
    { loc: siteUrl("/sitemap-cities.xml") },
    { loc: siteUrl("/sitemap-practice-areas.xml") },
    ...Array.from({ length: chunks }, (_, i) => ({ loc: siteUrl(`/sitemap-listings/${i + 1}.xml`) })),
    { loc: siteUrl("/sitemap-blog.xml") },
  ]);
}
