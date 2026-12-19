import { prisma } from "@/lib/db";
import { livePostWhere } from "@/lib/blog/live";
import { rssXml, WEBSUB_HUBS, feedUrl } from "@/lib/blog/feed";

export const dynamic = "force-dynamic";

/** Blog RSS feed with WebSub hub links. */
export async function GET() {
  const posts = await prisma.blogPost.findMany({
    where: livePostWhere(),
    select: { slug: true, title: true, dek: true, authorName: true, publishedAt: true, updatedAt: true, category: { select: { name: true } } },
    orderBy: { publishedAt: "desc" },
    take: 30,
  });
  const link = [`<${feedUrl()}>; rel="self"`, ...WEBSUB_HUBS.map((h) => `<${h}>; rel="hub"`)].join(", ");
  return new Response(rssXml(posts), { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=300", Link: link } });
}
