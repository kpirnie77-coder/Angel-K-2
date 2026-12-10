/**
 * Featured-listing refunds (spec §7) against a real Postgres, with Stripe simulated:
 * exact downtime, the 48-hour threshold, idempotency, late-payment review,
 * no-position refunds and renewal settlement through the webhook.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type Stripe from "stripe";
import type { Subscription } from "@prisma/client";
import { prisma } from "@/lib/db";
import { decideReviewRefund, refundEarlyEnd, settleDowntime, settleDueRefunds, unavailableHours, type RefundDeps } from "@/lib/refunds";
import { handleStripeEvent, type WebhookDeps } from "@/lib/stripe-webhook";

const H = 3_600_000;
const t0 = new Date("2027-01-01T00:00:00Z");
const at = (h: number) => new Date(t0.getTime() + h * H);
const period = { start: t0, end: at(720) }; // 30 days

describe("unavailableHours", () => {
  it("counts uncovered hours exactly and merges overlaps", () => {
    expect(unavailableHours(period, [{ startsAt: at(-5), endsAt: null }], at(720))).toBe(0);
    expect(unavailableHours(period, [{ startsAt: at(0), endsAt: at(100) }, { startsAt: at(150), endsAt: null }], at(720))).toBe(50);
    expect(unavailableHours(period, [{ startsAt: at(0), endsAt: at(100) }, { startsAt: at(50), endsAt: at(120) }], at(200))).toBe(80);
    expect(unavailableHours(period, [], at(30))).toBe(30); // only counts up to `until`
    expect(unavailableHours(period, [], at(-1))).toBe(0);
  });
});

const TAG = `vitest-refund-${Date.now()}`;
const calls: { fraction: number; key: string; reason: string }[] = [];
const mail: { to: string; subject: string }[] = [];
let failNext = false;
const deps: RefundDeps = {
  refund: async (a) => {
    if (failNext) {
      failNext = false;
      throw new Error("card_declined");
    }
    calls.push({ fraction: a.fraction, key: a.idempotencyKey, reason: a.reason });
    return { status: "refunded", id: `re_${calls.length}`, amountCents: Math.round(5000 * a.fraction) };
  },
  cancelSubscription: async () => undefined,
  sendEmail: async (m) => void mail.push(m),
};

describe("refunds", () => {
  let orgId = "";
  let n = 0;
  beforeAll(async () => {
    const user = await prisma.user.create({ data: { email: `${TAG}@example.test` } });
    const org = await prisma.organization.create({ data: { slug: `${TAG}-org`, name: `${TAG} Law`, entityType: "FIRM", city: "Boise", county: "Ada", status: "PUBLISHED", isClaimed: true, claimedByUserId: user.id } });
    orgId = org.id;
  });
  afterAll(async () => {
    await prisma.featuredSlot.deleteMany({ where: { scopeId: { startsWith: TAG } } });
    await prisma.featuredWaitlist.deleteMany({ where: { scopeId: { startsWith: TAG } } });
    await prisma.subscription.deleteMany({ where: { organizationId: orgId } });
    await prisma.auditLog.deleteMany({ where: { OR: [{ entityId: orgId }, { action: { startsWith: "refund." }, after: { path: ["kind"], not: "" } }] } });
    await prisma.organization.deleteMany({ where: { id: orgId } });
    await prisma.user.deleteMany({ where: { email: { startsWith: TAG } } });
    await prisma.stripeEvent.deleteMany({ where: { id: { startsWith: `evt_${TAG}` } } });
  });

  async function sub(extra: Partial<Subscription> = {}) {
    const i = ++n;
    return prisma.subscription.create({
      data: { organizationId: orgId, stripeSubscriptionId: `sub_${TAG}_${i}`, stripeCustomerId: "cus_x", stripePriceId: "price_x", status: "active", scopeType: "CITY", scopeId: `${TAG}-${i}`, currentPeriodStart: period.start, currentPeriodEnd: period.end, monthlyAmountCents: 5000, ...extra },
    });
  }
  const slot = (s: Subscription, from: number, to: number | null, position = 1) =>
    prisma.featuredSlot.create({ data: { scopeType: s.scopeType, scopeId: s.scopeId, position, organizationId: orgId, subscriptionId: s.id, startsAt: at(from), endsAt: to === null ? null : at(to) } });

  it("refunds nothing at or under 48 hours", async () => {
    const s = await sub();
    await slot(s, 0, 100);
    await slot(s, 148, null, 2);
    const r = await settleDowntime(prisma, deps, s, period, period.end);
    expect(r.hours).toBe(48);
    expect(r.refund).toBeNull();
  });

  it("refunds the unavailable share once, and tells the owner", async () => {
    const s = await sub();
    await slot(s, 0, 100);
    await slot(s, 172, null, 2); // 72 hours without a position
    const before = calls.length;
    const r = await settleDowntime(prisma, deps, s, period, period.end);
    expect(r.refund?.status).toBe("REFUNDED");
    expect(r.refund?.fraction).toBeCloseTo(72 / 720);
    expect(r.refund?.amountCents).toBe(500);
    expect(mail.at(-1)?.subject).toMatch(/refunded part/);
    await settleDowntime(prisma, deps, s, period, period.end);
    await settleDueRefunds(prisma, deps, at(800));
    expect(calls.length - before).toBe(1); // never twice
  });

  it("retries a failed refund with the same idempotency key", async () => {
    const s = await sub();
    failNext = true;
    const r = await settleDowntime(prisma, deps, s, period, period.end);
    expect(r.refund?.status).toBe("FAILED");
    expect(r.refund?.error).toBe("card_declined");
    await settleDueRefunds(prisma, deps, at(721));
    const row = await prisma.billingRefund.findFirstOrThrow({ where: { subscriptionId: s.id } });
    expect(row.status).toBe("REFUNDED");
    expect(calls.at(-1)?.key).toBe(`refund-${row.id}`);
    expect(row.fraction).toBe(1); // no position all period
  });

  it("sends periods with a late payment to an admin instead", async () => {
    const s = await sub({ lastPastDueAt: at(200) });
    const before = calls.length;
    const r = await settleDowntime(prisma, deps, s, period, period.end);
    expect(r.refund?.status).toBe("REVIEW");
    expect(calls.length).toBe(before);
    const decided = await decideReviewRefund(prisma, deps, r.refund!.id, false, "admin");
    expect(decided.status).toBe("DECLINED");
  });

  it("refunds the unused part when an admin ends early", async () => {
    const s = await sub();
    await slot(s, 0, null);
    const r = await refundEarlyEnd(prisma, deps, s, at(540));
    expect(r.status).toBe("REFUNDED");
    expect(r.fraction).toBeCloseTo(180 / 720);
  });

  it("refunds in full and waitlists a buyer who paid when every position was taken", async () => {
    const scopeId = `${TAG}-full`;
    for (const p of [1, 2, 3]) await prisma.featuredSlot.create({ data: { scopeType: "CITY", scopeId, position: p, organizationId: orgId, startsAt: at(-10) } });
    const stripeSub = { id: `sub_${TAG}_full`, status: "active", cancel_at_period_end: false, canceled_at: null, items: { data: [{ current_period_start: t0.getTime() / 1000, current_period_end: period.end.getTime() / 1000, price: { id: "price_x", recurring: { interval: "month" } } }] } } as unknown as Stripe.Subscription;
    const wdeps: WebhookDeps = { ...deps, retrieveSubscription: async () => stripeSub, now: () => at(1) } as WebhookDeps;
    const evt = { id: `evt_${TAG}_full`, type: "checkout.session.completed", data: { object: { mode: "subscription", subscription: stripeSub.id, customer: "cus_x", metadata: { organizationId: orgId, scopeType: "CITY", scopeId } } } } as unknown as Stripe.Event;
    expect(await handleStripeEvent(prisma, evt, wdeps)).toEqual({ activated: false });
    const row = await prisma.subscription.findUniqueOrThrow({ where: { stripeSubscriptionId: stripeSub.id }, include: { refunds: true } });
    expect(row.refunds.map((r) => [r.kind, r.status, r.fraction])).toEqual([["NO_POSITION", "REFUNDED", 1]]);
    expect(await prisma.featuredWaitlist.count({ where: { scopeId, organizationId: orgId } })).toBe(1);
    expect(mail.at(-1)?.subject).toMatch(/refunded/);
    // The cancellation webhook doesn't add a downtime refund on top.
    const cancel = { id: `evt_${TAG}_cancel`, type: "customer.subscription.deleted", data: { object: { ...stripeSub, status: "canceled", canceled_at: at(200).getTime() / 1000 } } } as unknown as Stripe.Event;
    await handleStripeEvent(prisma, cancel, { ...wdeps, now: () => at(200) });
    expect(await prisma.billingRefund.count({ where: { subscriptionId: row.id } })).toBe(1);
  });

  it("settles the old period when a renewal arrives", async () => {
    const s = await sub();
    await slot(s, 100, null); // first 100 hours without a position
    const renewed = { id: s.stripeSubscriptionId, status: "active", cancel_at_period_end: false, canceled_at: null, items: { data: [{ current_period_start: period.end.getTime() / 1000, current_period_end: at(1440).getTime() / 1000, price: { id: "price_x" } }] } } as unknown as Stripe.Subscription;
    const evt = { id: `evt_${TAG}_renew`, type: "customer.subscription.updated", data: { object: renewed } } as unknown as Stripe.Event;
    await handleStripeEvent(prisma, evt, { ...deps, retrieveSubscription: async () => renewed, now: () => at(721) } as WebhookDeps);
    const r = await prisma.billingRefund.findFirstOrThrow({ where: { subscriptionId: s.id } });
    expect([r.kind, r.status, r.periodStart.toISOString()]).toEqual(["DOWNTIME", "REFUNDED", t0.toISOString()]);
    expect(r.unavailableHours).toBe(100);
    expect((await prisma.subscription.findUniqueOrThrow({ where: { id: s.id } })).currentPeriodStart?.toISOString()).toBe(period.end.toISOString());
  });
});
