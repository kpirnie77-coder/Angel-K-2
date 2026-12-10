import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { enrichStaleWebsites } from "@/lib/enrich/firm-website";

export const maxDuration = 300;

/** Daily (vercel.json): read up to 25 firm websites not read in 90 days, politely. */
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return NextResponse.json(await enrichStaleWebsites(prisma, { limit: 25 }));
}
