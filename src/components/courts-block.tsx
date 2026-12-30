import Link from "next/link";
import { districtName } from "@/components/hub-content";
import { bareCounty } from "@/lib/directory";
import { prisma } from "@/lib/db";
import { formatPhone } from "@/lib/normalize";

type CountyRegion = { name: string; judicialDistrict: number | null; countySeat: string | null; population?: number | null };
type CityRegion = { name: string; population: number | null };

const fmt = (n: number) => n.toLocaleString("en-US");

/**
 * County, judicial district and county courthouse for a place. Facts come from Appendix A
 * (county seats and districts per the Idaho Supreme Court's district map), the county district
 * court listing imported from the Idaho courts' courthouse directory, and, when `showPopulation`
 * is set, U.S. Census Bureau Vintage 2025 population estimates (src/data/census-idaho.ts).
 */
export async function CourtsBlock({ county, city, showPopulation = false, headingLevel = 2 }: { county: CountyRegion; city?: CityRegion | null; showPopulation?: boolean; headingLevel?: 2 | 3 }) {
  const court = await prisma.organization.findFirst({
    where: { entityType: "COURT", status: "PUBLISHED", county: bareCounty(county.name), name: { contains: "District Court" } },
    select: { name: true, slug: true, addressLine1: true, city: true, postalCode: true, phone: true },
  });
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const district = districtName(county.judicialDistrict);
  const populations = showPopulation
    ? [city?.population ? { label: `${city.name} population`, value: city.population } : null, county.population ? { label: `${county.name} population`, value: county.population } : null].filter((p): p is { label: string; value: number } => p !== null)
    : [];
  return (
    <section aria-labelledby="courts-heading" className="rounded-lg border border-border bg-surface p-4">
      <Heading id="courts-heading" className="text-lg font-bold">
        Courts &amp; courthouse
      </Heading>
      <dl className="mt-2 space-y-2 text-sm">
        <div>
          <dt className="font-semibold">County</dt>
          <dd>{county.name}</dd>
        </div>
        {county.countySeat ? (
          <div>
            <dt className="font-semibold">County seat</dt>
            <dd>{county.countySeat}</dd>
          </div>
        ) : null}
        {district ? (
          <div>
            <dt className="font-semibold">Judicial district</dt>
            <dd>{district}</dd>
          </div>
        ) : null}
        <div>
          <dt className="font-semibold">County courthouse</dt>
          {court ? (
            <dd>
              <Link href={`/listing/${court.slug}`} className="link">
                {court.name}
              </Link>
              <br />
              {[court.addressLine1, court.city].filter(Boolean).join(", ")}, ID {court.postalCode ?? ""}
              {court.phone ? (
                <>
                  <br />
                  <a href={`tel:${court.phone}`} className="link">
                    {formatPhone(court.phone)}
                  </a>
                </>
              ) : null}
            </dd>
          ) : (
            <dd>{county.countySeat ? `${county.countySeat}, Idaho` : "See the Idaho Judicial Branch website"}</dd>
          )}
        </div>
        {populations.map((p) => (
          <div key={p.label}>
            <dt className="font-semibold">{p.label}</dt>
            <dd>
              {fmt(p.value)} <span className="text-muted-foreground">(U.S. Census Bureau estimate, July 1, 2025)</span>
            </dd>
          </div>
        ))}
      </dl>
      <ul className="mt-3 space-y-1 text-sm">
        <li>
          <a href="https://isc.idaho.gov/" className="link">
            Idaho Judicial Branch<span className="sr-only"> (external site)</span>
          </a>
        </li>
        <li>
          <a href="https://icourt.idaho.gov/" className="link">
            iCourt case search<span className="sr-only"> (external site)</span>
          </a>
        </li>
      </ul>
    </section>
  );
}
