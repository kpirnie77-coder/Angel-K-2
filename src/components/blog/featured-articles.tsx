import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { prisma } from "@/lib/db";
import { livePostWhere } from "@/lib/blog/live";
import { articleExcerpt } from "@/lib/blog/excerpt";
import { cn } from "@/lib/utils";
import { fmtDate } from "./article";

export const FEATURED_ARTICLE_COUNT = 5;

const fmtShortDate = (d: Date) => d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "America/Boise" });

/** The newest live articles, with the fields a card needs. */
export async function featuredArticles(take = FEATURED_ARTICLE_COUNT) {
  const posts = await prisma.blogPost.findMany({
    where: livePostWhere(),
    orderBy: { publishedAt: "desc" },
    take,
    select: { id: true, slug: true, title: true, dek: true, bodyMdx: true, heroImageUrl: true, publishedAt: true, readingTimeMin: true, category: { select: { name: true } } },
  });
  return posts.map(({ bodyMdx, ...p }) => ({
    ...p,
    excerpt: articleExcerpt(bodyMdx, p.dek),
    // Posts without a featured image use their generated share image.
    image: p.heroImageUrl || `/blog/${p.slug}/opengraph-image`,
  }));
}

type Card = Awaited<ReturnType<typeof featuredArticles>>[number];

/**
 * Home page "Featured articles": the five newest blog posts as cards with a
 * thumbnail, title, opening sentence or two and a link to the article.
 * The title link covers the whole card, so each card is one tab stop and one
 * link for screen readers; the thumbnail is decorative because the title sits beside it.
 */
export async function FeaturedArticles() {
  const posts = await featuredArticles();
  if (!posts.length) return null;
  const [lead, ...rest] = posts;
  return (
    <section aria-labelledby="featured-articles-heading" className="featured-articles">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <p className="text-sm font-bold uppercase tracking-wider text-primary">From News &amp; Guides</p>
          <h2 id="featured-articles-heading" className="text-2xl font-bold sm:text-3xl">
            Featured articles
          </h2>
        </div>
        <Link href="/blog" className="link inline-flex min-h-11 items-center gap-1 font-semibold">
          View all articles
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
      <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <li className="sm:col-span-2 lg:row-span-2">
          <ArticleCard post={lead} lead />
        </li>
        {rest.map((p) => (
          <li key={p.id}>
            <ArticleCard post={p} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function ArticleCard({ post, lead = false }: { post: Card; lead?: boolean }) {
  return (
    <article
      className={cn(
        "group relative flex h-full overflow-hidden rounded-lg border border-border bg-background shadow-sm transition-shadow hover:shadow-md motion-reduce:transition-none",
        lead ? "flex-col" : "flex-row sm:flex-col",
      )}
    >
      <div className={cn("relative shrink-0 overflow-hidden bg-surface", lead ? "aspect-video w-full lg:aspect-auto lg:min-h-72 lg:flex-1" : "w-28 self-stretch sm:aspect-video sm:w-full sm:self-auto")}>
        {/* eslint-disable-next-line @next/next/no-img-element -- editor-supplied 16:9 images, already sized */}
        <img
          src={post.image}
          alt=""
          width={1600}
          height={900}
          loading={lead ? "eager" : "lazy"}
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
        />
      </div>
      <div className={cn("flex min-w-0 flex-col", lead ? "flex-1 p-5 sm:p-6 lg:flex-none" : "flex-1 p-3 sm:p-4")}>
        <p className="text-sm text-muted-foreground">
          {post.category ? <span className="font-semibold text-primary">{post.category.name}</span> : null}
          {post.category && post.publishedAt ? <span aria-hidden="true"> · </span> : null}
          {post.publishedAt ? (
            <time dateTime={post.publishedAt.toISOString()} className="whitespace-nowrap">
              {lead ? fmtDate(post.publishedAt) : fmtShortDate(post.publishedAt)}
            </time>
          ) : null}
        </p>
        <h3 className={cn("mt-1 font-bold leading-snug", lead ? "text-2xl sm:text-3xl" : "text-base sm:text-lg")}>
          <Link
            href={`/blog/${post.slug}`}
            className="card-link text-foreground decoration-2 underline-offset-4 after:absolute after:inset-0 after:content-[''] group-hover:text-primary group-hover:underline"
          >
            {post.title}
          </Link>
        </h3>
        {post.excerpt ? (
          <p className={cn("mt-2", lead ? "text-lg" : "line-clamp-2 text-sm text-muted-foreground sm:line-clamp-3 sm:text-base")}>{post.excerpt}</p>
        ) : null}
        <span aria-hidden="true" className={cn("mt-auto inline-flex items-center gap-1 pt-3 font-semibold text-primary", lead ? "" : "text-sm")}>
          Read the full article
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" />
        </span>
      </div>
    </article>
  );
}
