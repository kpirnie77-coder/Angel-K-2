import Stripe from "stripe";

let client: Stripe | null = null;

/** Server-only Stripe client. Throws a clear error when keys aren't configured. */
export function stripe(): Stripe {
  if (!process.env.STRIPE_SECRET_KEY) throw new Error("STRIPE_SECRET_KEY is not set. Run in test mode with sk_test_… keys.");
  client ??= new Stripe(process.env.STRIPE_SECRET_KEY, { appInfo: { name: "IdahoLegal.org" } });
  return client;
}

export const stripeConfigured = () => Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PRICE_FEATURED_MONTHLY);

export const PRICES = {
  monthly: { lookupKey: "price_featured_monthly", amount: 5000, interval: "month" as const, monthlyCents: 5000 },
  annual: { lookupKey: "price_featured_annual", amount: 50000, interval: "year" as const, monthlyCents: Math.round(50000 / 12) },
};

export function priceIdFor(interval: "monthly" | "annual") {
  const id = interval === "annual" ? process.env.STRIPE_PRICE_FEATURED_ANNUAL : process.env.STRIPE_PRICE_FEATURED_MONTHLY;
  if (!id) throw new Error(`Stripe price for ${interval} is not configured (run npm run stripe:setup).`);
  return id;
}

/**
 * Stripe side of lib/refunds.ts. Refunds `fraction` of what was actually paid
 * for the billing period that starts at `periodStart`, never more than was paid.
 */
export async function stripeRefund(a: { stripeSubscriptionId: string; periodStart: Date; fraction: number; idempotencyKey: string; reason: string }) {
  const s = stripe();
  const invoices = await s.invoices.list({ subscription: a.stripeSubscriptionId, status: "paid", limit: 24 });
  const target = Math.floor(a.periodStart.getTime() / 1000);
  // A subscription invoice's line items carry the service period it paid for.
  const invoice =
    invoices.data.find((inv) => inv.lines?.data?.some((l) => Math.abs((l.period?.start ?? 0) - target) < 3600)) ??
    invoices.data.find((inv) => Math.abs((inv.created ?? 0) - target) < 2 * 86400);
  if (!invoice?.id || !invoice.amount_paid) return { status: "unpaid" as const };
  const payments = await s.invoicePayments.list({ invoice: invoice.id, status: "paid", limit: 5 });
  const pi = payments.data.map((p) => p.payment?.payment_intent).find(Boolean);
  const paymentIntent = typeof pi === "string" ? pi : pi?.id;
  if (!paymentIntent) return { status: "unpaid" as const };
  const amount = Math.min(invoice.amount_paid, Math.round(invoice.amount_paid * a.fraction));
  if (amount < 50) return { status: "unpaid" as const }; // below Stripe's minimum; nothing meaningful to return
  const refund = await s.refunds.create(
    { payment_intent: paymentIntent, amount, reason: "requested_by_customer", metadata: { kind: a.reason, subscription: a.stripeSubscriptionId, periodStart: a.periodStart.toISOString() } },
    { idempotencyKey: a.idempotencyKey },
  );
  return { status: "refunded" as const, id: refund.id, amountCents: refund.amount };
}

/** Cancel now, without Stripe's proration credit: lib/refunds.ts refunds explicitly. */
export const stripeCancelNow = (id: string) => stripe().subscriptions.cancel(id, { prorate: false });

/** Refund dependencies for webhooks, crons and admin actions; empty when Stripe isn't configured. */
export const refundDeps = () => (process.env.STRIPE_SECRET_KEY ? { refund: stripeRefund, cancelSubscription: stripeCancelNow } : {});
