import { listingCount, LISTINGS_PER_SITEMAP, sitemapIndex, sitemapLastmods } from "@/lib/sitemap";
import { siteUrl } from "@/lib/utils";

export const revalidate = 3600;

export async function GET() {
  const [count, mod] = await Promise.all([listingCount(), sitemapLastmods()]);
  const chunks = Math.max(1, Math.ceil(count / LISTINGS_PER_SITEMAP));
  return sitemapIndex([
    { loc: siteUrl("/sitemap-pages.xml"), lastmod: mod.pages },
    { loc: siteUrl("/sitemap-cities.xml"), lastmod: mod.hubs },
    { loc: siteUrl("/sitemap-practice-areas.xml"), lastmod: mod.hubs },
    ...Array.from({ length: chunks }, (_, i) => ({ loc: siteUrl(`/sitemap-listings/${i + 1}.xml`), lastmod: mod.listings })),
    { loc: siteUrl("/sitemap-blog.xml"), lastmod: mod.blog },
  ]);
}
