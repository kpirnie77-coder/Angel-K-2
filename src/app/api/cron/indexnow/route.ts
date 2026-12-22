import { NextResponse } from "next/server";
import { allSitemapEntries, changedSince, submitIndexNow } from "@/lib/indexnow";
import { pingWebSub } from "@/lib/blog/feed";

/**
 * Daily (runs with purge-removals, see worker.ts): tells IndexNow about sitemap URLs changed in the
 * last 26 hours, and pings the WebSub hubs when an article changed. ?hours=N widens the window;
 * ?all=1 sends every sitemap URL (first submission).
 */
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!process.env.INDEXNOW_KEY) return NextResponse.json({ skipped: "INDEXNOW_KEY not set" });
  const q = new URL(req.url).searchParams;
  const hours = Math.min(Math.max(Number(q.get("hours")) || 26, 1), 24 * 365);
  const since = q.get("all") === "1" ? null : new Date(Date.now() - hours * 3600_000);
  let step = "reading sitemap entries";
  try {
    const urls = changedSince(await allSitemapEntries(), since);
    step = `submitting ${urls.length} URLs to IndexNow`;
    const submitted = await submitIndexNow(urls);
    // New or changed articles: tell the WebSub hubs that /feed.xml changed (backs up the publish-time ping).
    step = "pinging WebSub hubs";
    const websub = urls.some((u) => new URL(u).pathname.startsWith("/blog/")) ? await pingWebSub() : [];
    return NextResponse.json({ since, submitted, websub });
  } catch (e) {
    // Log the reason: an unhandled throw here only shows a bare stack trace in Workers Logs.
    const error = `${step}: ${(e as Error).message}`;
    console.error(`[indexnow] ${error}`);
    return NextResponse.json({ error }, { status: 502 });
  }
}
