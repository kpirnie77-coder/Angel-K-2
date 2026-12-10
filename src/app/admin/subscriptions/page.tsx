import Link from "next/link";
import { prisma } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { describeScope, scopePath, SLOTS_PER_SCOPE } from "@/lib/featured";
import { endSlot } from "../actions";
import { decideRefund, endWithRefund } from "./actions";
import { DOWNTIME_THRESHOLD_HOURS } from "@/lib/refunds";

export const metadata = { title: "Subscriptions" };
export const dynamic = "force-dynamic";

export default async function Subscriptions({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  const now = new Date();
  const [subs, slots, waitlist, refunds] = await Promise.all([
    prisma.subscription.findMany({ orderBy: { createdAt: "desc" }, take: 200, include: { organization: { select: { id: true, name: true } } } }),
    prisma.featuredSlot.findMany({ where: { subscriptionId: { not: null }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] }, orderBy: [{ scopeType: "asc" }, { scopeId: "asc" }, { position: "asc" }], include: { organization: { select: { name: true } } } }),
    prisma.featuredWaitlist.findMany({ where: { notifiedAt: null }, orderBy: { createdAt: "asc" }, include: { organization: { select: { name: true } } } }),
    prisma.billingRefund.findMany({ orderBy: { createdAt: "desc" }, take: 100, include: { subscription: { include: { organization: { select: { name: true } } } } } }),
  ]);
  const KIND: Record<string, string> = { DOWNTIME: `No position for more than ${DOWNTIME_THRESHOLD_HOURS} hours`, NO_POSITION: "Paid, but every position was taken", EARLY_END: "Ended early by an admin" };
  const STATUS: Record<string, string> = { REFUNDED: "Refunded", FAILED: "Failed, retrying daily", REVIEW: "Needs your decision", UNPAID: "Nothing was paid for this period", DECLINED: "Declined" };
  const MSG: Record<string, [string, boolean]> = {
    ended: [`Placement ended. The subscription keeps running; if it goes more than ${DOWNTIME_THRESHOLD_HOURS} hours without a position this period, that share is refunded automatically.`, true],
    "ended-refunded": ["Subscription cancelled and the unused part of the period refunded.", true],
    refunded: ["Refund sent.", true],
    declined: ["Refund declined.", true],
    confirm: ["Tick the confirmation box to end a subscription early.", false],
    "end-failed": ["Couldn't cancel the subscription in Stripe. Nothing was refunded. Try again or cancel it in Stripe.", false],
    "refund-failed": ["The refund didn't go through. It's listed below with the error and will be retried daily.", false],
  };
  const m = msg ? MSG[msg] : undefined;
  const usd = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
  const live = subs.filter((s) => ["active", "trialing", "past_due"].includes(s.status));
  const labels = new Map<string, string>();
  for (const s of [...subs, ...slots, ...waitlist]) if (!labels.has(`${s.scopeType}|${s.scopeId}`)) labels.set(`${s.scopeType}|${s.scopeId}`, await describeScope(s));
  const L = (s: { scopeType: string; scopeId: string }) => labels.get(`${s.scopeType}|${s.scopeId}`) ?? s.scopeId;

  return (
    <div>
      <h1 className="text-3xl font-bold">Subscriptions</h1>
      <p className="mt-2 text-lg">{live.length} active · {usd(live.reduce((n, s) => n + s.monthlyAmountCents, 0))} monthly recurring revenue · mirrored from Stripe by webhook</p>
      {m ? <p role={m[1] ? "status" : "alert"} className={`mt-4 rounded-lg border-2 p-3 font-semibold ${m[1] ? "border-success" : "border-danger"}`}>{m[0]}</p> : null}

      <section aria-labelledby="slots-h" className="mt-8">
        <h2 id="slots-h" className="text-2xl font-bold">Live featured positions</h2>
        <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Live featured positions table">
          <table className="mt-3 w-full min-w-[640px] text-left">
            <caption className="sr-only">Featured positions currently shown, by page. Each page has {SLOTS_PER_SCOPE}.</caption>
            <thead><tr className="border-b-2 border-border"><th scope="col" className="py-2 pr-4">Page</th><th scope="col" className="py-2 pr-4">Position</th><th scope="col" className="py-2 pr-4">Listing</th><th scope="col" className="py-2 pr-4">Times shown first</th><th scope="col" className="py-2"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {slots.map((s) => (
                <tr key={s.id} className="border-b border-border">
                  <td className="py-2 pr-4"><Link href={scopePath(s)} className="link">{L(s)}</Link></td>
                  <td className="py-2 pr-4">{s.position} of {SLOTS_PER_SCOPE}</td>
                  <td className="py-2 pr-4">{s.organization?.name}</td>
                  <td className="py-2 pr-4">{s.impressions.toLocaleString()}</td>
                  <td className="py-2"><form action={endSlot}><input type="hidden" name="slotId" value={s.id} /><Button type="submit" variant="outline" size="sm">End placement<span className="sr-only"> for {s.organization?.name} on {L(s)}</span></Button></form></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!slots.length ? <p className="mt-2">No live featured positions.</p> : null}
        </div>
      </section>

      <section aria-labelledby="subs-h" className="mt-10">
        <h2 id="subs-h" className="text-2xl font-bold">All subscriptions</h2>
        <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Subscriptions table">
          <table className="mt-3 w-full min-w-[720px] text-left text-sm">
            <caption className="sr-only">Latest 200 subscriptions</caption>
            <thead><tr className="border-b-2 border-border"><th scope="col" className="py-2 pr-4">Listing</th><th scope="col" className="py-2 pr-4">Page</th><th scope="col" className="py-2 pr-4">Status</th><th scope="col" className="py-2 pr-4">Monthly</th><th scope="col" className="py-2 pr-4">Period ends</th><th scope="col" className="py-2 pr-4">Stripe</th><th scope="col" className="py-2"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {subs.map((s) => (
                <tr key={s.id} className="border-b border-border">
                  <td className="py-2 pr-4"><Link href={`/admin/listings/${s.organization.id}`} className="link">{s.organization.name}</Link></td>
                  <td className="py-2 pr-4">{L(s)}</td>
                  <td className="py-2 pr-4">{s.status.replace("_", " ")}{s.cancelAtPeriodEnd ? " (cancels at period end)" : ""}</td>
                  <td className="py-2 pr-4">{usd(s.monthlyAmountCents)}</td>
                  <td className="py-2 pr-4">{s.currentPeriodEnd?.toLocaleDateString("en-US") ?? "—"}</td>
                  <td className="py-2"><a href={`https://dashboard.stripe.com/${process.env.STRIPE_SECRET_KEY?.startsWith("sk_test") ? "test/" : ""}subscriptions/${s.stripeSubscriptionId}`} className="link" rel="noopener">Open<span className="sr-only"> {s.organization.name} subscription</span> in Stripe<span className="sr-only"> (external site)</span></a></td>
                  <td className="py-2">
                    {["active", "trialing", "past_due"].includes(s.status) ? (
                      <details>
                        <summary className="cursor-pointer font-semibold">End early<span className="sr-only"> for {s.organization.name}</span></summary>
                        <form action={endWithRefund} className="mt-2 max-w-xs space-y-2">
                          <input type="hidden" name="subscriptionId" value={s.id} />
                          <div className="flex items-start gap-2">
                            <input type="checkbox" id={`confirm-${s.id}`} name="confirm" className="mt-1 h-5 w-5" required />
                            <label htmlFor={`confirm-${s.id}`}>Cancel now in Stripe and refund the unused part of this period</label>
                          </div>
                          <Button type="submit" variant="outline" size="sm">End and refund<span className="sr-only"> {s.organization.name}</span></Button>
                        </form>
                      </details>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="refunds-h" className="mt-10">
        <h2 id="refunds-h" className="scroll-mt-4 text-2xl font-bold">Refunds</h2>
        <p className="mt-1 text-muted-foreground">Sent automatically under the featured-listing terms. A period in which the subscriber paid late is never refunded automatically: decide those here.</p>
        {refunds.length ? (
          <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Refunds table">
            <table className="mt-3 w-full min-w-[760px] text-left text-sm">
              <caption className="sr-only">Latest 100 refunds</caption>
              <thead><tr className="border-b-2 border-border"><th scope="col" className="py-2 pr-4">Listing</th><th scope="col" className="py-2 pr-4">Reason</th><th scope="col" className="py-2 pr-4">Billing period</th><th scope="col" className="py-2 pr-4">Share</th><th scope="col" className="py-2 pr-4">Amount</th><th scope="col" className="py-2">Status</th></tr></thead>
              <tbody>
                {refunds.map((r) => (
                  <tr key={r.id} className="border-b border-border align-top">
                    <td className="py-2 pr-4">{r.subscription.organization.name}</td>
                    <td className="py-2 pr-4">{KIND[r.kind] ?? r.kind}{r.unavailableHours ? ` (${Math.round(r.unavailableHours)} hours)` : ""}</td>
                    <td className="py-2 pr-4">{r.periodStart.toLocaleDateString("en-US")} to {r.periodEnd.toLocaleDateString("en-US")}</td>
                    <td className="py-2 pr-4">{Math.round(r.fraction * 100)}%</td>
                    <td className="py-2 pr-4">{r.amountCents != null ? usd(r.amountCents) : "—"}</td>
                    <td className="py-2">
                      {STATUS[r.status] ?? r.status}
                      {r.error && r.status === "FAILED" ? <span className="block text-muted-foreground">{r.error}</span> : null}
                      {r.status === "REVIEW" ? (
                        <div className="mt-2 flex flex-wrap gap-2">
                          <form action={decideRefund}><input type="hidden" name="refundId" value={r.id} /><input type="hidden" name="decision" value="approve" /><Button type="submit" size="sm">Refund<span className="sr-only"> {r.subscription.organization.name}</span></Button></form>
                          <form action={decideRefund}><input type="hidden" name="refundId" value={r.id} /><input type="hidden" name="decision" value="decline" /><Button type="submit" size="sm" variant="outline">Decline<span className="sr-only"> refund for {r.subscription.organization.name}</span></Button></form>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="mt-2">No refunds yet.</p>}
      </section>

      <section aria-labelledby="wait-h" className="mt-10">
        <h2 id="wait-h" className="text-2xl font-bold">Waiting list</h2>
        {waitlist.length ? (
          <ol className="mt-2 list-decimal space-y-1 pl-6">{waitlist.map((w) => <li key={w.id}>{w.organization.name}: {L(w)} (since {w.createdAt.toLocaleDateString("en-US")})</li>)}</ol>
        ) : <p className="mt-2">Nobody is waiting.</p>}
      </section>
    </div>
  );
}
