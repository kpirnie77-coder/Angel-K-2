import type { PrismaClient, Subscription } from "@prisma/client";

/**
 * Refunds under the featured-listing terms (spec §7, stated on /advertise):
 *
 * - DOWNTIME: if a paying subscription goes more than 48 hours in one billing
 *   period without a featured position, we refund that share of the period's
 *   payment. Hours are measured exactly from the subscription's slot history.
 *   A period in which the subscriber's own payment was late is not refunded
 *   automatically; it is flagged for an admin to decide.
 * - NO_POSITION: checkout completed but every position was already taken
 *   (the checkout hold lapsed). Full refund, subscription cancelled.
 * - EARLY_END: an admin ends a subscription early. The unused part of the
 *   period is refunded.
 *
 * Every refund is recorded once per subscription, kind and period
 * (BillingRefund), so webhook retries and the daily job never pay twice.
 */
export const DOWNTIME_THRESHOLD_HOURS = 48;

export type RefundKind = "DOWNTIME" | "NO_POSITION" | "EARLY_END";

export type RefundResult = { status: "refunded"; id: string; amountCents: number } | { status: "unpaid" };

export type RefundDeps = {
  /** Refund `fraction` (0–1) of what was paid for the billing period starting at `periodStart`. */
  refund?: (a: { stripeSubscriptionId: string; periodStart: Date; fraction: number; idempotencyKey: string; reason: RefundKind }) => Promise<RefundResult>;
  /** Cancel immediately in Stripe, without Stripe's own proration credit (we refund explicitly). */
  cancelSubscription?: (stripeSubscriptionId: string) => Promise<unknown>;
  sendEmail: (m: { to: string; subject: string; text: string }) => Promise<void>;
};

const HOUR = 3_600_000;
const usd = (c: number) => `$${(c / 100).toFixed(2)}`;

type Interval = { startsAt: Date; endsAt: Date | null };

/**
 * Hours in [periodStart, min(periodEnd, until)] not covered by any of the
 * subscription's slots. Overlapping slots are merged.
 */
export function unavailableHours(period: { start: Date; end: Date }, slots: Interval[], until: Date) {
  const s = period.start.getTime();
  const e = Math.min(period.end.getTime(), until.getTime());
  if (e <= s) return 0;
  const clipped = slots
    .map((x) => [Math.max(s, x.startsAt.getTime()), Math.min(e, x.endsAt ? x.endsAt.getTime() : Infinity)] as const)
    .filter(([a, b]) => b > a)
    .sort((a, b) => a[0] - b[0]);
  let covered = 0;
  let curA = -1;
  let curB = -1;
  for (const [a, b] of clipped) {
    if (a > curB) {
      covered += curB - curA;
      curA = a;
      curB = b;
    } else curB = Math.max(curB, b);
  }
  covered += curB - curA;
  return (e - s - covered) / HOUR;
}

async function ownerOf(db: PrismaClient, organizationId: string) {
  const org = await db.organization.findUnique({ where: { id: organizationId }, select: { name: true, claimedBy: { select: { email: true } } } });
  return { name: org?.name ?? "your listing", email: org?.claimedBy?.email ?? null };
}

const adminEmail = () => (process.env.ADMIN_EMAILS ?? "").split(",")[0]?.trim() || null;

/**
 * Pay (or retry) one refund. Writes the ledger row before calling Stripe so a
 * crash can't lead to a second refund: the idempotency key is the row's key.
 */
async function pay(
  db: PrismaClient,
  deps: RefundDeps,
  sub: Subscription,
  r: { kind: RefundKind; period: { start: Date; end: Date }; fraction: number; hours?: number | null },
) {
  const where = { subscriptionId_kind_periodStart: { subscriptionId: sub.id, kind: r.kind, periodStart: r.period.start } };
  const existing = await db.billingRefund.findUnique({ where });
  if (existing && existing.status !== "FAILED") return existing;
  const fraction = Math.min(1, Math.max(0, r.fraction));
  const base = { periodEnd: r.period.end, unavailableHours: r.hours ?? null, fraction };
  const row = existing ?? (await db.billingRefund.create({ data: { subscriptionId: sub.id, kind: r.kind, periodStart: r.period.start, status: "FAILED", error: "not attempted yet", ...base } }));
  if (!deps.refund) return db.billingRefund.update({ where: { id: row.id }, data: { status: "FAILED", error: "Stripe is not configured" } });
  try {
    const res = await deps.refund({ stripeSubscriptionId: sub.stripeSubscriptionId, periodStart: r.period.start, fraction, idempotencyKey: `refund-${row.id}`, reason: r.kind });
    const done =
      res.status === "refunded"
        ? await db.billingRefund.update({ where: { id: row.id }, data: { status: "REFUNDED", stripeRefundId: res.id, amountCents: res.amountCents, error: null } })
        : await db.billingRefund.update({ where: { id: row.id }, data: { status: "UNPAID", error: null } });
    await db.auditLog.create({ data: { action: `refund.${done.status.toLowerCase()}`, entityType: "Subscription", entityId: sub.id, after: { kind: r.kind, periodStart: r.period.start.toISOString(), fraction, amountCents: done.amountCents } } });
    return done;
  } catch (e) {
    return db.billingRefund.update({ where: { id: row.id }, data: { status: "FAILED", error: e instanceof Error ? e.message.slice(0, 500) : String(e) } });
  }
}

/**
 * Check one billing period for downtime and refund it if over the threshold.
 * `until` is when the period stopped counting (its end, or the cancellation time).
 */
export async function settleDowntime(db: PrismaClient, deps: RefundDeps, sub: Subscription, period: { start: Date; end: Date }, until: Date) {
  const full = await db.billingRefund.findFirst({ where: { subscriptionId: sub.id, kind: "NO_POSITION", periodStart: period.start } });
  if (full) return { hours: 0, refund: null }; // already refunded in full
  const slots = await db.featuredSlot.findMany({ where: { subscriptionId: sub.id }, select: { startsAt: true, endsAt: true } });
  const hours = unavailableHours(period, slots, until);
  if (hours <= DOWNTIME_THRESHOLD_HOURS) return { hours, refund: null };
  const periodHours = (period.end.getTime() - period.start.getTime()) / HOUR;
  const fraction = periodHours > 0 ? hours / periodHours : 0;

  const lateInPeriod = sub.lastPastDueAt && sub.lastPastDueAt >= period.start && sub.lastPastDueAt < period.end;
  if (lateInPeriod) {
    const where = { subscriptionId_kind_periodStart: { subscriptionId: sub.id, kind: "DOWNTIME", periodStart: period.start } };
    const existing = await db.billingRefund.findUnique({ where });
    if (existing) return { hours, refund: existing };
    const row = await db.billingRefund.create({ data: { subscriptionId: sub.id, kind: "DOWNTIME", periodStart: period.start, periodEnd: period.end, unavailableHours: hours, fraction, status: "REVIEW" } });
    const admin = adminEmail();
    if (admin) {
      await deps.sendEmail({ to: admin, subject: "Refund decision needed: featured listing downtime", text: `A featured subscription had no position for ${Math.round(hours)} hours in the period starting ${period.start.toDateString()}, but its payment was late in that period, so it wasn't refunded automatically.\n\nDecide in Admin → Subscriptions.` });
    }
    return { hours, refund: row };
  }

  const refund = await pay(db, deps, sub, { kind: "DOWNTIME", period, fraction, hours });
  if (refund.status === "REFUNDED" && refund.amountCents) {
    const owner = await ownerOf(db, sub.organizationId);
    if (owner.email) {
      await deps.sendEmail({ to: owner.email, subject: "We've refunded part of your featured listing", text: `${owner.name} wasn't shown as featured for about ${Math.round(hours)} hours in the billing period that started ${period.start.toDateString()}. Under our terms, any gap over ${DOWNTIME_THRESHOLD_HOURS} hours is refunded, so we've refunded ${usd(refund.amountCents)} to your card. It usually appears within 5 to 10 business days.` });
    }
  }
  return { hours, refund };
}

/** Paid, but no free position: refund in full, cancel, and add the buyer to that page's waiting list. */
export async function refundNoPosition(db: PrismaClient, deps: RefundDeps, sub: Subscription, email: string | null, now = new Date()) {
  const period = { start: sub.currentPeriodStart ?? now, end: sub.currentPeriodEnd ?? now };
  const refund = await pay(db, deps, sub, { kind: "NO_POSITION", period, fraction: 1 });
  let canceled = false;
  if (deps.cancelSubscription) {
    try {
      await deps.cancelSubscription(sub.stripeSubscriptionId);
      canceled = true;
    } catch {
      canceled = false;
    }
  }
  if (email) {
    // Queued by when they bought, so they keep their place relative to anyone who joined later.
    const key = { organizationId: sub.organizationId, scopeType: sub.scopeType, scopeId: sub.scopeId };
    await db.featuredWaitlist.upsert({ where: { organizationId_scopeType_scopeId: key }, create: { ...key, email, createdAt: sub.createdAt }, update: { email, notifiedAt: null } });
  }
  return { refund, canceled };
}

/** Admin ends a subscription early: cancel now and refund the unused share of the period. */
export async function refundEarlyEnd(db: PrismaClient, deps: RefundDeps, sub: Subscription, now = new Date()) {
  if (!sub.currentPeriodStart || !sub.currentPeriodEnd) throw new Error("This subscription has no billing period on record.");
  const period = { start: sub.currentPeriodStart, end: sub.currentPeriodEnd };
  const total = period.end.getTime() - period.start.getTime();
  const fraction = total > 0 ? Math.max(0, period.end.getTime() - now.getTime()) / total : 0;
  if (!deps.cancelSubscription) throw new Error("Stripe is not configured.");
  await deps.cancelSubscription(sub.stripeSubscriptionId);
  return pay(db, deps, sub, { kind: "EARLY_END", period, fraction });
}

/** Daily: settle periods that ended without a renewal webhook, and retry failed refunds. */
export async function settleDueRefunds(db: PrismaClient, deps: RefundDeps, now = new Date()) {
  const due = await db.subscription.findMany({ where: { currentPeriodStart: { not: null }, currentPeriodEnd: { lt: new Date(now.getTime() - 6 * HOUR) } } });
  let settled = 0;
  const errors: string[] = [];
  for (const s of due) {
    try {
      const r = await settleDowntime(db, deps, s, { start: s.currentPeriodStart!, end: s.currentPeriodEnd! }, s.canceledAt && s.canceledAt < s.currentPeriodEnd! ? s.canceledAt : s.currentPeriodEnd!);
      if (r.refund) settled++;
    } catch (e) {
      errors.push(`${s.id}: ${e instanceof Error ? e.message.split("\n").pop() : String(e)}`);
    }
  }
  // Failed refunds are retried until 14 days after their period ends; after that they wait in Admin → Subscriptions.
  const failed = await db.billingRefund.findMany({ where: { status: "FAILED", periodEnd: { gt: new Date(now.getTime() - 14 * 24 * HOUR) } }, include: { subscription: true } });
  let retried = 0;
  for (const f of failed) {
    try {
      await pay(db, deps, f.subscription, { kind: f.kind as RefundKind, period: { start: f.periodStart, end: f.periodEnd }, fraction: f.fraction, hours: f.unavailableHours });
      retried++;
    } catch (e) {
      errors.push(`${f.id}: ${e instanceof Error ? e.message.split("\n").pop() : String(e)}`);
    }
  }
  return { settled, retried, errors };
}

/** Admin decision on a REVIEW row: refund it, or decline. */
export async function decideReviewRefund(db: PrismaClient, deps: RefundDeps, refundId: string, approve: boolean, actorId: string) {
  const row = await db.billingRefund.findUniqueOrThrow({ where: { id: refundId }, include: { subscription: true } });
  if (row.status !== "REVIEW") return row;
  if (!approve) return db.billingRefund.update({ where: { id: row.id }, data: { status: "DECLINED", decidedById: actorId } });
  await db.billingRefund.update({ where: { id: row.id }, data: { status: "FAILED", error: "approved by admin", decidedById: actorId } });
  return pay(db, deps, row.subscription, { kind: row.kind as RefundKind, period: { start: row.periodStart, end: row.periodEnd }, fraction: row.fraction, hours: row.unavailableHours });
}
