/**
 * Seeds reference data (Appendix A geography, Appendix B taxonomy, blog
 * categories) and, if present, imports real listings from
 * data/seed/listings.csv. No listing is ever invented here.
 */
import { existsSync, readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { COUNTIES, REGIONS, regionForDistrict } from "../src/data/idaho-geography";
import { BLOG_CATEGORIES, TAXONOMY } from "../src/data/taxonomy";
import { slugify } from "../src/lib/normalize";
import { runCsvImport } from "../src/lib/import/run";

const db = new PrismaClient();

async function main() {
  const regionIds = new Map<string, string>();
  for (const r of REGIONS) {
    const row = await db.region.upsert({ where: { slug: r.slug }, create: { slug: r.slug, name: r.name, type: "REGION" }, update: { name: r.name } });
    regionIds.set(r.slug, row.id);
  }
  for (const c of COUNTIES) {
    const parentId = regionIds.get(regionForDistrict(c.district).slug)!;
    const county = await db.region.upsert({
      where: { slug: `${slugify(c.name)}-county` },
      create: { slug: `${slugify(c.name)}-county`, name: `${c.name} County`, type: "COUNTY", parentId, judicialDistrict: c.district, countySeat: c.seat },
      update: { parentId, judicialDistrict: c.district, countySeat: c.seat },
    });
    for (const city of c.cities) {
      await db.region.upsert({
        where: { slug: slugify(city) },
        create: { slug: slugify(city), name: city, type: "CITY", parentId: county.id, judicialDistrict: c.district },
        update: { parentId: county.id, judicialDistrict: c.district },
      });
    }
  }
  console.log(`Regions: ${REGIONS.length} regions, ${COUNTIES.length} counties, ${COUNTIES.reduce((n, c) => n + c.cities.length, 0)} cities`);

  for (const [i, t] of TAXONOMY.entries()) {
    await db.category.upsert({
      where: { slug: t.slug },
      create: { slug: t.slug, name: t.name, kind: t.kind, description: t.description, synonyms: t.synonyms, sortOrder: i },
      update: { name: t.name, kind: t.kind, description: t.description, synonyms: t.synonyms, sortOrder: i },
    });
  }
  for (const t of TAXONOMY.filter((t) => t.parent)) {
    const parent = await db.category.findUnique({ where: { slug: t.parent! } });
    await db.category.update({ where: { slug: t.slug }, data: { parentId: parent?.id } });
  }
  for (const [i, b] of BLOG_CATEGORIES.entries()) {
    await db.category.upsert({ where: { slug: `blog-${b.slug}` }, create: { slug: `blog-${b.slug}`, name: b.name, kind: "LEGAL_TOPIC", sortOrder: i }, update: { name: b.name } });
  }
  console.log(`Categories: ${TAXONOMY.length} directory + ${BLOG_CATEGORIES.length} blog`);

  const csvPath = process.env.SEED_CSV ?? "data/seed/listings.csv";
  if (existsSync(csvPath)) {
    const result = await runCsvImport(db, readFileSync(csvPath, "utf8"), { sourceName: `seed:${csvPath}` });
    console.log(`Listings from ${csvPath}:`, { ...result, errors: result.errors.length });
    for (const e of result.errors.slice(0, 25)) console.log("  -", e);
  } else {
    console.log(`No ${csvPath} found — skipping listings. See docs/CSV_FORMAT.md.`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
