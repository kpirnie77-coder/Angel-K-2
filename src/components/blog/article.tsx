import Link from "next/link";
import type { BlogPost, Category } from "@prisma/client";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { JsonLd } from "@/components/json-ld";
import { BLOG_DISCLAIMER } from "@/data/disclaimers";
import { AUTHOR_NAME, sourcesOf } from "@/lib/blog/posts";
import { youtubeId } from "@/lib/blog/validate";
import { BLOG_VIDEOS } from "@/data/blog-videos";
import { SITE_NAME } from "@/lib/seo";
import { siteUrl } from "@/lib/utils";
import { Markdown } from "./markdown";
import { AdSlot } from "@/components/ads/ad-slot";
import { flags } from "@/lib/flags";
import { NewsletterSignup } from "@/components/newsletter/signup";
import { newsletterEnabled } from "@/lib/newsletter";
import { ShareButtons } from "./share-buttons";
import { faqFromMarkdown, faqPageJsonLd } from "@/lib/blog/faq";
import { blogImageAlt } from "@/data/blog-image-alt";

export const fmtDate = (d: Date) => d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "America/Boise" });

/** The public article. Also used for the admin preview (`preview`), which skips JSON-LD and breadcrumbs. */
export function BlogArticle({ post, preview = false }: { post: BlogPost & { category: Category | null }; preview?: boolean }) {
  const sources = sourcesOf(post);
  const catSlug = post.category?.slug.replace(/^blog-/, "");
  const path = `/blog/${post.slug}`;
  const disclaimer = post.aiAssisted ? BLOG_DISCLAIMER.paragraphs : BLOG_DISCLAIMER.paragraphs.filter((p) => !/AI tools/.test(p));
  const crumbs = [
    { name: "Home", href: "/" },
    { name: "Idaho Legal News & Guides", href: "/blog" },
    ...(post.category && catSlug ? [{ name: post.category.name, href: `/blog/${catSlug}` }] : []),
    { name: post.title, href: path },
  ];
  const faqs = faqFromMarkdown(post.bodyMdx);
  // YouTube links on a line of their own become embeds; describe the ones we have details for.
  const videoIds = [...new Set(post.bodyMdx.split("\n").map((l) => l.trim().match(/^(?:\[[^\]]*\]\((\S+)\)|(https?:\/\/\S+))$/)).map((m) => (m ? youtubeId(m[1] ?? m[2] ?? "") : null)).filter((id): id is string => Boolean(id && BLOG_VIDEOS[id])))];
  const published = post.publishedAt ?? post.createdAt;
  const updated = post.updatedAt > published && post.updatedAt.getTime() - published.getTime() > 864e5 ? post.updatedAt : null;
  return (
    <article className="mx-auto max-w-3xl px-4 py-6">
      {preview ? null : (
        <>
          <Breadcrumbs items={crumbs} />
          <JsonLd
            data={[
              {
                "@context": "https://schema.org",
                "@type": "Article",
                headline: post.title,
                description: post.seoDescription ?? post.dek ?? undefined,
                datePublished: published.toISOString(),
                dateModified: (updated ?? published).toISOString(),
                mainEntityOfPage: siteUrl(path),
                image: post.heroImageUrl
                  ? {
                      "@type": "ImageObject",
                      url: post.heroImageUrl.startsWith("/") ? siteUrl(post.heroImageUrl) : post.heroImageUrl,
                      ...(blogImageAlt(post.heroImageUrl) ? { caption: blogImageAlt(post.heroImageUrl) } : {}),
                    }
                  : siteUrl(`${path}/opengraph-image`),
                articleSection: post.category?.name,
                author: post.authorName === AUTHOR_NAME ? { "@type": "Organization", name: post.authorName, url: siteUrl("/editorial-policy") } : { "@type": "Person", name: post.authorName },
                publisher: { "@type": "Organization", name: SITE_NAME, url: siteUrl("/") },
                ...(post.reviewerName ? { reviewedBy: { "@type": "Person", name: post.reviewerName, ...(post.reviewerTitle ? { jobTitle: post.reviewerTitle } : {}) } } : {}),
                citation: sources.map((s) => ({ "@type": "CreativeWork", name: s.title, url: s.url })),
                isAccessibleForFree: true,
              },
              {
                "@context": "https://schema.org",
                "@type": "WebPage",
                url: siteUrl(path),
                name: post.title,
                ...(post.reviewerName ? { reviewedBy: { "@type": "Person", name: post.reviewerName }, lastReviewed: (post.reviewedAt ?? published).toISOString().slice(0, 10) } : {}),
              },
              ...(faqs.length >= 2 ? [faqPageJsonLd(faqs)] : []),
              ...videoIds.map((id) => ({
                "@context": "https://schema.org",
                "@type": "VideoObject",
                name: BLOG_VIDEOS[id].name,
                description: BLOG_VIDEOS[id].description,
                thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
                uploadDate: BLOG_VIDEOS[id].uploadDate,
                ...(BLOG_VIDEOS[id].duration ? { duration: BLOG_VIDEOS[id].duration } : {}),
                contentUrl: `https://www.youtube.com/watch?v=${id}`,
                embedUrl: `https://www.youtube.com/embed/${id}`,
              })),
            ]}
          />
        </>
      )}
      <header className="mt-4">
        {post.category && catSlug ? (
          <p className="text-base font-semibold">
            {preview ? post.category.name : <Link href={`/blog/${catSlug}`} className="link">{post.category.name}</Link>}
          </p>
        ) : null}
        {preview ? <p className="mt-1 text-3xl font-bold tracking-tight">{post.title}</p> : <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">{post.title}</h1>}
        {post.dek ? <p className="mt-3 text-xl text-muted-foreground">{post.dek}</p> : null}
        <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-base">
          <div className="flex gap-1">
            <dt>Published</dt>
            <dd>
              <time dateTime={published.toISOString()}>{fmtDate(published)}</time>
            </dd>
          </div>
          {updated ? (
            <div className="flex gap-1">
              <dt>Updated</dt>
              <dd>
                <time dateTime={updated.toISOString()}>{fmtDate(updated)}</time>
              </dd>
            </div>
          ) : null}
          {post.readingTimeMin ? (
            <div className="flex gap-1">
              <dt className="sr-only">Reading time</dt>
              <dd>{post.readingTimeMin} min read</dd>
            </div>
          ) : null}
          <div className="flex gap-1">
            <dt>By</dt>
            <dd>{post.authorName}</dd>
          </div>
          {post.reviewerName ? (
            <div className="flex gap-1">
              <dt>Reviewed by</dt>
              <dd>
                {post.reviewerName}
                {post.reviewerTitle ? `, ${post.reviewerTitle}` : ""}
              </dd>
            </div>
          ) : null}
        </dl>
        {post.aiAssisted ? <p className="mt-2 text-base text-muted-foreground">Drafted with AI assistance and reviewed by a person before publication.</p> : null}
        {preview ? null : <ShareButtons url={siteUrl(path)} title={post.title} summary={post.dek ?? post.seoDescription} />}
      </header>
      {post.heroImageUrl ? (
        <figure className="mt-6">
          {/* eslint-disable-next-line @next/next/no-img-element -- editor-supplied image, already sized */}
          <img src={post.heroImageUrl} alt={blogImageAlt(post.heroImageUrl)} width={1344} height={756} className="aspect-video w-full rounded-lg object-cover" fetchPriority="high" />
        </figure>
      ) : null}

      <div className="mt-8">
        <Markdown source={post.bodyMdx} />
      </div>
      {!preview && flags.adsEnabled() ? <AdSlot variant="in-article" /> : null}

      {sources.length ? (
        <section aria-labelledby="sources-h" className="mt-10">
          <h2 id="sources-h" className="text-2xl font-bold">
            Sources
          </h2>
          <ol className="prose-link mt-3 list-decimal space-y-2 pl-6 text-base">
            {sources.map((s) => (
              <li key={s.url}>
                <a href={s.url} rel="noopener">
                  {s.title}
                  <span className="sr-only"> (external site)</span>
                </a>
                {s.publisher ? `, ${s.publisher}` : ""}
                {s.retrievedAt ? <span className="text-muted-foreground"> (retrieved {fmtDate(new Date(s.retrievedAt))})</span> : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <aside aria-labelledby="about-article-h" className="mt-10 rounded-lg border-2 border-border p-5 text-base">
        <h2 id="about-article-h" className="text-xl font-bold">
          {BLOG_DISCLAIMER.heading}
        </h2>
        {disclaimer.map((p) => (
          <p key={p} className="mt-2">
            {p}
          </p>
        ))}
        <p className="prose-link mt-2">
          <Link href="/editorial-policy">Read our editorial policy</Link> or <Link href="/lawyers">find an Idaho lawyer</Link>.
        </p>
      </aside>
      {!preview && newsletterEnabled() ? <NewsletterSignup source={path} /> : null}
    </article>
  );
}
