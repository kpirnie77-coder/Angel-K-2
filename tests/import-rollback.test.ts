/** Import preview, commit and rollback against a real Postgres. Fake rows, cleaned up. */
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { commitPreview, previewCsvImport, runCsvImport } from "@/lib/import/run";
import { rollbackJob } from "@/lib/import/rollback";

const run = process.env.DATABASE_URL ? describe : describe.skip;
const T = `Vitestrb${Date.now()}`;
const header = "name,practice_areas,website,phone,city,source_name,source_url";

run("import preview and rollback", () => {
  afterAll(async () => {
    await prisma.organization.deleteMany({ where: { name: { startsWith: T } } });
    await prisma.$disconnect();
  });

  it("previews without saving, commits, then rolls back", async () => {
    // An existing listing the import will update.
    await runCsvImport(prisma, `${header}\n${T} Existing Law,divorce,,208-555-0160,Boise,Test,https://example.test/e`);
    const existing = await prisma.organization.findFirstOrThrow({ where: { name: `${T} Existing Law` } });

    const csv = [header, `${T} New Law,dui,,208-555-0161,Boise,Test,https://example.test/n`, `${T} Existing Law,water rights,${T.toLowerCase()}.example,208-555-0160,Boise,Test2,https://example.test/e2`].join("\n");
    const preview = await previewCsvImport(prisma, csv, { sourceName: "test", actorId: null });
    expect(preview).toMatchObject({ created: 1, updated: 1 });
    expect(await prisma.organization.count({ where: { name: `${T} New Law` } })).toBe(0);
    expect((await prisma.organization.findUniqueOrThrow({ where: { id: existing.id } })).website).toBeNull();

    const done = await commitPreview(prisma, preview.jobId, null);
    expect(done).toMatchObject({ created: 1, updated: 1 });
    await expect(commitPreview(prisma, preview.jobId, null)).rejects.toThrow();
    const updated = await prisma.organization.findUniqueOrThrow({ where: { id: existing.id }, include: { categories: true, sourceRecords: true } });
    expect(updated.website).toBe(`https://${T.toLowerCase()}.example`);
    expect(updated.categories).toHaveLength(2);
    expect(updated.sourceRecords).toHaveLength(2);

    const rb = await rollbackJob(prisma, done.jobId, null);
    expect(rb).toMatchObject({ deleted: 1, restored: 1, kept: [] });
    expect(await prisma.organization.count({ where: { name: `${T} New Law` } })).toBe(0);
    const back = await prisma.organization.findUniqueOrThrow({ where: { id: existing.id }, include: { categories: true, sourceRecords: true } });
    expect(back.website).toBeNull();
    expect(back.categories).toHaveLength(1);
    expect(back.sourceRecords).toHaveLength(1);
    expect((await prisma.ingestJob.findUniqueOrThrow({ where: { id: done.jobId } })).status).toBe("ROLLED_BACK");
  });
});
