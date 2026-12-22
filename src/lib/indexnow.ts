import { blogEntries, listingChunk, listingCount, LISTINGS_PER_SITEMAP, locationHubs, practiceAreaHubs, staticPages, type SitemapEntry } from "@/lib/sitemap";
import { siteUrl } from "@/lib/utils";

type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

/** Every URL in the sitemaps, with its lastmod. */
export async function allSitemapEntries(): Promise<SitemapEntry[]> {
  const chunks = Math.max(1, Math.ceil((await listingCount()) / LISTINGS_PER_SITEMAP));
  const listings = (await Promise.all(Array.from({ length: chunks }, (_, i) => listingChunk(i + 1)))).flat();
  return [...staticPages(), ...(await locationHubs()), ...(await practiceAreaHubs()), ...listings, ...(await blogEntries())];
}

/** Sitemap URLs whose lastmod is at or after `since` (all of them when `since` is null). */
export function changedSince(entries: SitemapEntry[], since: Date | null) {
  return [...new Set(entries.filter((e) => !since || (e.lastmod && e.lastmod >= since)).map((e) => e.loc))];
}

/**
 * Sends URLs to IndexNow (Bing, Yandex, Seznam, Naver, Yep) in batches of 10,000.
 * Needs INDEXNOW_KEY, with the same key in public/<key>.txt. Returns the number of URLs accepted.
 */
export async function submitIndexNow(urls: string[], fetcher: Fetcher = fetch) {
  const key = process.env.INDEXNOW_KEY;
  if (!key || !urls.length) return 0;
  const host = new URL(siteUrl("/")).host;
  let sent = 0;
  for (let i = 0; i < urls.length; i += 10_000) {
    const urlList = urls.slice(i, i + 10_000);
    const r = await fetcher("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host, key, keyLocation: siteUrl(`/${key}.txt`), urlList }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!(r.ok || r.status === 202)) throw new Error(`IndexNow answered ${r.status} ${(await r.text().catch(() => "")).slice(0, 200)}`.trim());
    sent += urlList.length;
  }
  return sent;
}
