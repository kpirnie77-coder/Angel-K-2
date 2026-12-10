/**
 * Creates (or finds) the Featured Listing product and prices. Safe to re-run:
 * prices are matched by lookup_key. Refuses live keys unless --live is passed.
 *
 *   STRIPE_SECRET_KEY=sk_test_… npm run stripe:setup
 */
import Stripe from "stripe";

const key = process.env.STRIPE_SECRET_KEY;
if (!key) throw new Error("Set STRIPE_SECRET_KEY (sk_test_…) first.");
if (key.startsWith("sk_live") && !process.argv.includes("--live")) throw new Error("Refusing to run against a live key without --live.");

const stripe = new Stripe(key);
const PRODUCT_NAME = "Featured Listing — IdahoLegal.org";

async function main() {
  const found = await stripe.products.search({ query: `active:'true' AND metadata['app']:'idaholegal' AND metadata['kind']:'featured'` });
  const product =
    found.data[0] ??
    (await stripe.products.create({
      name: PRODUCT_NAME,
      description: "Labeled featured placement above regular listings on one IdahoLegal.org page scope. Cancel anytime. No lead guarantee, exclusivity or endorsement.",
      metadata: { app: "idaholegal", kind: "featured" },
    }));

  const ensure = async (lookup_key: string, unit_amount: number, interval: "month" | "year", nickname: string) => {
    const existing = await stripe.prices.list({ lookup_keys: [lookup_key], active: true });
    if (existing.data[0]) return existing.data[0];
    return stripe.prices.create({ product: product.id, currency: "usd", unit_amount, recurring: { interval }, lookup_key, nickname });
  };

  const monthly = await ensure("price_featured_monthly", 5000, "month", "Featured — $50/month");
  const annual = await ensure("price_featured_annual", 50000, "year", "Featured — $500/year");

  console.log(`Product: ${product.id}\n\nAdd to your environment:\nSTRIPE_PRICE_FEATURED_MONTHLY="${monthly.id}"\nSTRIPE_PRICE_FEATURED_ANNUAL="${annual.id}"\n`);
  console.log("Then create a webhook endpoint for /api/stripe/webhook with events:\n  checkout.session.completed, customer.subscription.updated, customer.subscription.deleted, invoice.payment_failed");
  console.log("and enable the Customer Portal (cancel + update payment method) in the Stripe dashboard.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
