/**
 * Featured-listing lifecycle against a real Postgres (DATABASE_URL), with Stripe
 * objects simulated. Creates clearly fake test rows and deletes them afterwards.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type Stripe from "stripe";
import { prisma } from "@/lib/db";
import { availability, getFeatured, holdSlot, SLOTS_PER_SCOPE, type Scope } from "@/lib/featured";
import { handleStripeEvent, reconcileSubscriptions, type WebhookDeps } from "@/lib/stripe-webhook";

const run = process.env.DATABASE_URL ? describe : describe.skip;
const TAG = `vitest-${Date.now()}`;
const scope: Scope = { scopeType: "CATEGORY_CITY", scopeId: `${TAG}-cat:${TAG}-city` };

let now = new Date("2026-12-10T12:00:00Z");
const sent: { to: string; subject: string }[] = [];
const subs = new Map<string, Stripe.Subscription>();
const deps: WebhookDeps = {
  retrieveSubscription: async (id) => subs.get(id)!,
  sendEmail: async (m) => void sent.push(m),
  now: () => now,
};

function fakeSub(id: string, status: Stripe.Subscription.Status, end: Date): Stripe.Subscription {
  return {
    id,
    status,
    cancel_at_period_end: false,
    canceled_at: null,
    items: { data: [{ current_period_start: Math.floor(now.getTime() / 1000), current_period_end: Math.floor(end.getTime() / 1000), price: { id: "price_test", recurring: { interval: "month" } } }] },
  } as unknown as Stripe.Subscription;
}
let n = 0;
const event = (type: string, object: unknown, id = `evt_${TAG}_${++n}`) => ({ id, type, data: { object } }) as unknown as Stripe.Event;

const orgIds: string[] = [];
async function makeOrg(i: number) {
  const user = await prisma.user.create({ data: { email: `${TAG}-${i}@example.test` } });
  const org = await prisma.organization.create({
    data: { slug: `${TAG}-org-${i}`, name: `Test Org ${i}`, entityType: "FIRM", city: "Testville", county: "Test", status: "PUBLISHED", claimedByUserId: user.id, isClaimed: true },
  });
  orgIds.push(org.id);
  return org;
}

run("featured listing lifecycle", () => {
  let orgs: Awaited<ReturnType<typeof makeOrg>>[] = [];
  beforeAll(async () => {
    orgs = await Promise.all([1, 2, 3, 4].map(makeOrg));
  });
  afterAll(async () => {
    await prisma.featuredSlot.deleteMany({ where: { scopeId: scope.scopeId } });
    await prisma.featuredWaitlist.deleteMany({ where: { scopeId: scope.scopeId } });
    await prisma.subscription.deleteMany({ where: { organizationId: { in: orgIds } } });
    await prisma.auditLog.deleteMany({ where: { entityId: { in: orgIds } } });
    await prisma.organization.deleteMany({ where: { id: { in: orgIds } } });
    await prisma.user.deleteMany({ where: { email: { startsWith: TAG } } });
    await prisma.stripeEvent.deleteMany({ where: { id: { startsWith: `evt_${TAG}` } } });
    await prisma.$disconnect();
  });

  async function buy(orgIndex: number) {
    const org = orgs[orgIndex];
    const hold = await holdSlot(scope, org.id);
    expect(hold).not.toBeNull();
    const subId = `sub_${TAG}_${orgIndex}`;
    subs.set(subId, fakeSub(subId, "active", new Date(now.getTime() + 30 * 864e5)));
    const session = { mode: "subscription", subscription: subId, customer: `cus_${TAG}_${orgIndex}`, metadata: { organizationId: org.id, scopeType: scope.scopeType, scopeId: scope.scopeId, slotId: hold!.id } };
    const evt = event("checkout.session.completed", session);
    expect(await handleStripeEvent(prisma, evt, deps)).toEqual({ activated: true });
    return { subId, evt };
  }

  it("activates a held slot on checkout and renders it", async () => {
    const { evt } = await buy(0);
    const featured = await getFeatured(scope);
    expect(featured.map((o) => o.id)).toEqual([orgs[0].id]);
    expect((await prisma.organization.findUnique({ where: { id: orgs[0].id } }))?.featuredTier).toBe("FEATURED");
    // Redelivery of the same event is a no-op.
    expect(await handleStripeEvent(prisma, evt, deps)).toEqual({ duplicate: true });
    expect(await prisma.featuredSlot.count({ where: { scopeId: scope.scopeId, subscriptionId: { not: null } } })).toBe(1);
  });

  it("caps each page at three positions and rotates fairly", async () => {
    await buy(1);
    await buy(2);
    expect((await availability(scope)).free).toBe(0);
    expect(await holdSlot(scope, orgs[3].id)).toBeNull();
    const seen = new Set<string>();
    for (let i = 0; i < SLOTS_PER_SCOPE; i++) seen.add((await getFeatured(scope))[0].id);
    expect(seen.size).toBe(SLOTS_PER_SCOPE); // each position took a turn at the top
    await prisma.featuredWaitlist.create({ data: { organizationId: orgs[3].id, ...scope, email: `${TAG}-4@example.test` } });
  });

  it("keeps a past-due listing for 7 days, then releases it and emails the waiting list", async () => {
    const subId = `sub_${TAG}_0`;
    await handleStripeEvent(prisma, event("customer.subscription.updated", fakeSub(subId, "past_due", new Date(now.getTime() + 30 * 864e5))), deps);
    expect((await prisma.organization.findUnique({ where: { id: orgs[0].id } }))?.featuredTier).toBe("FEATURED");

    now = new Date(now.getTime() + 8 * 864e5);
    await reconcileSubscriptions(prisma, deps);
    expect((await prisma.organization.findUnique({ where: { id: orgs[0].id } }))?.featuredTier).toBe("NONE");
    expect((await getFeatured(scope, { countImpression: false, now })).map((o) => o.id)).not.toContain(orgs[0].id);
    expect(sent.some((m) => m.to === `${TAG}-4@example.test` && /featured spot just opened/i.test(m.subject))).toBe(true);
  });

  it("gives the position back when a past-due subscriber pays and a position is free", async () => {
    const subId = `sub_${TAG}_0`;
    await handleStripeEvent(prisma, event("customer.subscription.updated", fakeSub(subId, "active", new Date(now.getTime() + 30 * 864e5))), deps);
    expect((await getFeatured(scope, { countImpression: false, now })).map((o) => o.id)).toContain(orgs[0].id);
  });

  it("reverts on cancellation", async () => {
    const subId = `sub_${TAG}_1`;
    await handleStripeEvent(prisma, event("customer.subscription.deleted", fakeSub(subId, "canceled", now)), deps);
    expect((await prisma.organization.findUnique({ where: { id: orgs[1].id } }))?.featuredTier).toBe("NONE");
    expect((await getFeatured(scope, { countImpression: false, now })).map((o) => o.id)).not.toContain(orgs[1].id);
    expect((await availability(scope, now)).free).toBe(1);
  });

  it("sends a dunning email on payment failure", async () => {
    const before = sent.length;
    await handleStripeEvent(prisma, event("invoice.payment_failed", { parent: { subscription_details: { subscription: `sub_${TAG}_2` } }, customer_email: null }), deps);
    expect(sent.slice(before).some((m) => m.to === `${TAG}-3@example.test` && /payment problem/i.test(m.subject))).toBe(true);
  });
});
