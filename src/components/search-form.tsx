import { prisma } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";

/** Plain GET form: works without JavaScript and is fully keyboard/screen-reader operable. */
export async function SearchForm({ q = "", loc = "", cat = "", idPrefix = "search", large = false }: { q?: string; loc?: string; cat?: string; idPrefix?: string; large?: boolean }) {
  const [counties, cities, categories] = await Promise.all([
    prisma.region.findMany({ where: { type: "COUNTY" }, orderBy: { name: "asc" }, select: { slug: true, name: true } }),
    prisma.region.findMany({ where: { type: "CITY" }, orderBy: { name: "asc" }, select: { slug: true, name: true } }),
    prisma.category.findMany({ where: { kind: { in: ["PRACTICE_AREA", "SERVICE_TYPE"] } }, orderBy: { name: "asc" }, select: { slug: true, name: true, kind: true } }),
  ]);
  return (
    <form role="search" action="/search" method="get" aria-label="Search the directory" className={large ? "grid gap-3 md:grid-cols-[2fr_1fr_1fr_auto] md:items-end" : "grid gap-3 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end"}>
      <div>
        <label htmlFor={`${idPrefix}-q`} className="mb-1 block font-semibold">
          Name or legal issue
        </label>
        <Input id={`${idPrefix}-q`} name="q" type="search" defaultValue={q} placeholder="e.g. divorce, DUI, Smith" autoComplete="off" />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-loc`} className="mb-1 block font-semibold">
          Location
        </label>
        <Select id={`${idPrefix}-loc`} name="loc" defaultValue={loc}>
          <option value="">All of Idaho</option>
          <optgroup label="Cities">
            {cities.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </optgroup>
          <optgroup label="Counties">
            {counties.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </optgroup>
        </Select>
      </div>
      <div>
        <label htmlFor={`${idPrefix}-cat`} className="mb-1 block font-semibold">
          Category
        </label>
        <Select id={`${idPrefix}-cat`} name="cat" defaultValue={cat}>
          <option value="">Any category</option>
          <optgroup label="Practice areas">
            {categories.filter((c) => c.kind === "PRACTICE_AREA").map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </optgroup>
          <optgroup label="Legal services">
            {categories.filter((c) => c.kind === "SERVICE_TYPE").map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </optgroup>
        </Select>
      </div>
      <Button type="submit" size={large ? "lg" : "md"}>
        Search
      </Button>
    </form>
  );
}
