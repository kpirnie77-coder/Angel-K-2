import Link from "next/link";
import { auth } from "@/auth";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Button, ButtonLink } from "@/components/ui/button";
import { prisma } from "@/lib/db";
import { availability, scopeOptions, SLOTS_PER_SCOPE } from "@/lib/featured";
import { flags } from "@/lib/flags";
import { pageMetadata } from "@/lib/seo";
import { stripeConfigured } from "@/lib/stripe";
import { formatPhone } from "@/lib/normalize";
import { joinWaitlist } from "@/app/owner-actions";
import { JsonLd } from "@/components/json-ld";
import { advertiseJsonLd, FEATURED_STEPS } from "@/lib/featured-offer";

export const metadata = pageMetadata({
  title: "Featured Listings for Idaho Lawyers — $50/month, Cancel Anytime",
  description: "Put your Idaho practice in the labeled Featured box above regular listings on the city, county or practice-area page you choose. $50 a month, cancel anytime.",
  path: "/advertise",
});

const ERRORS: Record<string, string> = {
  "not-owner": "You can only feature a listing you manage. Claim your listing first.",
  "not-published": "That listing isn't published yet. We'll email you once it's reviewed.",
  scope: "That page isn't available for this listing. Choose one of the options shown.",
  already: "This listing is already featured on that page.",
  unavailable: "Online checkout isn't open yet. Please contact us to get featured.",
  stripe: "We couldn't start checkout. Nothing was charged. Please try again.",
  "not-full": "That page still has open positions, so you can buy it directly.",
};

type Props = { searchParams: Promise<{ error?: string; full?: string; org?: string; canceled?: string }> };

export default async function AdvertisePage({ searchParams }: Props) {
  const sp = await searchParams;
  const session = await auth();
  const listings = session?.user
    ? await prisma.organization.findMany({ where: { claimedByUserId: session.user.id }, orderBy: { name: "asc" }, select: { id: true, name: true, status: true, city: true, subscriptions: { where: { status: { in: ["active", "trialing", "past_due"] } }, select: { scopeType: true, scopeId: true } } } })
    : [];
  const options = await Promise.all(
    listings.filter((l) => l.status === "PUBLISHED").map(async (l) => ({
      listing: l,
      // Pages this listing already pays for aren't offered again.
      scopes: await Promise.all(
        (await scopeOptions(l.id))
          .filter((s) => !l.subscriptions.some((x) => x.scopeType === s.scopeType && x.scopeId === s.scopeId))
          .map(async (s) => ({ ...s, ...(await availability(s)) })),
      ),
    })),
  );
  const salesPhone = formatPhone(process.env.SALES_PHONE ?? null);
  const annual = flags.annualPrice();

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "Featured listings", href: "/advertise" }]} />
      <JsonLd data={advertiseJsonLd({ checkoutOpen: stripeConfigured() })} />
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <h1 className="max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">Get your Idaho practice featured</h1>
        {salesPhone ? (
          <p className="text-lg">
            Questions? Call{" "}
            <a href={`tel:${process.env.SALES_PHONE}`} className="link font-semibold" data-gtag="call_click">
              {salesPhone}
            </a>
          </p>
        ) : null}
      </div>
      <p className="mt-4 max-w-3xl text-lg">Appear in the clearly labeled Featured box above the regular listings on the page that matches your practice: your city, your county, or your practice area.</p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[360px_minmax(0,1fr)]">
        <section aria-labelledby="price-heading" className="rounded-lg border-2 border-primary p-6 lg:self-start">
          <h2 id="price-heading" className="text-xl font-bold">
            Featured Listing
          </h2>
          <p className="mt-2">
            <span className="text-4xl font-bold">$50</span> <span className="text-lg">per month</span>
          </p>
          {annual ? <p className="mt-1">or $500 per year (two months free)</p> : null}
          <ul className="mt-4 list-disc space-y-1 pl-5">
            <li>Recurring charge every month until you cancel</li>
            <li>Cancel anytime from your dashboard; placement runs to the end of the paid month</li>
            <li>One page per subscription</li>
          </ul>
          <ButtonLink href="#buy" size="lg" className="mt-6 w-full">
            Get featured
          </ButtonLink>
        </section>

        <div className="space-y-8 text-lg">
          <section aria-labelledby="includes-heading">
            <h2 id="includes-heading" className="text-2xl font-bold">
              What you get
            </h2>
            <ul className="mt-2 list-disc space-y-1 pl-6">
              <li>A spot in the Featured box at the top of the page you choose, labeled as a paid placement</li>
              <li>At most {SLOTS_PER_SCOPE} featured providers per page, rotated so each gets a fair share of views</li>
              <li>Your name, practice areas, phone number and office address, with a link to your full listing</li>
            </ul>
          </section>
          <section aria-labelledby="excludes-heading">
            <h2 id="excludes-heading" className="text-2xl font-bold">
              What it doesn&apos;t include
            </h2>
            <ul className="mt-2 list-disc space-y-1 pl-6">
              <li><strong>No guarantee of leads</strong>, calls or clients</li>
              <li><strong>No exclusivity</strong>: up to {SLOTS_PER_SCOPE} providers share each page</li>
              <li><strong>No endorsement</strong>: we don&apos;t recommend or rate any provider</li>
              <li>No effect on the regular listings, which stay in alphabetical order</li>
              <li>Pages you aren&apos;t listed on: you can only feature your listing where it belongs (your city, county or practice areas)</li>
            </ul>
            <p className="mt-3">
              If your placement is unavailable for more than 48 hours in a billing period, we automatically refund the share of that period it was unavailable. Featured listings are attorney advertising; see our <Link href="/advertising-disclosure" className="link">advertising disclosure</Link> and <Link href="/terms" className="link">terms</Link>.
            </p>
          </section>
        </div>
      </div>

      <section id="how-it-works" aria-labelledby="how-heading" className="mt-12 scroll-mt-4 text-lg">
        <h2 id="how-heading" className="text-2xl font-bold">
          How to get featured
        </h2>
        <ol className="mt-3 list-decimal space-y-2 pl-6">
          {FEATURED_STEPS.map((s) => (
            <li key={s.name}>
              <strong>{s.name}:</strong> {s.text}
            </li>
          ))}
        </ol>
      </section>

      <section id="buy" aria-labelledby="buy-heading" className="mt-12 scroll-mt-4 rounded-lg bg-surface p-6">
        <h2 id="buy-heading" className="text-2xl font-bold">
          Choose where to be featured
        </h2>
        {sp.error && ERRORS[sp.error] ? (
          <p role="alert" className="mt-4 rounded-lg border-2 border-danger bg-background p-4 font-semibold">
            {ERRORS[sp.error]}
          </p>
        ) : null}
        {sp.canceled ? (
          <p role="status" className="mt-4 rounded-lg border-2 border-input-border bg-background p-4">
            Checkout was canceled. You haven&apos;t been charged.
          </p>
        ) : null}
        {sp.full ? (
          <p role="alert" className="mt-4 rounded-lg border-2 border-featured-border bg-background p-4 font-semibold">
            All {SLOTS_PER_SCOPE} positions on that page were just taken. You haven&apos;t been charged. Join the waiting list below and we&apos;ll email you when one opens.
          </p>
        ) : null}

        {!stripeConfigured() ? (
          <p className="mt-4">Online checkout opens soon. In the meantime, <Link href="/contact" className="link">contact us</Link> to get featured.</p>
        ) : !session?.user ? (
          <div className="mt-4">
            <p>Sign in first. If you haven&apos;t claimed your listing yet, you&apos;ll be able to do that next.</p>
            <ButtonLink href="/signin?callbackUrl=/advertise%23buy" className="mt-3">
              Sign in to get featured
            </ButtonLink>
          </div>
        ) : !options.length ? (
          <div className="mt-4 space-y-3">
            <p>You don&apos;t manage a published listing yet.</p>
            <ul className="list-disc space-y-1 pl-6">
              <li>
                <Link href="/search" className="link">Find your listing</Link> and choose &ldquo;Claim this listing&rdquo;, or
              </li>
              <li>
                <Link href="/dashboard#add-listing" className="link">add your practice</Link> if it isn&apos;t listed.
              </li>
            </ul>
          </div>
        ) : (
          <div className="mt-6 space-y-10">
            {options.map(({ listing, scopes }) => {
              const open = scopes.filter((s) => s.free > 0);
              const full = scopes.filter((s) => s.free === 0);
              return (
                <div key={listing.id}>
                  {options.length > 1 ? <h3 className="text-xl font-bold">{listing.name}</h3> : null}
                  {open.length ? (
                    <form action="/api/checkout" method="post" className="mt-3 space-y-4">
                      <input type="hidden" name="organizationId" value={listing.id} />
                      <fieldset>
                        <legend className="font-semibold">Page for {listing.name}</legend>
                        <div className="mt-2 space-y-1">
                          {open.map((s, i) => (
                            <div key={`${s.scopeType}|${s.scopeId}`} className="flex min-h-11 items-center gap-3">
                              <input type="radio" id={`s-${listing.id}-${i}`} name="scope" value={`${s.scopeType}|${s.scopeId}`} defaultChecked={i === 0} className="h-6 w-6" />
                              <label htmlFor={`s-${listing.id}-${i}`}>
                                {s.label} <span className="text-muted-foreground">({s.free} of {SLOTS_PER_SCOPE} open)</span>
                              </label>
                            </div>
                          ))}
                        </div>
                      </fieldset>
                      {annual ? (
                        <fieldset>
                          <legend className="font-semibold">Billing</legend>
                          <div className="mt-2 flex flex-wrap gap-6">
                            <div className="flex min-h-11 items-center gap-3">
                              <input type="radio" id={`m-${listing.id}`} name="interval" value="monthly" defaultChecked className="h-6 w-6" />
                              <label htmlFor={`m-${listing.id}`}>$50 per month</label>
                            </div>
                            <div className="flex min-h-11 items-center gap-3">
                              <input type="radio" id={`a-${listing.id}`} name="interval" value="annual" className="h-6 w-6" />
                              <label htmlFor={`a-${listing.id}`}>$500 per year</label>
                            </div>
                          </div>
                        </fieldset>
                      ) : null}
                      <p className="text-base">You&apos;ll enter payment details on Stripe&apos;s secure checkout page. {annual ? "" : "$50 is charged today and every month until you cancel."}</p>
                      <Button type="submit" size="lg" data-gtag="begin_checkout">
                        Continue to secure checkout
                      </Button>
                    </form>
                  ) : null}
                  {full.length ? (
                    <div className="mt-6">
                      <p className="font-semibold">Full right now</p>
                      <ul className="mt-2 space-y-2">
                        {full.map((s) => (
                          <li key={`${s.scopeType}|${s.scopeId}`} className="flex flex-wrap items-center gap-3">
                            <span>{s.label}</span>
                            <form action={joinWaitlist}>
                              <input type="hidden" name="organizationId" value={listing.id} />
                              <input type="hidden" name="scope" value={`${s.scopeType}|${s.scopeId}`} />
                              <Button type="submit" variant="outline" size="sm">
                                Join the waiting list<span className="sr-only"> for {s.label}</span>
                              </Button>
                            </form>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
