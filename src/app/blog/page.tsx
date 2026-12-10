import Link from "next/link";
import { prisma } from "@/lib/db";
import { pageMetadata } from "@/lib/seo";
import { StaticPage } from "@/components/static-page";

export const revalidate = 600;

export async function generateMetadata() {
  const count = await prisma.blogPost.count({ where: { status: "PUBLISHED" } });
  return pageMetadata({ title: "Idaho Legal News & Guides", description: "Idaho-specific legal news, legislation and rule changes, case law and practical guides, reviewed by a person before publication. General information, not legal advice.", path: "/blog", index: count > 0 });
}

export default async function BlogIndex() {
  const posts = await prisma.blogPost.findMany({ where: { status: "PUBLISHED", publishedAt: { lte: new Date() } }, orderBy: { publishedAt: "desc" }, take: 30, include: { category: true } });
  return (
    <StaticPage title="Idaho legal news and guides" path="/blog">
      {posts.length ? (
        <ul className="space-y-6">
          {posts.map((p) => (
            <li key={p.id} className="list-none">
              <article>
                <h2 className="!mt-0 text-xl font-bold"><Link href={`/blog/${p.slug}`}>{p.title}</Link></h2>
                <p className="text-base text-muted-foreground">{p.publishedAt?.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}{p.category ? ` · ${p.category.name}` : ""}</p>
                {p.dek ? <p className="text-base">{p.dek}</p> : null}
              </article>
            </li>
          ))}
        </ul>
      ) : (
        <p>Our first articles are being written and reviewed. Every article is checked by a person, and articles about legislation and case law by an Idaho-licensed attorney, before publication.</p>
      )}
      {/* TODO(PHASE-4): /blog/[category], /blog/[slug] with MDX rendering, Article JSON-LD and the review gate. */}
    </StaticPage>
  );
}
