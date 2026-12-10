import { Prisma, type PrismaClient } from "@prisma/client";
import { domainOf, nameCityKey } from "@/lib/normalize";

const LIVE_SUBSCRIPTION = ["active", "trialing", "past_due", "incomplete", "unpaid"];

/**
 * Removal requests (spec §6): the listing is unpublished at once; after the 14-day grace
 * period it is deleted with everything derived from it (sources, attorneys, categories,
 * profiles, reviews, leads, slots), and a Suppression row keeps imports from adding it back.
 * A live Stripe subscription is cancelled first; if that fails the listing waits for the next run.
 */
export async function purgeRemovals(
  db: PrismaClient,
  deps: { now?: Date; cancelSubscription?: (stripeSubscriptionId: string) => Promise<unknown> } = {},
) {
  const now = deps.now ?? new Date();
  const due = await db.removalRequest.findMany({ where: { status: "PENDING", purgeAfter: { lte: now } }, include: { organization: { include: { subscriptions: true } } } });
  const purged: string[] = [];
  const deferred: { id: string; reason: string }[] = [];

  for (const r of due) {
    const org = r.organization;
    const live = org.subscriptions.filter((s) => LIVE_SUBSCRIPTION.includes(s.status));
    if (live.length) {
      if (!deps.cancelSubscription) {
        deferred.push({ id: org.id, reason: "has a live subscription and Stripe is not configured" });
        continue;
      }
      try {
        for (const s of live) await deps.cancelSubscription(s.stripeSubscriptionId);
      } catch (e) {
        deferred.push({ id: org.id, reason: `could not cancel subscription: ${(e as Error).message}` });
        continue;
      }
    }

    const listingPath = `/listing/${org.slug}`;
    const attorneys = await db.attorney.findMany({ where: { organizationId: org.id }, select: { id: true, slug: true } });
    await db.$transaction([
      db.suppression.create({
        data: { nameCityKey: nameCityKey(org.name, org.city), normalizedPhone: org.phone, domain: domainOf(org.website), reason: `Removal request ${r.id} (${r.createdAt.toISOString().slice(0, 10)})` },
      }),
      db.featuredSlot.deleteMany({ where: { organizationId: org.id } }),
      // Attorneys don't cascade from their firm, so remove them (their source records cascade).
      db.attorney.deleteMany({ where: { id: { in: attorneys.map((a) => a.id) } } }),
      db.redirect.deleteMany({ where: { OR: [{ toPath: listingPath }, { fromPath: listingPath }, ...attorneys.map((a) => ({ toPath: `/listing/${a.slug}` }))] } }),
      // Listings merged into this one go too: they describe the same provider.
      db.organization.deleteMany({ where: { mergedIntoId: org.id, status: "DUPLICATE" } }),
      db.organization.delete({ where: { id: org.id } }),
      // Audit entries keep the id and action only; drop stored field snapshots that could hold contact details.
      db.auditLog.updateMany({ where: { entityType: "Organization", entityId: org.id }, data: { before: Prisma.DbNull, after: { purged: true } } }),
      db.auditLog.create({ data: { action: "removal.purge", entityType: "Organization", entityId: org.id, after: { removalId: r.id } } }),
    ]);
    purged.push(org.id);
  }
  return { due: due.length, purged: purged.length, deferred };
}
