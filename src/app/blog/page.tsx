import { prisma } from "@/lib/db";
import { pageMetadata } from "@/lib/seo";
import { livePostWhere } from "@/lib/blog/live";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Pagination } from "@/components/pagination";
import { CategoryNav, PostList } from "@/components/blog/post-list";
import { NewsletterLinkPanel } from "@/components/newsletter/link-panel";
import { NewsletterSignup } from "@/components/newsletter/signup";
import { newsletterEnabled } from "@/lib/newsletter";

export const revalidate = 600;
const PER_PAGE = 15;

const pageOf = (p?: string) => Math.max(1, Number.parseInt(p ?? "1", 10) || 1);

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const page = pageOf((await searchParams).page);
  const count = await prisma.blogPost.count({ where: livePostWhere() });
  return pageMetadata({
    title: page > 1 ? `Idaho Legal News & Guides, page ${page}` : "Idaho Legal News & Guides",
    description: "Idaho-specific legal news, legislation and rule changes, case law and practical guides, reviewed by a person before publication. General information, not legal advice.",
    path: page > 1 ? `/blog?page=${page}` : "/blog",
    index: count > 0,
  });
}

export default async function BlogIndex({ searchParams }: { searchParams: Promise<{ page?: string; newsletter?: string; token?: string }> }) {
  const sp = await searchParams;
  const page = pageOf(sp.page);
  const where = livePostWhere();
  const [posts, count] = await Promise.all([
    prisma.blogPost.findMany({ where, orderBy: { publishedAt: "desc" }, skip: (page - 1) * PER_PAGE, take: PER_PAGE, include: { category: true } }),
    prisma.blogPost.count({ where }),
  ]);
  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "Idaho Legal News & Guides", href: "/blog" }]} />
      <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">Idaho Legal News &amp; Guides</h1>
      <p className="mt-3 text-lg">Plain-language guides and news on Idaho laws, court rulings and your legal rights.</p>
      <p className="mt-2 text-muted-foreground">General information about Idaho law, reviewed by a person before publication. Every article is written to inform and bring value to Idaho residents. Nothing here is legal advice.</p>
      <NewsletterLinkPanel kind={sp.newsletter} token={sp.token} />
      <CategoryNav />
      <div className="mt-8">
        {posts.length ? (
          <PostList posts={posts} />
        ) : (
          <p className="text-lg">Our first articles are being written. Every article is written to inform and bring value to Idaho residents.</p>
        )}
      </div>
      <Pagination page={page} pages={Math.ceil(count / PER_PAGE)} href={(p) => (p > 1 ? `/blog?page=${p}` : "/blog")} />
      {newsletterEnabled() ? <NewsletterSignup source="/blog" /> : null}
    </div>
  );
}
