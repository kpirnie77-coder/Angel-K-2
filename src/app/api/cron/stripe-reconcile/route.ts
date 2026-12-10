import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { notify as sendEmail } from "@/lib/email";
import { refundDeps, stripe } from "@/lib/stripe";
import { reconcileSubscriptions } from "@/lib/stripe-webhook";

/** Daily (vercel.json): past-due downgrades, downtime refunds for ended periods, failed-refund retries. Vercel Cron sends `Authorization: Bearer $CRON_SECRET`. */
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const result = await reconcileSubscriptions(prisma, { retrieveSubscription: (id) => stripe().subscriptions.retrieve(id), sendEmail, ...refundDeps() });
  return NextResponse.json(result);
}
