import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { prisma } from "@/lib/db";
import { notify as sendEmail } from "@/lib/email";
import { refundDeps, stripe } from "@/lib/stripe";
import { handleStripeEvent } from "@/lib/stripe-webhook";

export async function POST(req: Request) {
  const signature = req.headers.get("stripe-signature");
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!signature || !secret) return NextResponse.json({ error: "missing signature" }, { status: 400 });

  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(await req.text(), signature, secret);
  } catch {
    return NextResponse.json({ error: "invalid signature" }, { status: 400 });
  }

  try {
    const result = await handleStripeEvent(prisma, event, {
      retrieveSubscription: (id) => stripe().subscriptions.retrieve(id),
      sendEmail,
      ...refundDeps(),
    });
    return NextResponse.json({ received: true, result });
  } catch (e) {
    console.error("stripe webhook failed", event.type, event.id, e);
    return NextResponse.json({ error: "handler failed" }, { status: 500 }); // Stripe retries
  }
}
