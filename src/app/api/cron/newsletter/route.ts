import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { continueIssues } from "@/lib/newsletter";

export const maxDuration = 300;

/** Hourly (vercel.json): continue newsletter sends that publishing started. */
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return NextResponse.json(await continueIssues(prisma));
}
