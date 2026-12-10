import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { stripe } from "@/lib/stripe";
import { siteUrl } from "@/lib/utils";

/** Form POST from the dashboard → Stripe Billing Portal (update card, cancel). */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.redirect(siteUrl("/signin?callbackUrl=/dashboard"), 303);
  const organizationId = String((await req.formData()).get("organizationId") ?? "");
  const org = await prisma.organization.findUnique({ where: { id: organizationId } });
  if (!org?.stripeCustomerId || (org.claimedByUserId !== session.user.id && session.user.role !== "ADMIN")) {
    return NextResponse.redirect(siteUrl("/dashboard?error=billing"), 303);
  }
  const portal = await stripe().billingPortal.sessions.create({ customer: org.stripeCustomerId, return_url: siteUrl("/dashboard") });
  return NextResponse.redirect(portal.url, 303);
}
