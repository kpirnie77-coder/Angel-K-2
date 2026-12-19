import { siteUrl } from "@/lib/utils";

/** WebSub hubs declared in /feed.xml and pinged when an article goes live. */
export const WEBSUB_HUBS = ["https://pubsubhubbub.appspot.com/", "https://pubsubhubbub.superfeedr.com/", "https://websubhub.com/hub"];

export const feedUrl = () => siteUrl("/feed.xml");

type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

/** Tells each WebSub hub that the feed changed. Returns the hubs that accepted the ping. */
export async function pingWebSub(fetcher: Fetcher = fetch) {
  const topic = feedUrl();
  const accepted: string[] = [];
  for (const hub of WEBSUB_HUBS) {
    try {
      const r = await fetcher(hub, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ "hub.mode": "publish", "hub.url": topic, "hub.topic": topic }).toString(),
        signal: AbortSignal.timeout(10_000),
      });
      if (r.ok) accepted.push(hub);
      else console.error(`[blog] WebSub ${hub} answered ${r.status}`);
    } catch (e) {
      console.error(`[blog] WebSub ${hub} failed: ${(e as Error).message}`);
    }
  }
  return accepted;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export type FeedPost = { slug: string; title: string; dek: string | null; authorName: string; publishedAt: Date | null; updatedAt: Date; category?: { name: string } | null };

/** RSS 2.0 with atom:link self and hub links (WebSub). */
export function rssXml(posts: FeedPost[]) {
  const items = posts
    .map((p) => {
      const url = siteUrl(`/blog/${p.slug}`);
      return `<item><title>${esc(p.title)}</title><link>${esc(url)}</link><guid isPermaLink="true">${esc(url)}</guid>${p.publishedAt ? `<pubDate>${p.publishedAt.toUTCString()}</pubDate>` : ""}${p.dek ? `<description>${esc(p.dek)}</description>` : ""}<dc:creator>${esc(p.authorName)}</dc:creator>${p.category ? `<category>${esc(p.category.name)}</category>` : ""}</item>`;
    })
    .join("");
  const last = posts[0]?.publishedAt ?? new Date();
  const hubs = WEBSUB_HUBS.map((h) => `<atom:link rel="hub" href="${esc(h)}"/>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel><title>IdahoLegal.org: Idaho Legal News &amp; Guides</title><link>${esc(siteUrl("/blog"))}</link><description>Idaho-specific legal news, legislation, case law and practical guides. General information, not legal advice.</description><language>en-us</language><lastBuildDate>${last.toUTCString()}</lastBuildDate><atom:link rel="self" type="application/rss+xml" href="${esc(feedUrl())}"/>${hubs}${items}</channel></rss>`;
}
