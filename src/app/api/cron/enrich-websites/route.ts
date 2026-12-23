import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { enrichStaleWebsites } from "@/lib/enrich/firm-website";
import { autoLogoBatch } from "@/lib/images/auto-logo";

export const maxDuration = 300;

/** Daily: read up to 25 firm websites not read in 90 days, politely, then pull logos for up to 15 websites. */
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const enrich = await enrichStaleWebsites(prisma, { limit: 25 });
  const logos = await autoLogoBatch(prisma, { limit: 15 }).catch((e: Error) => ({ error: e.message }));
  return NextResponse.json({ enrich, logos });
}
