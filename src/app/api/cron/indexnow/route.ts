import { NextResponse } from "next/server";
import { allSitemapEntries, changedSince, submitIndexNow } from "@/lib/indexnow";

/**
 * Daily (runs with purge-removals, see worker.ts): tells IndexNow about sitemap URLs changed in the
 * last 26 hours. ?hours=N widens the window; ?all=1 sends every sitemap URL (first submission).
 */
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!process.env.INDEXNOW_KEY) return NextResponse.json({ skipped: "INDEXNOW_KEY not set" });
  const q = new URL(req.url).searchParams;
  const hours = Math.min(Math.max(Number(q.get("hours")) || 26, 1), 24 * 365);
  const since = q.get("all") === "1" ? null : new Date(Date.now() - hours * 3600_000);
  const urls = changedSince(await allSitemapEntries(), since);
  const submitted = await submitIndexNow(urls);
  return NextResponse.json({ since, submitted });
}
