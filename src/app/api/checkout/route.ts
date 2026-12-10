import { NextResponse } from "next/server";
import type { SlotScopeType } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { flags } from "@/lib/flags";
import { HOLD_MINUTES, holdSlot, scopeOptions } from "@/lib/featured";
import { priceIdFor, stripe, stripeConfigured } from "@/lib/stripe";
import { siteUrl } from "@/lib/utils";

/** Form POST from /advertise → Stripe Checkout (subscription mode). Responds with a 303 redirect. */
export async function POST(req: Request) {
  const back = (msg: string) => NextResponse.redirect(siteUrl(`/advertise?error=${msg}#buy`), 303);
  const session = await auth();
  if (!session?.user) return NextResponse.redirect(siteUrl("/signin?callbackUrl=/advertise"), 303);
  if (!stripeConfigured()) return back("unavailable");

  const fd = await req.formData();
  const organizationId = String(fd.get("organizationId") ?? "");
  const [scopeType, scopeId] = String(fd.get("scope") ?? "").split("|") as [SlotScopeType, string];
  const interval = fd.get("interval") === "annual" && flags.annualPrice() ? "annual" : "monthly";

  const org = await prisma.organization.findUnique({ where: { id: organizationId }, include: { claimedBy: { select: { email: true } } } });
  const isAdmin = session.user.role === "ADMIN";
  if (!org || (!isAdmin && org.claimedByUserId !== session.user.id)) return back("not-owner");
  if (org.status !== "PUBLISHED") return back("not-published");
  if (!(await scopeOptions(org.id)).some((o) => o.scopeType === scopeType && o.scopeId === scopeId)) return back("scope");

  const existing = await prisma.subscription.findFirst({ where: { organizationId: org.id, scopeType, scopeId, status: { in: ["active", "trialing", "past_due"] } } });
  if (existing) return back("already");

  const hold = await holdSlot({ scopeType, scopeId }, org.id);
  if (!hold) return NextResponse.redirect(siteUrl(`/advertise?full=${encodeURIComponent(`${scopeType}|${scopeId}`)}&org=${org.id}#buy`), 303);

  const metadata = { organizationId: org.id, scopeType, scopeId, slotId: hold.id, slotScope: `${scopeType}:${scopeId}` };
  try {
    const checkout = await stripe().checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: priceIdFor(interval), quantity: 1 }],
      ...(org.stripeCustomerId ? { customer: org.stripeCustomerId } : { customer_email: session.user.email ?? org.claimedBy?.email ?? undefined }),
      client_reference_id: org.id,
      metadata,
      subscription_data: { metadata },
      allow_promotion_codes: true,
      expires_at: Math.floor(Date.now() / 1000) + (HOLD_MINUTES - 1) * 60,
      success_url: siteUrl("/advertise/checkout/success?session_id={CHECKOUT_SESSION_ID}"),
      cancel_url: siteUrl("/advertise?canceled=1#buy"),
    });
    return NextResponse.redirect(checkout.url!, 303);
  } catch (e) {
    await prisma.featuredSlot.delete({ where: { id: hold.id } }).catch(() => undefined);
    console.error("checkout failed", e);
    return back("stripe");
  }
}
