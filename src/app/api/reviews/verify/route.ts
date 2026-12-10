import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { verifyReview } from "@/lib/reviews";
import { siteUrl } from "@/lib/utils";

/** Link from the confirmation email. Verifies the author's email; moderation still comes next. */
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token") ?? "";
  const r = token ? await verifyReview(prisma, token) : null;
  if (!r) return NextResponse.redirect(siteUrl("/?review=invalid"), 303);
  return NextResponse.redirect(siteUrl(`/listing/${r.slug}?review=${r.expired ? "expired" : "confirmed"}#reviews`), 303);
}
