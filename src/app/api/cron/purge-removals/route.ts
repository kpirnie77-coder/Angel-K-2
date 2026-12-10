import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { purgeRemovals } from "@/lib/purge";
import { stripe, stripeConfigured } from "@/lib/stripe";

/** Daily (vercel.json): permanently delete listings whose 14-day removal grace period has ended. */
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const result = await purgeRemovals(prisma, {
    cancelSubscription: stripeConfigured() ? (id) => stripe().subscriptions.cancel(id, { prorate: true }) : undefined,
  });
  return NextResponse.json(result);
}
