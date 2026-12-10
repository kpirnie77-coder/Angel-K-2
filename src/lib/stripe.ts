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
