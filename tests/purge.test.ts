/** Removal purge against a real Postgres. Uses clearly fake rows and cleans up. */
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { purgeRemovals } from "@/lib/purge";
import { runCsvImport } from "@/lib/import/run";
import { nameCityKey } from "@/lib/normalize";

const run = process.env.DATABASE_URL ? describe : describe.skip;
const T = `vitest-purge-${Date.now()}`;

run("removal purge", () => {
  afterAll(async () => {
    await prisma.suppression.deleteMany({ where: { nameCityKey: { contains: T.replace(/-/g, " ") } } });
    await prisma.suppression.deleteMany({ where: { normalizedPhone: { in: ["+12085550180", "+12085550181"] } } });
    await prisma.organization.deleteMany({ where: { slug: { startsWith: T } } });
    await prisma.$disconnect();
  });

  it("deletes after the grace period, writes a suppression and blocks re-import", async () => {
    const now = new Date("2027-01-20T00:00:00Z");
    const mk = (n: string, phone: string) =>
      prisma.organization.create({
        data: {
          slug: `${T}-${n}`, name: `${T} ${n} Law`, entityType: "FIRM", city: "Boise", county: "Ada", status: "UNPUBLISHED", phone, website: `https://${T}-${n}.example`,
          sourceRecords: { create: { sourceName: "Test", sourceType: "MANUAL", sourceUrl: "https://example.test/p", payload: {}, retrievedAt: now } },
          attorneys: { create: { slug: `${T}-${n}-atty`, fullName: "Pat Example" } },
        },
      });
    const due = await mk("due", "+12085550180");
    const live = await mk("paid", "+12085550181");
    const early = await mk("early", "+12085550182");
    await prisma.removalRequest.createMany({
      data: [
        { organizationId: due.id, requesterName: "x", requesterEmail: "x@example.test", purgeAfter: new Date("2027-01-19") },
        { organizationId: live.id, requesterName: "x", requesterEmail: "x@example.test", purgeAfter: new Date("2027-01-19") },
        { organizationId: early.id, requesterName: "x", requesterEmail: "x@example.test", purgeAfter: new Date("2027-01-30") },
      ],
    });
    await prisma.subscription.create({ data: { organizationId: live.id, stripeSubscriptionId: `sub_${T}`, stripeCustomerId: "cus_x", stripePriceId: "price_x", status: "active", monthlyAmountCents: 5000, currentPeriodEnd: now } }).catch(async (e) => {
      throw new Error(`fixture: ${e.message}`);
    });

    const noStripe = await purgeRemovals(prisma, { now });
    expect(noStripe).toMatchObject({ due: 2, purged: 1 });
    expect(noStripe.deferred.map((d) => d.id)).toEqual([live.id]);
    expect(await prisma.organization.findUnique({ where: { id: due.id } })).toBeNull();
    expect(await prisma.attorney.findUnique({ where: { slug: `${T}-due-atty` } })).toBeNull();
    expect(await prisma.sourceRecord.count({ where: { organizationId: due.id } })).toBe(0);
    expect(await prisma.organization.findUnique({ where: { id: early.id } })).not.toBeNull();
    expect(await prisma.suppression.findFirst({ where: { nameCityKey: nameCityKey(`${T} due Law`, "Boise") } })).toMatchObject({ normalizedPhone: "+12085550180" });

    const cancelled: string[] = [];
    const withStripe = await purgeRemovals(prisma, { now, cancelSubscription: async (id) => cancelled.push(id) });
    expect(withStripe.purged).toBe(1);
    expect(cancelled).toEqual([`sub_${T}`]);

    const r = await runCsvImport(prisma, `name,practice_areas,phone,city,source_name,source_url\n${T} due Law,divorce,208-555-0180,Boise,Test,https://example.test/again`);
    expect(r).toMatchObject({ created: 0, skipped: 1 });
  });
});
