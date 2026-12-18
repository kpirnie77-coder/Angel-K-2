import Link from "next/link";
import { Breadcrumbs, type Crumb } from "@/components/breadcrumbs";
import { JsonLd } from "@/components/json-ld";
import { ListingCard } from "@/components/listing-card";
import { Pagination } from "@/components/pagination";
import { faqJsonLd, type Faq, districtName } from "@/components/hub-content";
import { bareCounty, type ListingSummary, type Place } from "@/lib/directory";
import { prisma } from "@/lib/db";
import { formatPhone } from "@/lib/normalize";
import { siteUrl, pluralize } from "@/lib/utils";
import { AdSlot } from "@/components/ads/ad-slot";
import { hubAdSlots } from "@/lib/ads";
import { LandingBlock } from "@/components/landing-block";
import { LANDING_PAGES } from "@/data/landing-pages";

export type LinkGroup = { title: string; links: { href: string; label: string; count?: number }[] };

export function HubTemplate({
  crumbs,
  title,
  intro,
  listings,
  total,
  page,
  pages,
  pageHref,
  featured,
  linkGroups = [],
  place,
  faqs = [],
  emptyMessage,
}: {
  crumbs: Crumb[];
  title: string;
  intro: string[];
  listings: ListingSummary[];
  total: number;
  page: number;
  pages: number;
  pageHref: (p: number) => string;
  featured?: React.ReactNode;
  linkGroups?: LinkGroup[];
  place?: Place;
  faqs?: Faq[];
  emptyMessage?: string;
}) {
  const path = crumbs.at(-1)!.href;
  // Ad landing pages keep a single call to action, so no display ads there.
  const ads = LANDING_PAGES[path] ? new Set() : hubAdSlots(listings.length);
  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <Breadcrumbs items={crumbs} />
      <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
      <div className="mt-4 max-w-3xl space-y-3 text-lg">
        {intro.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </div>
      <LandingBlock path={path} />
      {LANDING_PAGES[path] || listings.length < 3 ? <span data-no-auto-ads hidden /> : null}
      {ads.has("leaderboard") ? <AdSlot variant="leaderboard" /> : null}

      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div>
          {featured}
          <section aria-labelledby="results-heading">
            <h2 id="results-heading" tabIndex={-1} className="text-2xl font-bold focus:outline-none">
              Listings <span className="text-base font-normal text-muted-foreground">({pluralize(total, "result")}{pages > 1 ? `, page ${page} of ${pages}` : ""})</span>
            </h2>
            {listings.length ? (
              <ul className="mt-4 space-y-3">
                {listings.map((o, i) => (
                  <li key={o.id}>
                    <ListingCard org={o} />
                    {i === 4 && ads.has("in-article") ? <AdSlot variant="in-article" /> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 rounded-lg border border-border bg-surface p-4">
                {emptyMessage ?? "There are no published listings here yet."}{" "}
                <Link href="/search" className="link">
                  Search all of Idaho
                </Link>
                .
              </p>
            )}
            <Pagination page={page} pages={pages} href={pageHref} />
          </section>
        </div>

        <aside aria-label="Related pages" className="space-y-8">
          {place && (place.kind === "county" || place.kind === "city") ? <CourtsBlock place={place} /> : null}
          {linkGroups.filter((g) => g.links.length).map((g) => (
            <nav key={g.title} aria-label={g.title}>
              <h2 className="text-lg font-bold">{g.title}</h2>
              <ul className="mt-2 space-y-1">
                {g.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="link">
                      {l.label}
                    </Link>
                    {l.count !== undefined ? <span className="text-sm text-muted-foreground"> ({l.count})</span> : null}
                  </li>
                ))}
              </ul>
            </nav>
          ))}
          {ads.has("sidebar") ? <AdSlot variant="sidebar" /> : null}
        </aside>
      </div>

      {faqs.length ? (
        <section aria-labelledby="faq-heading" className="mt-12 max-w-3xl">
          <h2 id="faq-heading" className="text-2xl font-bold">
            Frequently asked questions
          </h2>
          <dl className="mt-4 space-y-5">
            {faqs.map((f) => (
              <div key={f.q}>
                <dt className="font-bold">{f.q}</dt>
                <dd className="mt-1">{f.a}</dd>
              </div>
            ))}
          </dl>
          <JsonLd data={faqJsonLd(faqs)} />
        </section>
      ) : null}
      {ads.has("footer") ? <AdSlot variant="footer" /> : null}

      {listings.length ? (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "ItemList",
            url: siteUrl(path),
            numberOfItems: total,
            itemListElement: listings.map((o, i) => ({
              "@type": "ListItem",
              position: (page - 1) * 20 + i + 1,
              item: { "@type": "LegalService", name: o.name, url: siteUrl(`/listing/${o.slug}`), address: { "@type": "PostalAddress", addressLocality: o.city, addressRegion: "ID", postalCode: o.postalCode ?? undefined } },
            })),
          }}
        />
      ) : null}
    </div>
  );
}

async function CourtsBlock({ place }: { place: Extract<Place, { kind: "county" | "city" }> }) {
  const county = place.kind === "county" ? place.region : place.county;
  // The county's district court listing, imported from the Idaho courts' county courthouse directory.
  const court = await prisma.organization.findFirst({
    where: { entityType: "COURT", status: "PUBLISHED", county: bareCounty(county.name), name: { contains: "District Court" } },
    select: { name: true, slug: true, addressLine1: true, city: true, postalCode: true, phone: true },
  });
  return (
    <section aria-labelledby="courts-heading" className="rounded-lg border border-border bg-surface p-4">
      <h2 id="courts-heading" className="text-lg font-bold">
        Courts &amp; courthouse
      </h2>
      <dl className="mt-2 space-y-2 text-sm">
        <div>
          <dt className="font-semibold">County</dt>
          <dd>{county.name}</dd>
        </div>
        <div>
          <dt className="font-semibold">Judicial district</dt>
          <dd>{districtName(county.judicialDistrict)}</dd>
        </div>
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
            <dd>{county.countySeat}, Idaho</dd>
          )}
        </div>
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
