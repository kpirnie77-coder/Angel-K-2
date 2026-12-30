import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { livePostWhere } from "@/lib/blog/live";

/**
 * Published blog guides related to a listing: posts that name the listing itself
 * (relatedListingIds), then posts that link to one of its practice-area hubs (/<area> or
 * /<area>/<place>). Nothing is shown when no post matches.
 */
export async function RelatedGuides({ listingIds, categorySlugs, limit = 3 }: { listingIds: string[]; categorySlugs: string[]; limit?: number }) {
  const hubLinks: Prisma.BlogPostWhereInput[] = categorySlugs.flatMap((slug) => [{ bodyMdx: { contains: `/${slug})` } }, { bodyMdx: { contains: `/${slug}/` } }]);
  const or: Prisma.BlogPostWhereInput[] = [...(listingIds.length ? [{ relatedListingIds: { hasSome: listingIds } }] : []), ...hubLinks];
  if (!or.length) return null;
  const posts = await prisma.blogPost.findMany({
    where: { AND: [livePostWhere(), { OR: or }] },
    select: { slug: true, title: true, dek: true, publishedAt: true, relatedListingIds: true },
    orderBy: { publishedAt: "desc" },
    take: 12,
  });
  if (!posts.length) return null;
  // Posts about this listing first, then the newest guides for its practice areas.
  const ranked = [...posts].sort((a, b) => Number(b.relatedListingIds.some((id) => listingIds.includes(id))) - Number(a.relatedListingIds.some((id) => listingIds.includes(id)))).slice(0, limit);
  return (
    <section aria-labelledby="guides-heading">
      <h2 id="guides-heading" className="text-xl font-bold">
        Related Idaho legal guides
      </h2>
      <ul className="mt-2 space-y-3">
        {ranked.map((p) => (
          <li key={p.slug}>
            <Link href={`/blog/${p.slug}`} className="link font-semibold">
              {p.title}
            </Link>
            {p.publishedAt ? (
              <span className="block text-sm text-muted-foreground">{p.publishedAt.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</span>
            ) : null}
            {p.dek ? <p className="mt-1 text-sm">{p.dek}</p> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
