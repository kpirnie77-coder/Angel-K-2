import { SLOTS_PER_SCOPE } from "@/lib/featured";
import { flags } from "@/lib/flags";
import { siteUrl } from "@/lib/utils";

/**
 * The featured-listing offer as the /advertise page states it, shared by that page's steps and
 * JSON-LD and by /llms.txt and /llms-full.txt, so the price and terms can't drift apart.
 */
export const FEATURED_MONTHLY_USD = 50;
export const FEATURED_ANNUAL_USD = 500;

/** The steps shown under "How to get featured" on /advertise (and repeated in its HowTo JSON-LD). */
export const FEATURED_STEPS: readonly { name: string; text: string }[] = [
  { name: "Sign in", text: "Sign in to IdahoLegal.org." },
  { name: "Claim your listing", text: "Find your listing and choose “Claim this listing”, or add your practice from your dashboard if it isn't listed yet." },
  { name: "Choose a page", text: "Pick the city, county or practice-area page where your listing belongs and that still has an open position." },
  { name: "Pay on Stripe", text: "Enter your payment details on Stripe's secure checkout page. The charge repeats until you cancel from your dashboard." },
];

export function featuredOfferTerms(): string[] {
  return [
    `$${FEATURED_MONTHLY_USD} per month per page${flags.annualPrice() ? `, or $${FEATURED_ANNUAL_USD} per year` : ""}, recurring until canceled; cancel anytime from the dashboard and the placement runs to the end of the paid period.`,
    `At most ${SLOTS_PER_SCOPE} featured providers per page, rotated so each gets a fair share of views, in a box labeled "Featured" above the regular listings.`,
    "No guarantee of leads, no exclusivity and no endorsement. Regular listings stay in alphabetical order.",
    "If a placement is unavailable for more than 48 hours in a billing period, the unavailable share of that period is refunded automatically.",
  ];
}

/** Service + HowTo JSON-LD for /advertise. Prices match the pricing card on that page. */
export function advertiseJsonLd({ checkoutOpen }: { checkoutOpen: boolean }) {
  const url = siteUrl("/advertise");
  const provider = { "@type": "Organization", name: "IdahoLegal.org", url: siteUrl("/") };
  const monthly = {
    "@type": "Offer",
    name: "Featured Listing, monthly",
    price: FEATURED_MONTHLY_USD.toFixed(2),
    priceCurrency: "USD",
    priceSpecification: { "@type": "UnitPriceSpecification", price: FEATURED_MONTHLY_USD.toFixed(2), priceCurrency: "USD", billingDuration: "P1M", unitText: "month" },
    url,
    ...(checkoutOpen ? { availability: "https://schema.org/InStock" } : {}),
  };
  const annual = {
    "@type": "Offer",
    name: "Featured Listing, yearly",
    price: FEATURED_ANNUAL_USD.toFixed(2),
    priceCurrency: "USD",
    priceSpecification: { "@type": "UnitPriceSpecification", price: FEATURED_ANNUAL_USD.toFixed(2), priceCurrency: "USD", billingDuration: "P1Y", unitText: "year" },
    url,
    ...(checkoutOpen ? { availability: "https://schema.org/InStock" } : {}),
  };
  return [
    {
      "@context": "https://schema.org",
      "@type": "Service",
      name: "Featured Listing on IdahoLegal.org",
      serviceType: "Featured directory listing (paid placement)",
      description: `A clearly labeled paid placement in the Featured box above the regular listings on one city, county or practice-area page of IdahoLegal.org. Up to ${SLOTS_PER_SCOPE} providers per page, rotated fairly. No guarantee of leads, no exclusivity and no endorsement.`,
      provider,
      areaServed: { "@type": "State", name: "Idaho" },
      audience: { "@type": "BusinessAudience", name: "Idaho attorneys, law firms and legal service providers" },
      url,
      offers: flags.annualPrice() ? [monthly, annual] : monthly,
    },
    {
      "@context": "https://schema.org",
      "@type": "HowTo",
      name: "How to get your Idaho practice featured on IdahoLegal.org",
      estimatedCost: { "@type": "MonetaryAmount", currency: "USD", value: FEATURED_MONTHLY_USD.toFixed(2) },
      step: FEATURED_STEPS.map((s, i) => ({ "@type": "HowToStep", position: i + 1, name: s.name, text: s.text, url: `${url}#how-it-works` })),
    },
  ];
}
