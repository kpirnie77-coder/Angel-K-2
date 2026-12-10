import type Stripe from "stripe";
import type { PrismaClient, SlotScopeType } from "@prisma/client";
import { PAST_DUE_GRACE_DAYS, describeScope, freePosition, releaseSubscriptionSlots, scopePath } from "@/lib/featured";
import { PRICES } from "@/lib/stripe";
import { siteUrl } from "@/lib/utils";
import { refundNoPosition, settleDowntime, settleDueRefunds, type RefundDeps } from "@/lib/refunds";

export type WebhookDeps = {
  retrieveSubscription: (id: string) => Promise<Stripe.Subscription>;
  sendEmail: (m: { to: string; subject: string; text: string }) => Promise<void>;
  now?: () => Date;
} & Pick<RefundDeps, "refund" | "cancelSubscription">;

const LIVE = new Set(["active", "trialing"]);
const ENDED = new Set(["canceled", "unpaid", "incomplete_expired"]);

/** In API 2025-03-31+ billing periods live on subscription items; older versions had them on the subscription. */
export function periodOf(sub: Stripe.Subscription) {
  const item = sub.items?.data?.[0] as (Stripe.SubscriptionItem & { current_period_start?: number; current_period_end?: number }) | undefined;
  const legacy = sub as unknown as { current_period_start?: number; current_period_end?: number };
  const start = item?.current_period_start ?? legacy.current_period_start;
  const end = item?.current_period_end ?? legacy.current_period_end;
  return { start: start ? new Date(start * 1000) : null, end: end ? new Date(end * 1000) : null };
}

function idOf(v: string | { id: string } | null | undefined) {
  return typeof v === "string" ? v : (v?.id ?? null);
}

/** Recalculate an organization's featured flag from all of its subscriptions. */
export async function recomputeFeatured(db: PrismaClient, organizationId: string, now = new Date()) {
  const subs = await db.subscription.findMany({ where: { organizationId } });
  const grace = PAST_DUE_GRACE_DAYS * 864e5;
  const live = subs.filter((s) => LIVE.has(s.status) || (s.status === "past_due" && (!s.pastDueSince || now.getTime() - s.pastDueSince.getTime() < grace)));
  const until = live.reduce<Date | null>((m, s) => (s.currentPeriodEnd && (!m || s.currentPeriodEnd > m) ? s.currentPeriodEnd : m), null);
  await db.organization.update({
    where: { id: organizationId },
    data: live.length ? { featuredTier: "FEATURED", featuredUntil: until } : { featuredTier: "NONE", featuredUntil: null, stripeSubscriptionId: null },
  });
  return live.length > 0;
}

async function ownerEmail(db: PrismaClient, organizationId: string) {
  const org = await db.organization.findUnique({ where: { id: organizationId }, select: { name: true, claimedBy: { select: { email: true } } } });
  return { name: org?.name ?? "your listing", email: org?.claimedBy?.email ?? null };
}

async function notifyWaitlist(db: PrismaClient, deps: WebhookDeps, entries: { email: string; scopeType: SlotScopeType; scopeId: string }[]) {
  for (const w of entries) {
    const label = await describeScope(w);
    await deps.sendEmail({
      to: w.email,
      subject: "A featured spot just opened on IdahoLegal.org",
      text: `A featured position opened for: ${label}.\n\nYou were first on the waiting list. To claim it, sign in and choose it on the advertise page:\n${siteUrl("/advertise")}\n\nYou have not been charged. Positions go to whoever completes checkout first.`,
    });
  }
}

async function syncSubscription(db: PrismaClient, deps: WebhookDeps, sub: Stripe.Subscription) {
  const now = deps.now?.() ?? new Date();
  const row = await db.subscription.findUnique({ where: { stripeSubscriptionId: sub.id } });
  if (!row) return { ignored: "unknown subscription" };
  const { start, end } = periodOf(sub);
  const pastDueSince = sub.status === "past_due" ? (row.pastDueSince ?? now) : null;
  // A renewal starts a new period: settle downtime for the one that just ended first.
  if (row.currentPeriodStart && row.currentPeriodEnd && start && start > row.currentPeriodStart) {
    await settleDowntime(db, deps, row, { start: row.currentPeriodStart, end: row.currentPeriodEnd }, row.currentPeriodEnd);
  }
  const updated = await db.subscription.update({
    where: { id: row.id },
    data: {
      status: sub.status,
      currentPeriodStart: start ?? row.currentPeriodStart,
      currentPeriodEnd: end ?? row.currentPeriodEnd,
      cancelAtPeriodEnd: sub.cancel_at_period_end,
      pastDueSince,
      lastPastDueAt: sub.status === "past_due" && row.status !== "past_due" ? now : row.lastPastDueAt,
      canceledAt: ENDED.has(sub.status) ? (sub.canceled_at ? new Date(sub.canceled_at * 1000) : now) : null,
    },
  });
  if (ENDED.has(sub.status)) {
    const notified = await releaseSubscriptionSlots(db, row.id, now);
    await notifyWaitlist(db, deps, notified);
    // Downtime earlier in the period still counts when the subscription ends early.
    if (!ENDED.has(row.status) && updated.currentPeriodStart && updated.currentPeriodEnd) {
      await settleDowntime(db, deps, updated, { start: updated.currentPeriodStart, end: updated.currentPeriodEnd }, updated.canceledAt ?? now);
    }
  } else if (LIVE.has(sub.status)) {
    // A subscriber who pays after the past-due grace period gets a position back if one is free.
    const hasSlot = await db.featuredSlot.count({ where: { subscriptionId: row.id, OR: [{ endsAt: null }, { endsAt: { gt: now } }] } });
    if (!hasSlot) {
      const position = await freePosition(db, { scopeType: row.scopeType, scopeId: row.scopeId }, now);
      if (position !== null) await db.featuredSlot.create({ data: { scopeType: row.scopeType, scopeId: row.scopeId, position, organizationId: row.organizationId, subscriptionId: row.id, startsAt: now } });
    }
  }
  await recomputeFeatured(db, row.organizationId, now);
  return { status: sub.status };
}

/**
 * Apply one Stripe event. Idempotent: the event id is recorded first and a
 * repeat delivery is acknowledged without side effects. If handling throws,
 * the record is removed so Stripe's retry can run it again.
 */
export async function handleStripeEvent(db: PrismaClient, event: Stripe.Event, deps: WebhookDeps) {
  try {
    await db.stripeEvent.create({ data: { id: event.id, type: event.type } });
  } catch {
    return { duplicate: true };
  }
  try {
    return await apply(db, event, deps);
  } catch (e) {
    await db.stripeEvent.delete({ where: { id: event.id } }).catch(() => undefined);
    throw e;
  }
}

async function apply(db: PrismaClient, event: Stripe.Event, deps: WebhookDeps) {
  const now = deps.now?.() ?? new Date();
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.mode !== "subscription") return { ignored: "not a subscription" };
      const md = session.metadata ?? {};
      const organizationId = md.organizationId;
      const subId = idOf(session.subscription);
      const customerId = idOf(session.customer);
      if (!organizationId || !subId || !customerId) return { ignored: "missing metadata" };

      const sub = await deps.retrieveSubscription(subId);
      const { start, end } = periodOf(sub);
      const priceId = sub.items.data[0]?.price.id ?? "";
      const annual = sub.items.data[0]?.price.recurring?.interval === "year";
      const scopeType = (md.scopeType ?? "STATE") as SlotScopeType;
      const scopeId = md.scopeId ?? "idaho";

      const subscription = await db.subscription.upsert({
        where: { stripeSubscriptionId: subId },
        create: {
          organizationId,
          stripeSubscriptionId: subId,
          stripeCustomerId: customerId,
          stripePriceId: priceId,
          status: sub.status,
          scopeType,
          scopeId,
          currentPeriodStart: start,
          currentPeriodEnd: end,
          cancelAtPeriodEnd: sub.cancel_at_period_end,
          monthlyAmountCents: annual ? PRICES.annual.monthlyCents : PRICES.monthly.monthlyCents,
        },
        update: { status: sub.status, currentPeriodStart: start, currentPeriodEnd: end },
      });

      // Convert the checkout hold into a live slot. If the hold lapsed and the
      // position was taken, use any other free position in the same scope.
      const hold = md.slotId ? await db.featuredSlot.findUnique({ where: { id: md.slotId } }) : null;
      let slotId: string | null = null;
      if (hold && hold.organizationId === organizationId && !hold.subscriptionId) {
        const clash = await db.featuredSlot.findFirst({ where: { scopeType, scopeId, position: hold.position, id: { not: hold.id }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] } });
        if (!clash) {
          await db.featuredSlot.update({ where: { id: hold.id }, data: { subscriptionId: subscription.id, endsAt: null } });
          slotId = hold.id;
        }
      }
      if (!slotId) {
        const position = await freePosition(db, { scopeType, scopeId }, now);
        if (position !== null) {
          slotId = (await db.featuredSlot.create({ data: { scopeType, scopeId, position, organizationId, subscriptionId: subscription.id, startsAt: now } })).id;
        }
      }
      await db.organization.update({ where: { id: organizationId }, data: { stripeCustomerId: customerId, stripeSubscriptionId: subId } });
      await recomputeFeatured(db, organizationId, now);
      await db.auditLog.create({ data: { action: "stripe.checkout_completed", entityType: "Organization", entityId: organizationId, after: { subId, scopeType, scopeId, slotId } } });

      const owner = await ownerEmail(db, organizationId);
      if (!slotId) {
        // Every position was taken while the buyer was paying (their hold lapsed). They were
        // charged for nothing, so refund in full, cancel, and add them to the waiting list.
        const buyer = owner.email ?? session.customer_details?.email ?? session.customer_email ?? null;
        const { refund, canceled } = await refundNoPosition(db, deps, subscription, buyer, now);
        const ok = refund.status === "REFUNDED" && canceled;
        const label = await describeScope({ scopeType, scopeId });
        if (buyer) {
          await deps.sendEmail({
            to: buyer,
            subject: "Your featured listing couldn't start: you've been refunded",
            text: `All featured positions for ${label} were taken while you were checking out, so ${owner.name} couldn't be featured there.\n\n${ok ? "We've cancelled the subscription and refunded the full payment. It usually appears within 5 to 10 business days." : "We're cancelling the subscription and refunding the full payment; our team has been told."}\n\nYou're on the waiting list for that page and we'll email you when a position opens. You won't be charged unless you choose it.`,
          });
        }
        const admin = (process.env.ADMIN_EMAILS ?? "").split(",")[0]?.trim();
        if (admin && !ok) await deps.sendEmail({ to: admin, subject: "Action needed: refund for a featured listing with no free position", text: `Subscription ${subId} for ${owner.name} completed checkout but all positions in ${label} were taken. The automatic ${refund.status === "REFUNDED" ? "cancellation" : "refund"} failed${refund.error ? ` (${refund.error})` : ""}. Finish it in Stripe; the refund is listed in Admin → Subscriptions.` });
      } else if (owner.email) {
        await deps.sendEmail({ to: owner.email, subject: "Your featured listing is live", text: `${owner.name} is now featured on ${siteUrl(scopePath({ scopeType, scopeId }))}.\n\nYou can update your card or cancel any time from your dashboard: ${siteUrl("/dashboard")}` });
      }
      return { activated: Boolean(slotId) };
    }

    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const sub = event.data.object as Stripe.Subscription;
      if (event.type === "customer.subscription.deleted") sub.status = "canceled";
      return syncSubscription(db, deps, sub);
    }

    case "invoice.payment_failed": {
      const invoice = event.data.object as Stripe.Invoice & { subscription?: string | { id: string } | null };
      const subId = idOf(invoice.parent?.subscription_details?.subscription ?? invoice.subscription);
      const row = subId ? await db.subscription.findUnique({ where: { stripeSubscriptionId: subId } }) : null;
      if (!row) return { ignored: "unknown subscription" };
      const owner = await ownerEmail(db, row.organizationId);
      const to = owner.email ?? invoice.customer_email;
      if (to) {
        await deps.sendEmail({
          to,
          subject: "Payment problem with your IdahoLegal.org featured listing",
          text: `We couldn't charge your card for the featured listing for ${owner.name}. Your listing stays featured for ${PAST_DUE_GRACE_DAYS} days while you update your payment details.\n\nUpdate your card: sign in at ${siteUrl("/dashboard")} and choose "Manage billing".`,
        });
      }
      return { dunning: Boolean(to) };
    }

    default:
      return { ignored: event.type };
  }
}

/**
 * Daily job: end featured placement for subscriptions past due beyond the grace period (or
 * ended without the webhook releasing them), then settle refunds. Each subscription is
 * handled on its own, so one bad record can't stop the rest.
 */
export async function reconcileSubscriptions(db: PrismaClient, deps: WebhookDeps) {
  const now = deps.now?.() ?? new Date();
  const cutoff = new Date(now.getTime() - PAST_DUE_GRACE_DAYS * 864e5);
  const holding = { slots: { some: { OR: [{ endsAt: null }, { endsAt: { gt: now } }] } } };
  const overdue = await db.subscription.findMany({ where: { status: "past_due", pastDueSince: { lte: cutoff } } });
  // Only ended subscriptions that still hold a position; released ones need nothing more.
  const ended = await db.subscription.findMany({ where: { status: { in: [...ENDED] }, ...holding } });
  let released = 0;
  const errors: string[] = [];
  for (const s of [...overdue, ...ended]) {
    try {
      const before = await db.featuredSlot.count({ where: { subscriptionId: s.id, OR: [{ endsAt: null }, { endsAt: { gt: now } }] } });
      const notified = await releaseSubscriptionSlots(db, s.id, now);
      released += before;
      await notifyWaitlist(db, deps, notified);
      await recomputeFeatured(db, s.organizationId, now);
    } catch (e) {
      errors.push(`${s.id}: ${e instanceof Error ? e.message.split("\n").pop() : String(e)}`);
    }
  }
  const refunds = await settleDueRefunds(db, deps, now);
  return { checked: overdue.length + ended.length, released, refunds, errors: [...errors, ...refunds.errors] };
}
