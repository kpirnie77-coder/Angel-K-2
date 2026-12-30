import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { pageMetadata } from "@/lib/seo";
import { siteUrl } from "@/lib/utils";
import { INDEX_THRESHOLD } from "@/lib/flags";
import { livePostWhere } from "@/lib/blog/live";
import { BLOG_CATEGORIES } from "@/data/taxonomy";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Pagination } from "@/components/pagination";
import { BlogArticle } from "@/components/blog/article";
import { CategoryNav, PostList } from "@/components/blog/post-list";

/** One segment serves both /blog/[category] and /blog/[slug]: post slugs never reuse a category slug. */
export const revalidate = 600;
const PER_PAGE = 15;
const pageOf = (p?: string) => Math.max(1, Number.parseInt(p ?? "1", 10) || 1);

async function findPost(slug: string) {
  return prisma.blogPost.findFirst({ where: { slug, ...livePostWhere() }, include: { category: true } });
}

export async function generateMetadata({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string }> }) {
  const { slug } = await params;
  const cat = BLOG_CATEGORIES.find((c) => c.slug === slug);
  if (cat) {
    const page = pageOf((await searchParams).page);
    const count = await prisma.blogPost.count({ where: { ...livePostWhere(), category: { slug: `blog-${slug}` } } });
    return pageMetadata({
      title: `${cat.name}${page > 1 ? `, page ${page}` : ""} | Idaho Legal News & Guides`,
      description: `${cat.name}: Idaho-specific legal articles from IdahoLegal.org, each reviewed by a person before publication. General information, not legal advice.`,
      path: page > 1 ? `/blog/${slug}?page=${page}` : `/blog/${slug}`,
      index: count >= INDEX_THRESHOLD,
    });
  }
  const post = await findPost(slug);
  if (!post) return {};
  const meta = pageMetadata({ title: post.seoTitle ?? post.title, description: post.seoDescription ?? post.dek ?? post.title, path: `/blog/${slug}`, ogType: "article" });
  return {
    ...meta,
    openGraph: {
      ...meta.openGraph,
      type: "article" as const,
      // The article's share card: its featured photo with the title, or a title card.
      images: [{ url: siteUrl(`/blog/${slug}/opengraph-image`), width: 1200, height: 630, alt: post.title }], publishedTime: post.publishedAt?.toISOString(), modifiedTime: post.updatedAt.toISOString(), section: post.category?.name },
    // The article's own share card (its featured photo or a title card), not the site logo.
    twitter: { ...meta.twitter, images: [siteUrl(`/blog/${slug}/opengraph-image`)] },
  };
}

export default async function BlogSlug({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string }> }) {
  const { slug } = await params;
  const cat = BLOG_CATEGORIES.find((c) => c.slug === slug);
  if (cat) {
    const page = pageOf((await searchParams).page);
    const where = { ...livePostWhere(), category: { slug: `blog-${slug}` } };
    const [posts, count] = await Promise.all([
      prisma.blogPost.findMany({ where, orderBy: { publishedAt: "desc" }, skip: (page - 1) * PER_PAGE, take: PER_PAGE, include: { category: true } }),
      prisma.blogPost.count({ where }),
    ]);
    return (
      <div className="mx-auto max-w-3xl px-4 py-6">
        <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "Idaho Legal News & Guides", href: "/blog" }, { name: cat.name, href: `/blog/${slug}` }]} />
        <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">{cat.name}</h1>
        <CategoryNav current={slug} />
        <div className="mt-8">{posts.length ? <PostList posts={posts} /> : <p className="text-lg">No articles in this category yet.</p>}</div>
        <Pagination page={page} pages={Math.ceil(count / PER_PAGE)} href={(p) => (p > 1 ? `/blog/${slug}?page=${p}` : `/blog/${slug}`)} />
      </div>
    );
  }
  const post = await findPost(slug);
  if (!post) notFound();
  return <BlogArticle post={post} />;
}
