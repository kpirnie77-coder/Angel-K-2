import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { attorneyIndexableWhere, isAttorneyIndexable, isOrgIndexable, orgIndexableWhere } from "@/lib/listing-quality";

const TAG = `lq-${Date.now()}`;

// Each case: the extra fields on a published organization, and whether its page should be indexed.
const ORG_CASES: { key: string; data: Partial<Prisma.OrganizationCreateInput>; indexable: boolean }[] = [
  { key: "bare", data: {}, indexable: false },
  { key: "blank-strings", data: { description: "", website: "", phone: "", logoUrl: "" }, indexable: false },
  { key: "phone", data: { phone: "+12085550100" }, indexable: true },
  { key: "website", data: { website: "https://example.com" }, indexable: true },
  { key: "description", data: { description: "Family law office." }, indexable: true },
  { key: "logo", data: { logoUrl: "/media/x.png" }, indexable: true },
  { key: "hours", data: { hours: { monday: "9-5" } }, indexable: true },
  { key: "claimed", data: { isClaimed: true }, indexable: true },
  { key: "unpublished", data: { status: "UNPUBLISHED", phone: "+12085550101" }, indexable: false },
];

describe("thin-listing guardrail", () => {
  const ids: string[] = [];
  const attorneyIds: string[] = [];
  let firmWithAttorney = "";
  let bareFirm = "";

  beforeAll(async () => {
    for (const c of ORG_CASES) {
      const o = await prisma.organization.create({ data: { slug: `${TAG}-${c.key}`, name: `${TAG} ${c.key}`, entityType: "SOLO", city: "Boise", county: "Ada", status: "PUBLISHED", ...c.data } });
      ids.push(o.id);
    }
    const firm = await prisma.organization.create({ data: { slug: `${TAG}-firm`, name: `${TAG} firm`, entityType: "FIRM", city: "Boise", county: "Ada", status: "PUBLISHED" } });
    firmWithAttorney = firm.id;
    ids.push(firm.id);
    const bare = await prisma.organization.create({ data: { slug: `${TAG}-bare-firm`, name: `${TAG} bare firm`, entityType: "FIRM", city: "Boise", county: "Ada", status: "PUBLISHED" } });
    bareFirm = bare.id;
    ids.push(bare.id);
    const phoneFirm = await prisma.organization.create({ data: { slug: `${TAG}-phone-firm`, name: `${TAG} phone firm`, entityType: "FIRM", city: "Boise", county: "Ada", status: "PUBLISHED", phone: "+12085550102" } });
    ids.push(phoneFirm.id);
    const mk = (key: string, data: Partial<Prisma.AttorneyUncheckedCreateInput>) =>
      prisma.attorney.create({ data: { slug: `${TAG}-a-${key}`, fullName: `${TAG} ${key}`, status: "PUBLISHED", ...data } }).then((a) => attorneyIds.push(a.id));
    await mk("in-firm", { organizationId: firmWithAttorney });
    await mk("bare", { organizationId: bareFirm });
    await mk("solo-bare", {});
    await mk("bio", { bio: "Practices in Boise." });
    await mk("verified", { licenseVerifiedAt: new Date(), barStatus: "ACTIVE" });
    await mk("unknown-status", { licenseVerifiedAt: new Date(), barStatus: "UNKNOWN" });
    await mk("firm-phone", { organizationId: phoneFirm.id });
  });

  afterAll(async () => {
    await prisma.attorney.deleteMany({ where: { id: { in: attorneyIds } } });
    await prisma.organization.deleteMany({ where: { id: { in: ids } } });
  });

  it("organization filter and function agree", async () => {
    const rows = await prisma.organization.findMany({ where: { id: { in: ids } }, include: { attorneys: { where: { status: "PUBLISHED" } } } });
    const indexed = new Set((await prisma.organization.findMany({ where: { AND: [orgIndexableWhere, { id: { in: ids } }] }, select: { id: true } })).map((r) => r.id));
    for (const r of rows) {
      const expected = r.status === "PUBLISHED" && isOrgIndexable(r);
      expect(indexed.has(r.id), r.slug).toBe(expected);
    }
    for (const c of ORG_CASES) {
      const r = rows.find((x) => x.slug === `${TAG}-${c.key}`)!;
      expect(indexed.has(r.id), c.key).toBe(c.indexable);
    }
    expect(indexed.has(firmWithAttorney)).toBe(true); // has a published attorney
  });

  it("attorney filter and function agree", async () => {
    const rows = await prisma.attorney.findMany({ where: { id: { in: attorneyIds } }, include: { organization: true } });
    const indexed = new Set((await prisma.attorney.findMany({ where: { AND: [attorneyIndexableWhere, { id: { in: attorneyIds } }] }, select: { id: true } })).map((r) => r.id));
    const want: Record<string, boolean> = { "in-firm": false, bare: false, "solo-bare": false, bio: true, verified: true, "unknown-status": false, "firm-phone": true };
    for (const r of rows) {
      const key = r.slug.replace(`${TAG}-a-`, "");
      expect(indexed.has(r.id), key).toBe(want[key]);
      expect(isAttorneyIndexable(r), key).toBe(want[key]);
    }
  });
});
