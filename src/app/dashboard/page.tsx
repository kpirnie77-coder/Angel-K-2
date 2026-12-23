import type { Metadata } from "next";
import Link from "next/link";
import { signOut } from "@/auth";
import { Button, ButtonLink } from "@/components/ui/button";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/authz";
import { describeScope, scopePath } from "@/lib/featured";
import { removeOwnerLogo, requestEdit, submitListing, uploadOwnerLogo } from "@/app/owner-actions";
import { Avatar } from "@/components/avatar";
import { LOGO_MIN_PX } from "@/lib/images/inspect";
import { hoursText } from "@/lib/edit-requests";
import { formatPhone } from "@/lib/normalize";
import { EditRequestForm } from "./edit-request-form";
import { AddListingForm } from "./add-listing-form";
import { ReviewResponseForm } from "./review-response-form";
import { respondToReviewAction } from "@/app/review-actions";

export const metadata: Metadata = { title: "Your dashboard", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const SUB_STATUS: Record<string, string> = { active: "Active", trialing: "Active", past_due: "Payment failed: update your card", canceled: "Canceled", unpaid: "Ended (unpaid)", incomplete: "Waiting for payment", incomplete_expired: "Checkout expired" };
const LISTING_STATUS: Record<string, string> = { PUBLISHED: "Published", DRAFT: "Waiting for review", UNPUBLISHED: "Not shown on the site", DUPLICATE: "Merged into another listing", CLOSED: "Closed" };

type Props = { searchParams: Promise<{ claimed?: string; waitlisted?: string; error?: string; logo?: string; ok?: string }> };

export default async function Dashboard({ searchParams }: Props) {
  const user = await requireUser("/dashboard");
  const sp = await searchParams;
  const monthAgo = new Date(Date.now() - 30 * 864e5);
  const [listings, claims, categories] = await Promise.all([
    prisma.organization.findMany({
      where: { claimedByUserId: user.id },
      orderBy: { name: "asc" },
      include: {
        subscriptions: { orderBy: { createdAt: "desc" } },
        waitlist: true,
        _count: { select: { leads: { where: { createdAt: { gte: monthAgo } } } } },
        leads: { orderBy: { createdAt: "desc" }, take: 10 },
        editRequests: { where: { status: "PENDING" }, select: { id: true } },
        reviews: { where: { source: "FIRST_PARTY", moderationStatus: "APPROVED" }, orderBy: { publishedAt: "desc" }, take: 20 },
      },
    }),
    prisma.claimRequest.findMany({ where: { userId: user.id, status: "PENDING" }, include: { organization: { select: { name: true, slug: true } } } }),
    prisma.category.findMany({ where: { kind: { in: ["PRACTICE_AREA", "SERVICE_TYPE"] } }, orderBy: { name: "asc" }, select: { id: true, name: true, kind: true } }),
  ]);
  const labels = new Map<string, string>();
  for (const l of listings) for (const s of [...l.subscriptions, ...l.waitlist]) labels.set(`${s.scopeType}|${s.scopeId}`, await describeScope(s));

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">Your dashboard</h1>
        <form
          action={async () => {
            "use server";
            await signOut({ redirectTo: "/" });
          }}
        >
          <Button type="submit" variant="ghost">Sign out</Button>
        </form>
      </div>
      <p className="mt-1 text-muted-foreground">Signed in as {user.email}</p>

      {sp.claimed ? <p role="status" className="mt-4 rounded-lg border-2 border-success p-4 font-semibold">Your claim was approved. You now manage this listing.</p> : null}
      {sp.waitlisted ? <p role="status" className="mt-4 rounded-lg border-2 border-success p-4 font-semibold">You&apos;re on the waiting list. We&apos;ll email you when a position opens. You haven&apos;t been charged.</p> : null}
      {sp.logo ? (
        <p role={sp.ok === "1" ? "status" : "alert"} className={`mt-4 rounded-lg border-2 p-4 font-semibold ${sp.ok === "1" ? "border-success" : "border-danger"}`}>
          {sp.logo}
        </p>
      ) : null}
      {sp.error === "billing" ? <p role="alert" className="mt-4 rounded-lg border-2 border-danger p-4 font-semibold">We couldn&apos;t open billing for that listing.</p> : null}

      <section aria-labelledby="listings-h" className="mt-8">
        <h2 id="listings-h" className="text-2xl font-bold">Your listings</h2>
        {!listings.length ? (
          <p className="mt-2">
            You don&apos;t manage any listings yet. <Link href="/search" className="link">Find your listing</Link> and choose &ldquo;Claim this listing&rdquo;, or add your practice below.
          </p>
        ) : (
          <ul className="mt-4 space-y-6">
            {listings.map((l) => {
              const active = l.subscriptions.filter((s) => ["active", "trialing", "past_due"].includes(s.status));
              return (
                <li key={l.id} className="rounded-lg border border-border p-5">
                  <h3 className="text-xl font-bold">{l.name}</h3>
                  <dl className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-[auto_1fr]">
                    <dt className="font-semibold">Status</dt>
                    <dd>{LISTING_STATUS[l.status]}</dd>
                    <dt className="font-semibold">Featured</dt>
                    <dd>{l.featuredTier === "FEATURED" ? `Yes${l.featuredUntil ? `, paid through ${l.featuredUntil.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}` : ""}` : "No"}</dd>
                    <dt className="font-semibold">Messages, last 30 days</dt>
                    <dd>{l._count.leads}</dd>
                  </dl>
                  <div className="mt-4 flex flex-wrap gap-3">
                    {l.status === "PUBLISHED" ? <ButtonLink href={`/listing/${l.slug}`} variant="outline">View listing</ButtonLink> : null}
                    {l.status === "PUBLISHED" ? <ButtonLink href="/advertise#buy">{active.length ? "Feature on another page" : "Get featured"}</ButtonLink> : null}
                    {l.stripeCustomerId ? (
                      <form action="/api/portal" method="post">
                        <input type="hidden" name="organizationId" value={l.id} />
                        <Button type="submit" variant="outline">Manage billing<span className="sr-only"> for {l.name}</span></Button>
                      </form>
                    ) : null}
                  </div>
                  {l.leads.length ? (
                    <details className="mt-4">
                      <summary className="min-h-11 cursor-pointer py-2 font-semibold">Latest messages ({l.leads.length})</summary>
                      <ul className="mt-2 space-y-3">
                        {l.leads.map((m) => (
                          <li key={m.id} className="rounded-md border border-border p-3">
                            <p className="font-semibold">
                              {m.name} · <a href={`mailto:${m.email}`} className="link">{m.email}</a>
                              {m.phone ? <> · <a href={`tel:${m.phone}`} className="link">{m.phone}</a></> : null}
                            </p>
                            <p className="text-sm text-muted-foreground">{m.createdAt.toLocaleString("en-US")}</p>
                            <p className="mt-1 whitespace-pre-line">{m.message}</p>
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : null}
                  <details className="mt-4">
                    <summary className="min-h-11 cursor-pointer py-2 font-semibold">{l.logoUrl ? "Change your logo or photo" : "Add your logo or photo"}<span className="sr-only">: {l.name}</span></summary>
                    <div className="mt-3 flex flex-wrap items-start gap-4">
                      <Avatar name={l.name} src={l.logoUrl} size={96} />
                      <div className="min-w-0 flex-1">
                        <p>{l.logoUrl ? "Your listing shows this image." : "Your listing shows your initials until you add an image."}</p>
                        {l.logoUrl ? (
                          <form action={removeOwnerLogo.bind(null, l.id)} className="mt-2">
                            <Button type="submit" variant="outline" size="sm">Remove image<span className="sr-only"> from {l.name}</span></Button>
                          </form>
                        ) : null}
                      </div>
                    </div>
                    <form action={uploadOwnerLogo.bind(null, l.id)} className="mt-4 max-w-xl space-y-3">
                      <div>
                        <label htmlFor={`logo-file-${l.id}`} className="block font-semibold">Firm logo or your headshot</label>
                        <p id={`logo-hint-${l.id}`} className="text-sm text-muted-foreground">PNG, JPEG or WebP, up to 1.5 MB and at least {LOGO_MIN_PX}×{LOGO_MIN_PX} pixels. A square image looks best.</p>
                        <input id={`logo-file-${l.id}`} name="logo-file" type="file" accept="image/png,image/jpeg,image/webp" required aria-describedby={`logo-hint-${l.id}`} className="mt-1 block min-h-11" />
                      </div>
                      <div className="flex items-start gap-3">
                        <input type="checkbox" id={`logo-rights-${l.id}`} name="logo-rights" required className="mt-1 h-5 w-5" />
                        <label htmlFor={`logo-rights-${l.id}`}>This is our firm&apos;s logo or my own photo, and we have the right to use it.</label>
                      </div>
                      <Button type="submit">Upload image<span className="sr-only"> for {l.name}</span></Button>
                    </form>
                  </details>
                  <details className="mt-4">
                    <summary className="min-h-11 cursor-pointer py-2 font-semibold">Suggest changes to this listing<span className="sr-only">: {l.name}</span></summary>
                    {l.editRequests.length ? <p className="mt-2">You have changes waiting for review. You can send more; we&apos;ll review them together.</p> : null}
                    <div className="mt-3">
                      <EditRequestForm
                        action={requestEdit.bind(null, l.id)}
                        listingId={l.id}
                        current={{ description: l.description ?? "", phone: formatPhone(l.phone) ?? "", website: l.website ?? "", email: l.email ?? "", addressLine1: l.addressLine1 ?? "", addressLine2: l.addressLine2 ?? "", postalCode: l.postalCode ?? "", hoursText: hoursText(l.hours) }}
                      />
                    </div>
                  </details>
                  {l.subscriptions.length ? (
                    <div className="relative mt-4 overflow-x-auto" tabIndex={0} role="region" aria-label={`Featured placements for ${l.name}`}>
                      <table className="w-full min-w-[480px] text-left">
                        <caption className="py-1 text-left font-semibold">Featured placements</caption>
                        <thead><tr className="border-b-2 border-border"><th scope="col" className="py-2 pr-4">Page</th><th scope="col" className="py-2 pr-4">Status</th><th scope="col" className="py-2">Renews or ends</th></tr></thead>
                        <tbody>
                          {l.subscriptions.map((s) => (
                            <tr key={s.id} className="border-b border-border">
                              <td className="py-2 pr-4"><Link href={scopePath(s)} className="link">{labels.get(`${s.scopeType}|${s.scopeId}`)}</Link></td>
                              <td className="py-2 pr-4">{SUB_STATUS[s.status] ?? s.status}{s.cancelAtPeriodEnd && s.status === "active" ? " (cancels at period end)" : ""}</td>
                              <td className="py-2">{s.currentPeriodEnd?.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) ?? "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                  {l.waitlist.length ? (
                    <p className="mt-3">Waiting list: {l.waitlist.map((w) => labels.get(`${w.scopeType}|${w.scopeId}`)).join("; ")}</p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {listings.some((l) => l.reviews.length) ? (
        <section aria-labelledby="reviews-h" className="mt-10">
          <h2 id="reviews-h" className="text-2xl font-bold">Visitor reviews</h2>
          <p className="mt-1 text-muted-foreground">Published reviews of your listings. You can post one public response to each; reviews themselves can&apos;t be edited or removed on request, but you can report one that breaks the <Link href="/editorial-policy#reviews" className="link">review policy</Link> through the <Link href="/contact" className="link">contact form</Link>.</p>
          <ul className="mt-4 space-y-4">
            {listings.flatMap((l) =>
              l.reviews.map((r) => (
                <li key={r.id} className="rounded-lg border border-border p-4">
                  <h3 className="text-lg font-bold">{r.rating} out of 5 for {l.name}, by {r.authorDisplayName}</h3>
                  <p className="mt-2 whitespace-pre-line">{r.body}</p>
                  {r.ownerResponse ? (
                    <div className="mt-3 border-l-4 border-border pl-3">
                      <p className="text-sm font-semibold">Your response</p>
                      <p className="mt-1 whitespace-pre-line">{r.ownerResponse}</p>
                    </div>
                  ) : (
                    <div className="mt-3">
                      <ReviewResponseForm reviewId={r.id} author={r.authorDisplayName} action={respondToReviewAction.bind(null, r.id)} />
                    </div>
                  )}
                </li>
              )),
            )}
          </ul>
        </section>
      ) : null}

      {claims.length ? (
        <section aria-labelledby="claims-h" className="mt-10">
          <h2 id="claims-h" className="text-2xl font-bold">Claims under review</h2>
          <ul className="mt-2 list-disc pl-6">{claims.map((c) => <li key={c.id}>{c.organization.name}, submitted {c.createdAt.toLocaleDateString("en-US")}</li>)}</ul>
        </section>
      ) : null}

      <section id="add-listing" aria-labelledby="add-h" className="mt-10 scroll-mt-4 rounded-lg bg-surface p-6">
        <h2 id="add-h" className="text-2xl font-bold">Add your practice</h2>
        <p className="mb-4 mt-1">Not listed yet? Tell us about your practice. We review every submission before it&apos;s published.</p>
        <AddListingForm action={submitListing} categories={categories} />
      </section>
    </div>
  );
}
