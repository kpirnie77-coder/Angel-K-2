import type { PrismaClient } from "@prisma/client";
import { configuredFeeds, SEASONAL_ANGLES, type TopicFeed } from "@/data/blog-sources";
import { politeFetch, type Fetcher } from "@/lib/enrich/http";

/**
 * Topic finder: reads public RSS/Atom feeds (robots.txt respected, identified
 * user agent) and adds each new item as a SUGGESTED topic. Only the headline
 * and link are stored. Seasonal angles are added once per month.
 */

export type FeedItem = { title: string; url: string; published: Date | null };

const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

const tag = (xml: string, name: string) => xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"))?.[1];

export function parseFeed(xml: string): FeedItem[] {
  const blocks = [...xml.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)].map((m) => m[2]);
  return blocks
    .map((b) => {
      const title = decode(tag(b, "title") ?? "");
      const link = tag(b, "link") ?? b.match(/<link[^>]*href="([^"]+)"/i)?.[1] ?? "";
      const date = tag(b, "pubDate") ?? tag(b, "published") ?? tag(b, "updated") ?? tag(b, "dc:date");
      const d = date ? new Date(decode(date)) : null;
      return { title, url: decode(link), published: d && !Number.isNaN(d.getTime()) ? d : null };
    })
    .filter((i) => i.title && /^https:\/\//.test(i.url));
}

/** Whether a feed item may become a topic (the feed's `exclude` pattern drops non-topics). */
export const keepItem = (feed: Pick<TopicFeed, "exclude">, title: string) => !feed.exclude?.test(title);

function guessCategory(title: string, fallback: string) {
  if (/\b(bill|legislat|lawmaker|senate|house|statute|rule change|governor signs)/i.test(title)) return "legislation-rule-changes";
  if (/\b(v\.|court|opinion|ruling|appeal)/i.test(title)) return fallback === "in-the-news" ? "in-the-news" : "idaho-case-law";
  return fallback;
}

export async function findTopics(db: PrismaClient, opts: { fetcher?: Fetcher; now?: Date; maxAgeDays?: number; minDelayMs?: number } = {}) {
  const now = opts.now ?? new Date();
  const cutoff = new Date(now.getTime() - (opts.maxAgeDays ?? 21) * 864e5);
  const result = { added: 0, feeds: [] as { name: string; status: string }[] };

  const add = async (t: { title: string; sourceUrl: string; sourceName: string; category: string; priority?: number }) => {
    if (await db.blogTopic.findUnique({ where: { sourceUrl: t.sourceUrl }, select: { id: true } })) return;
    await db.blogTopic.create({ data: { title: t.title.slice(0, 200), sourceUrl: t.sourceUrl, sourceName: t.sourceName, category: t.category, status: "SUGGESTED", priority: t.priority ?? 0 } });
    result.added++;
  };

  for (const feed of configuredFeeds()) {
    try {
      const r = await politeFetch(feed.url, { fetcher: opts.fetcher, minDelayMs: opts.minDelayMs, accept: "application/rss+xml, application/atom+xml, application/xml, text/xml" });
      if (!r.ok) {
        result.feeds.push({ name: feed.name, status: r.reason });
        continue;
      }
      const items = parseFeed(r.text)
        .filter((i) => (!i.published || i.published >= cutoff) && keepItem(feed, i.title))
        .slice(0, 10);
      for (const i of items) await add({ title: i.title, sourceUrl: i.url, sourceName: feed.name, category: guessCategory(i.title, feed.category) });
      result.feeds.push({ name: feed.name, status: `${items.length} recent item${items.length === 1 ? "" : "s"}` });
    } catch (e) {
      result.feeds.push({ name: feed.name, status: `failed: ${(e as Error).message}` });
    }
  }

  // Seasonal angles get a stable per-month key so they're suggested once a year.
  const month = now.getUTCMonth() + 1;
  for (const [i, a] of (SEASONAL_ANGLES[month] ?? []).entries()) {
    await add({ title: a.title, sourceUrl: `seasonal:${now.getUTCFullYear()}-${month}-${i}`, sourceName: "Seasonal angle", category: a.category, priority: -1 });
  }
  return result;
}

/** QUEUED topics first (highest priority, oldest first), then the newest suggestion. */
export async function nextTopic(db: PrismaClient) {
  return (
    (await db.blogTopic.findFirst({ where: { status: "QUEUED" }, orderBy: [{ priority: "desc" }, { createdAt: "asc" }] })) ??
    (await db.blogTopic.findFirst({ where: { status: "SUGGESTED" }, orderBy: [{ priority: "desc" }, { createdAt: "desc" }] }))
  );
}
