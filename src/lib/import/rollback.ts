import { Prisma, type PrismaClient } from "@prisma/client";
import type { ImportChanges } from "./run";

/**
 * Undo a finished import job:
 * - listings it created are deleted, unless someone has since claimed, featured, merged or
 *   received leads for them (those are kept and reported);
 * - listings it updated get back the field values they had, if nobody has changed those
 *   fields since; source records it added are removed and refreshed ones restored;
 *   categories it added are unlinked.
 */
export async function rollbackJob(db: PrismaClient, jobId: string, actorId: string | null) {
  const job = await db.ingestJob.findUnique({ where: { id: jobId } });
  if (!job || job.status !== "SUCCEEDED" || !job.changes) throw new Error("Only a finished import can be rolled back.");
  const changes = job.changes as unknown as ImportChanges;
  const kept: string[] = [];
  let deleted = 0, restored = 0;

  await db.$transaction(
    async (tx) => {
      for (const c of changes.created) {
        const org = await tx.organization.findUnique({
          where: { id: c.id },
          select: { id: true, slug: true, isClaimed: true, featuredTier: true, _count: { select: { subscriptions: true, leads: true, claimRequests: true } } },
        });
        if (!org) continue;
        const merged = await tx.organization.count({ where: { mergedIntoId: org.id } });
        if (org.isClaimed || org.featuredTier !== "NONE" || org._count.subscriptions || org._count.leads || org._count.claimRequests || merged) {
          kept.push(`${c.name}: kept because it has been claimed, featured, merged into or contacted since the import`);
          continue;
        }
        await tx.attorney.deleteMany({ where: { organizationId: org.id } });
        await tx.redirect.deleteMany({ where: { toPath: `/listing/${org.slug}` } });
        await tx.organization.delete({ where: { id: org.id } });
        deleted++;
      }

      for (const c of changes.updated) {
        const org = await tx.organization.findUnique({ where: { id: c.id } });
        if (!org) continue;
        // Only restore fields that still hold what the import wrote; later edits win.
        const restore: Record<string, unknown> = {};
        for (const [k, prev] of Object.entries(c.before ?? {})) {
          if (JSON.stringify((org as Record<string, unknown>)[k]) !== JSON.stringify(c.after?.[k])) continue;
          restore[k] = k === "hours" && prev === null ? Prisma.DbNull : prev;
        }
        if (Object.keys(restore).length) await tx.organization.update({ where: { id: c.id }, data: restore as Prisma.OrganizationUpdateInput });
        if (c.sourceRecord) {
          if (c.sourceRecord.previous) {
            const p = c.sourceRecord.previous;
            await tx.sourceRecord.updateMany({
              where: { id: c.sourceRecord.id },
              data: { ...p, payload: (p.payload ?? {}) as Prisma.InputJsonValue, retrievedAt: new Date(String(p.retrievedAt)) } as Prisma.SourceRecordUpdateManyMutationInput,
            });
          } else await tx.sourceRecord.deleteMany({ where: { id: c.sourceRecord.id } });
        }
        if (c.addedCategoryIds?.length) await tx.organizationCategory.deleteMany({ where: { organizationId: c.id, categoryId: { in: c.addedCategoryIds } } });
        restored++;
      }

      await tx.ingestJob.update({ where: { id: jobId }, data: { status: "ROLLED_BACK", rolledBackAt: new Date() } });
      await tx.auditLog.create({ data: { actorId, action: "import.rollback", entityType: "IngestJob", entityId: jobId, after: { deleted, restored, kept } } });
    },
    { timeout: 10 * 60_000, maxWait: 30_000 },
  );
  return { deleted, restored, kept };
}
