import { Prisma, type PrismaClient } from "@prisma/client";

/**
 * Reversible listing merges (spec §6). `drop` becomes DUPLICATE with mergedIntoId = keep;
 * its sources, attorneys, profiles, reviews, leads and categories move to `keep`, blank fields
 * on `keep` are filled from `drop`, and /listing/<drop> redirects to /listing/<keep>.
 * Everything needed to undo it is saved in the "listing.merge" audit entry.
 */

const FILLABLE = ["legalName", "description", "website", "phone", "email", "logoUrl", "addressLine1", "addressLine2", "postalCode", "latitude", "longitude", "hours", "languages"] as const;

export type MergeSnapshot = {
  keepId: string;
  dropStatus: string;
  dropStatusReason: string | null;
  moved: { sourceRecords: string[]; attorneys: string[]; externalProfiles: string[]; reviews: string[]; leads: string[] };
  dropCategories: { categoryId: string; isPrimary: boolean }[];
  addedCategoriesOnKeep: string[];
  filled: string[];
  redirectFrom: string;
};

const blank = (v: unknown) => v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);

export class MergeError extends Error {}

export async function mergeOrganizations(db: PrismaClient, keepId: string, dropId: string, actorId: string | null) {
  if (keepId === dropId) throw new MergeError("Choose two different listings.");
  return db.$transaction(async (tx) => {
    const [keep, drop] = await Promise.all([
      tx.organization.findUnique({ where: { id: keepId }, include: { categories: true } }),
      tx.organization.findUnique({
        where: { id: dropId },
        include: { categories: true, sourceRecords: { select: { id: true } }, attorneys: { select: { id: true } }, externalProfiles: true, reviews: { select: { id: true } }, leads: { select: { id: true } }, subscriptions: { where: { status: { in: ["active", "trialing", "past_due", "incomplete"] } } } },
      }),
    ]);
    if (!keep || !drop) throw new MergeError("One of the listings no longer exists.");
    if (keep.status === "DUPLICATE" || drop.status === "DUPLICATE") throw new MergeError("One of the listings is already merged into another.");
    if (drop.subscriptions.length || drop.featuredTier !== "NONE") throw new MergeError(`${drop.name} has a featured subscription. Keep that listing instead, or end the subscription first.`);
    if (drop.isClaimed && !keep.isClaimed) throw new MergeError(`${drop.name} is claimed by its owner. Keep that listing instead.`);

    // Profiles are unique per (organization, source): only move the ones keep doesn't have.
    const keepProfiles = new Set((await tx.externalProfile.findMany({ where: { organizationId: keepId }, select: { sourceName: true } })).map((p) => p.sourceName));
    const movableProfiles = drop.externalProfiles.filter((p) => !keepProfiles.has(p.sourceName)).map((p) => p.id);

    const keepCats = new Set(keep.categories.map((c) => c.categoryId));
    const addCats = drop.categories.filter((c) => !keepCats.has(c.categoryId)).map((c) => c.categoryId);

    const filled = FILLABLE.filter((f) => blank(keep[f]) && !blank(drop[f]));
    const fill = Object.fromEntries(filled.map((f) => [f, drop[f]])) as Prisma.OrganizationUpdateInput;

    const snapshot: MergeSnapshot = {
      keepId,
      dropStatus: drop.status,
      dropStatusReason: drop.statusReason,
      moved: {
        sourceRecords: drop.sourceRecords.map((s) => s.id),
        attorneys: drop.attorneys.map((a) => a.id),
        externalProfiles: movableProfiles,
        reviews: drop.reviews.map((r) => r.id),
        leads: drop.leads.map((l) => l.id),
      },
      dropCategories: drop.categories.map((c) => ({ categoryId: c.categoryId, isPrimary: c.isPrimary })),
      addedCategoriesOnKeep: addCats,
      filled,
      redirectFrom: `/listing/${drop.slug}`,
    };

    const m = snapshot.moved;
    await tx.sourceRecord.updateMany({ where: { id: { in: m.sourceRecords } }, data: { organizationId: keepId } });
    await tx.attorney.updateMany({ where: { id: { in: m.attorneys } }, data: { organizationId: keepId } });
    await tx.externalProfile.updateMany({ where: { id: { in: m.externalProfiles } }, data: { organizationId: keepId } });
    await tx.review.updateMany({ where: { id: { in: m.reviews } }, data: { organizationId: keepId } });
    await tx.lead.updateMany({ where: { id: { in: m.leads } }, data: { organizationId: keepId } });
    if (addCats.length) await tx.organizationCategory.createMany({ data: addCats.map((categoryId) => ({ organizationId: keepId, categoryId, isPrimary: false })) });
    await tx.organizationCategory.deleteMany({ where: { organizationId: dropId } });
    if (filled.length) await tx.organization.update({ where: { id: keepId }, data: fill });
    await tx.organization.update({ where: { id: dropId }, data: { status: "DUPLICATE", mergedIntoId: keepId, statusReason: `Merged into ${keep.name}` } });
    await tx.redirect.deleteMany({ where: { fromPath: `/listing/${keep.slug}` } });
    await tx.redirect.upsert({ where: { fromPath: snapshot.redirectFrom }, create: { fromPath: snapshot.redirectFrom, toPath: `/listing/${keep.slug}` }, update: { toPath: `/listing/${keep.slug}` } });
    await tx.duplicateCandidate.updateMany({
      where: { status: "PENDING", OR: [{ aId: keepId, bId: dropId }, { aId: dropId, bId: keepId }] },
      data: { status: "COMPLETED", decidedAt: new Date(), decidedById: actorId },
    });
    await tx.auditLog.create({
      data: { actorId, action: "listing.merge", entityType: "Organization", entityId: dropId, before: { status: drop.status }, after: snapshot as unknown as Prisma.InputJsonValue },
    });
    return { keep, drop };
  });
}

/** Undo the most recent merge of `dropId`, using the snapshot saved when it was merged. */
export async function unmergeOrganization(db: PrismaClient, dropId: string, actorId: string | null) {
  return db.$transaction(async (tx) => {
    const drop = await tx.organization.findUnique({ where: { id: dropId } });
    if (!drop || drop.status !== "DUPLICATE") throw new MergeError("That listing is not merged.");
    const entry = await tx.auditLog.findFirst({ where: { action: "listing.merge", entityId: dropId }, orderBy: { createdAt: "desc" } });
    if (!entry?.after) throw new MergeError("No merge record was found for that listing, so it can't be undone automatically.");
    const s = entry.after as unknown as MergeSnapshot;
    const m = s.moved;

    await tx.sourceRecord.updateMany({ where: { id: { in: m.sourceRecords } }, data: { organizationId: dropId } });
    await tx.attorney.updateMany({ where: { id: { in: m.attorneys } }, data: { organizationId: dropId } });
    await tx.externalProfile.updateMany({ where: { id: { in: m.externalProfiles } }, data: { organizationId: dropId } });
    await tx.review.updateMany({ where: { id: { in: m.reviews } }, data: { organizationId: dropId } });
    await tx.lead.updateMany({ where: { id: { in: m.leads } }, data: { organizationId: dropId } });
    await tx.organizationCategory.deleteMany({ where: { organizationId: s.keepId, categoryId: { in: s.addedCategoriesOnKeep }, isPrimary: false } });
    await tx.organizationCategory.createMany({ data: s.dropCategories.map((c) => ({ organizationId: dropId, ...c })), skipDuplicates: true });
    // Clear only the fields the merge filled, and only if they still hold the merged-in value.
    const keep = await tx.organization.findUnique({ where: { id: s.keepId } });
    if (keep) {
      const revert = Object.fromEntries(
        s.filled
          .filter((f) => JSON.stringify((keep as Record<string, unknown>)[f]) === JSON.stringify((drop as Record<string, unknown>)[f]))
          .map((f) => [f, f === "languages" ? [] : f === "hours" ? Prisma.DbNull : null]),
      );
      if (Object.keys(revert).length) await tx.organization.update({ where: { id: s.keepId }, data: revert as Prisma.OrganizationUpdateInput });
    }
    await tx.organization.update({ where: { id: dropId }, data: { status: s.dropStatus as never, statusReason: s.dropStatusReason, mergedIntoId: null } });
    await tx.redirect.deleteMany({ where: { fromPath: s.redirectFrom } });
    // The pair goes back in the review queue.
    await tx.duplicateCandidate.updateMany({
      where: { status: "COMPLETED", OR: [{ aId: s.keepId, bId: dropId }, { aId: dropId, bId: s.keepId }] },
      data: { status: "PENDING", decidedAt: null, decidedById: null },
    });
    await tx.auditLog.create({ data: { actorId, action: "listing.unmerge", entityType: "Organization", entityId: dropId, after: { keepId: s.keepId } } });
    return { drop, keepId: s.keepId };
  });
}
