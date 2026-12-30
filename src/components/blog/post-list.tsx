import Link from "next/link";
import type { BlogPost, Category } from "@prisma/client";
import { BLOG_CATEGORIES } from "@/data/taxonomy";
import { fmtDate } from "./article";

export function PostList({ posts, headingLevel = 2 }: { posts: (BlogPost & { category: Category | null })[]; headingLevel?: 2 | 3 }) {
  const H = headingLevel === 2 ? "h2" : "h3";
  return (
    <ul className="space-y-8">
      {posts.map((p) => (
        <li key={p.id}>
          <article>
            <H className="text-xl font-bold">
              <Link href={`/blog/${p.slug}`} className="link">
                {p.title}
              </Link>
            </H>
            <p className="mt-1 text-base text-muted-foreground">
              {p.publishedAt ? <time dateTime={p.publishedAt.toISOString()}>{fmtDate(p.publishedAt)}</time> : null}
              {p.category ? ` · ${p.category.name}` : ""}
              {p.readingTimeMin ? ` · ${p.readingTimeMin} min read` : ""}
            </p>
            {p.dek ? <p className="mt-2 text-lg">{p.dek}</p> : null}
          </article>
        </li>
      ))}
    </ul>
  );
}

export function CategoryNav({ current }: { current?: string }) {
  return (
    <nav aria-label="News & Guides categories" className="mt-6">
      <ul className="flex flex-wrap gap-2">
        <li>
          <Link href="/blog" aria-current={!current ? "page" : undefined} className="inline-flex min-h-11 items-center rounded-md border-2 border-input-border px-3 font-semibold aria-[current=page]:border-primary aria-[current=page]:bg-surface">
            All articles
          </Link>
        </li>
        {BLOG_CATEGORIES.map((c) => (
          <li key={c.slug}>
            <Link href={`/blog/${c.slug}`} aria-current={current === c.slug ? "page" : undefined} className="inline-flex min-h-11 items-center rounded-md border-2 border-input-border px-3 font-semibold aria-[current=page]:border-primary aria-[current=page]:bg-surface">
              {c.name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
