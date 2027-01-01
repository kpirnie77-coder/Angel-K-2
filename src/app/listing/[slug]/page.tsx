import { LeadForm } from "@/components/lead-form";
import { ReviewsSection } from "@/components/reviews/reviews-section";
import { sendLead } from "@/app/lead-actions";
import { Suspense } from "react";
import { RatingsElsewhere } from "@/components/ratings-elsewhere";
import type { Metadata } from "next";
import Link from "next/link";
import { permanentRedirect } from "next/navigation";
import { cache } from "react";
import { Avatar } from "@/components/avatar";
import { Breadcrumbs, type Crumb } from "@/components/breadcrumbs";
import { JsonLd } from "@/components/json-ld";
import { LISTING_DISCLAIMER } from "@/data/disclaimers";
import { prisma } from "@/lib/db";
import { formatPhone } from "@/lib/normalize";
import { redirectOrNotFound } from "@/lib/redirects";
import { pageMetadata } from "@/lib/seo";
import { siteUrl } from "@/lib/utils";
import { categoryNoun } from "@/lib/hubs";
import { CourtsBlock } from "@/components/courts-block";
import { RelatedGuides } from "@/components/related-guides";
import { isAttorneyIndexable, isOrgIndexable } from "@/lib/listing-quality";

type Props = { params: Promise<{ slug: string }> };

const TYPE_LABEL = { FIRM: "Law firm", SOLO: "Solo attorney", SERVICE: "Legal service provider", COURT: "Court", GOV: "Government office", NONPROFIT: "Nonprofit legal organization" } as const;
const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

const load = cache(async (slug: string) => {
  const org = await prisma.organization.findUnique({
    where: { slug },
    include: {
      categories: { include: { category: true }, orderBy: { isPrimary: "desc" } },
      attorneys: { where: { status: "PUBLISHED" }, orderBy: { lastName: "asc" } },
      // Attempts that read nothing (robots.txt said no, site down) are not sources.
      sourceRecords: { where: { OR: [{ licenseNotes: null }, { NOT: { licenseNotes: { startsWith: "Not read" } } }] }, orderBy: { retrievedAt: "desc" } },
      externalProfiles: true,
      region: { include: { parent: true } },
    },
  });
  if (org) return { kind: "org" as const, org };
  const attorney = await prisma.attorney.findUnique({
    where: { slug },
    include: { organization: { include: { region: { include: { parent: true } }, categories: { select: { category: { select: { slug: true } } } } } }, sourceRecords: { orderBy: { retrievedAt: "desc" } } },
  });
  if (attorney) return { kind: "attorney" as const, attorney };
  return null;
});

async function resolve(slug: string) {
  const data = await load(slug);
  if (!data) return redirectOrNotFound(`/listing/${slug}`);
  if (data.kind === "org") {
    if (data.org.status === "DUPLICATE" && data.org.mergedIntoId) {
      const target = await prisma.organization.findUnique({ where: { id: data.org.mergedIntoId }, select: { slug: true } });
      if (target) permanentRedirect(`/listing/${target.slug}`);
    }
    if (data.org.status !== "PUBLISHED") return redirectOrNotFound(`/listing/${slug}`);
  } else if (data.attorney.status !== "PUBLISHED" || (data.attorney.organization && data.attorney.organization.status !== "PUBLISHED")) {
    return redirectOrNotFound(`/listing/${slug}`);
  }
  return data;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const data = await resolve(slug);
  if (data.kind === "org") {
    const o = data.org;
    const cats = o.categories.slice(0, 3).map((c) => c.category.name).join(", ");
    return pageMetadata({
      title: o.seoTitle ?? `${o.name} — ${TYPE_LABEL[o.entityType]} in ${o.city}, Idaho`,
      description: o.seoDescription ?? `${o.name} is a ${TYPE_LABEL[o.entityType].toLowerCase()} in ${o.city}, ${o.county} County, Idaho${cats ? ` listed for ${cats}` : ""}. Address, phone, website and sources. Directory listing, not an endorsement.`,
      path: `/listing/${o.slug}`,
      ogType: "profile",
      // Thin listings stay reachable but out of the index until they gain a real detail.
      index: isOrgIndexable(o),
    });
  }
  const a = data.attorney;
  const city = a.organization?.city;
  return pageMetadata({
    title: `${a.fullName}, Attorney${city ? ` in ${city}, Idaho` : " in Idaho"}`,
    description: `${a.fullName} is an attorney${a.organization ? ` with ${a.organization.name}` : ""}${city ? ` in ${city}, Idaho` : " in Idaho"}. Contact details, firm affiliation and sources. Directory listing, not an endorsement.`,
    path: `/listing/${a.slug}`,
    ogType: "profile",
    index: isAttorneyIndexable(a),
  });
}

export default async function ListingPage({ params }: Props) {
  const { slug } = await params;
  const data = await resolve(slug);
  return data.kind === "org" ? <OrgProfile org={data.org} /> : <AttorneyProfile attorney={data.attorney} />;
}

type OrgData = Extract<NonNullable<Awaited<ReturnType<typeof load>>>, { kind: "org" }>["org"];
type AttorneyData = Extract<NonNullable<Awaited<ReturnType<typeof load>>>, { kind: "attorney" }>["attorney"];

function locationCrumbs(city: string, county: string, citySlug?: string, countySlug?: string): Crumb[] {
  const crumbs: Crumb[] = [{ name: "Home", href: "/" }, { name: "Lawyers", href: "/lawyers" }];
  if (countySlug) crumbs.push({ name: `${county} County`, href: `/lawyers/${countySlug}` });
  if (citySlug) crumbs.push({ name: city, href: `/lawyers/${citySlug}` });
  return crumbs;
}

/** The listing's county Region and, when it is filed under a city, that city's Region. */
function placeRegions(region: { type: string; name: string; population: number | null; judicialDistrict: number | null; countySeat: string | null; parent: { type: string; name: string; population: number | null; judicialDistrict: number | null; countySeat: string | null } | null } | null) {
  if (!region) return null;
  if (region.type === "COUNTY") return { county: region, city: null };
  if (region.type === "CITY" && region.parent?.type === "COUNTY") return { county: region.parent, city: region };
  return null;
}

function OrgProfile({ org }: { org: OrgData }) {
  const phone = formatPhone(org.phone);
  const primary = org.categories.find((c) => c.isPrimary)?.category ?? org.categories[0]?.category;
  const citySlug = org.region?.slug;
  const countySlug = org.region?.parent?.slug;
  const crumbs = [...locationCrumbs(org.city, org.county, citySlug, countySlug), { name: org.name, href: `/listing/${org.slug}` }];
  const hours = org.hours as Record<string, string> | null;
  const orgPlace = placeRegions(org.region);

  const jsonLd = {
    "@context": "https://schema.org",
    // Courts and agencies are places, not legal businesses.
    "@type": org.entityType === "COURT" ? "Courthouse" : org.entityType === "GOV" ? "GovernmentOffice" : "LegalService",
    name: org.name,
    url: siteUrl(`/listing/${org.slug}`),
    telephone: org.phone ?? undefined,
    email: org.email ?? undefined,
    // Only a logo stored on our own image host (the firm's own, or uploaded by its owner).
    logo: org.logoUrl ? (org.logoUrl.startsWith("/") ? siteUrl(org.logoUrl) : org.logoUrl) : undefined,
    image: org.logoUrl ? (org.logoUrl.startsWith("/") ? siteUrl(org.logoUrl) : org.logoUrl) : undefined,
    address: { "@type": "PostalAddress", streetAddress: [org.addressLine1, org.addressLine2].filter(Boolean).join(", ") || undefined, addressLocality: org.city, addressRegion: "ID", postalCode: org.postalCode ?? undefined, addressCountry: "US" },
    geo: org.latitude && org.longitude ? { "@type": "GeoCoordinates", latitude: org.latitude, longitude: org.longitude } : undefined,
    areaServed: { "@type": "AdministrativeArea", name: `${org.county} County, Idaho` },
    knowsAbout: org.categories.map((c) => c.category.name),
    sameAs: [org.website, ...org.externalProfiles.map((p) => p.url)].filter(Boolean),
    employee: org.attorneys.map((a) => ({ "@type": "Person", name: a.fullName, jobTitle: "Attorney", url: siteUrl(`/listing/${a.slug}`) })),
    // Deliberately no AggregateRating: third-party ratings are not ours to mark up.
  };

  return (
    <article aria-labelledby="listing-name" className="mx-auto max-w-5xl px-4 py-6">
      <Breadcrumbs items={crumbs} />
      <div className="mt-6 flex flex-wrap items-start gap-5">
        <Avatar name={org.name} src={org.logoUrl} size={96} />
        <div className="min-w-0 flex-1">
          <h1 id="listing-name" className="text-3xl font-bold tracking-tight">{org.name}</h1>
          <p className="mt-1 text-lg text-muted-foreground">
            {TYPE_LABEL[org.entityType]} in {org.city}, Idaho
          </p>
          {org.isVerified ? <p className="mt-2 font-semibold text-success">✓ Claimed and verified by the provider</p> : null}
        </div>
      </div>

      <div className="mt-8 grid gap-10 md:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-8">
          {org.description ? (
            <section aria-labelledby="about-heading">
              <h2 id="about-heading" className="text-xl font-bold">
                About
              </h2>
              <p className="mt-2 whitespace-pre-line">{org.description}</p>
            </section>
          ) : null}

          {org.categories.length ? (
            <section aria-labelledby="areas-heading">
              <h2 id="areas-heading" className="text-xl font-bold">
                {org.entityType === "FIRM" || org.entityType === "SOLO" ? "Practice areas" : "Services"}
              </h2>
              <ul className="mt-3 space-y-3">
                {org.categories.map(({ category }) => (
                  <li key={category.id}>
                    <Link href={citySlug ? `/${category.slug}/${citySlug}` : `/${category.slug}`} className="link font-semibold">
                      {category.name}
                      {citySlug ? <span className="sr-only"> listings in {org.city}</span> : null}
                    </Link>
                    {category.description ? <p className="mt-0.5 text-sm text-muted-foreground">{category.description}</p> : null}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm text-muted-foreground">The notes under each area describe what that kind of matter generally involves in Idaho. They are not a statement about this provider&apos;s experience or results.</p>
            </section>
          ) : null}

          {org.attorneys.length ? (
            <section aria-labelledby="attorneys-heading">
              <h2 id="attorneys-heading" className="text-xl font-bold">
                Attorneys
              </h2>
              <ul className="mt-2 space-y-1">
                {org.attorneys.map((a) => (
                  <li key={a.id}>
                    <Link href={`/listing/${a.slug}`} className="link">
                      {a.fullName}
                    </Link>
                    {a.title ? <span className="text-muted-foreground">, {a.title}</span> : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <RelatedGuides listingIds={[org.id]} categorySlugs={org.categories.map((c) => c.category.slug)} />

          <Suspense fallback={null}>
            <RatingsElsewhere profiles={org.externalProfiles.filter((p) => p.kind === "official-api")} />
          </Suspense>

          <section aria-labelledby="sources-heading">
            <h2 id="sources-heading" className="text-xl font-bold">
              Where this information comes from
            </h2>
            <ul className="mt-2 space-y-1 text-sm">
              {org.sourceRecords.map((s) => (
                <li key={s.id}>
                  <a href={s.sourceUrl} className="link" rel="nofollow noopener">
                    {s.sourceName}
                    <span className="sr-only"> (external site)</span>
                  </a>{" "}
                  <span className="text-muted-foreground">— checked {s.retrievedAt.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</span>
                </li>
              ))}
            </ul>
            {!org.isClaimed && org.sourceRecords.some((s) => /inferred/i.test(s.licenseNotes ?? "")) ? (
              <p className="mt-2 text-sm">
                The practice areas above were inferred from search listings and have not been confirmed by the provider. If this is your listing, you can claim it and correct them.
              </p>
            ) : null}
            {org.externalProfiles.length ? (
              <>
                <h3 className="mt-4 font-bold">Also listed on</h3>
                <ul className="mt-1 space-y-1 text-sm">
                  {org.externalProfiles.map((p) => (
                    <li key={p.id}>
                      <a href={p.url} className="link" rel="nofollow noopener">
                        See profile on {p.sourceName}
                        <span className="sr-only"> (external site)</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </section>

          {org.isClaimed && org.status === "PUBLISHED" ? (
            <section aria-labelledby="message-heading" className="rounded-lg border border-border p-4">
              <h2 id="message-heading" className="text-xl font-bold">
                Send a message to {org.name}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">Your message goes to the provider, who manages this listing. Sending it doesn&apos;t make you their client.</p>
              <div className="mt-4">
                <LeadForm action={sendLead.bind(null, org.id)} providerName={org.name} />
              </div>
            </section>
          ) : null}

          {org.status === "PUBLISHED" ? <ReviewsSection org={{ id: org.id, name: org.name }} /> : null}

          <aside aria-label="Disclaimer" className="rounded-lg border border-border bg-surface p-4 text-sm">
            <p>{LISTING_DISCLAIMER}</p>
          </aside>
        </div>

        <div className="space-y-6">
          <section aria-labelledby="contact-heading" className="rounded-lg border border-border p-4">
            <h2 id="contact-heading" className="text-xl font-bold">
              Contact
            </h2>
            <dl className="mt-3 space-y-3">
              {org.addressLine1 ? (
                <div>
                  <dt className="font-semibold">Address</dt>
                  <dd>
                    <address className="not-italic">
                      {org.addressLine1}
                      {org.addressLine2 ? <><br />{org.addressLine2}</> : null}
                      <br />
                      {org.city}, ID {org.postalCode}
                    </address>
                  </dd>
                </div>
              ) : null}
              {phone ? (
                <div>
                  <dt className="font-semibold">Phone</dt>
                  <dd>
                    <a href={`tel:${org.phone}`} className="link" data-gtag="call_click">
                      {phone}
                    </a>
                  </dd>
                </div>
              ) : null}
              {org.website ? (
                <div>
                  <dt className="font-semibold">Website</dt>
                  <dd className="break-words">
                    <a href={org.website} className="link" rel="nofollow noopener">
                      {org.website.replace(/^https?:\/\/(www\.)?/, "")}
                      <span className="sr-only"> (external site)</span>
                    </a>
                  </dd>
                </div>
              ) : null}
              {org.languages.length ? (
                <div>
                  <dt className="font-semibold">Languages</dt>
                  <dd>{org.languages.join(", ")}</dd>
                </div>
              ) : null}
            </dl>
          </section>

          {hours && Object.keys(hours).length ? (
            <section aria-labelledby="hours-heading" className="rounded-lg border border-border p-4">
              <h2 id="hours-heading" className="text-xl font-bold">
                Hours
              </h2>
              {"text" in hours ? (
                <p className="mt-2">{hours.text}</p>
              ) : (
                <table className="mt-2 w-full text-sm">
                  <caption className="sr-only">Office hours</caption>
                  <tbody>
                    {DAYS.filter((d) => hours[d]).map((d) => (
                      <tr key={d}>
                        <th scope="row" className="py-1 pr-3 text-left font-semibold capitalize">
                          {d}
                        </th>
                        <td className="py-1">{hours[d]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          ) : null}

          {orgPlace ? <CourtsBlock county={orgPlace.county} city={orgPlace.city} showPopulation /> : null}

          <nav aria-label="More in this area" className="rounded-lg border border-border p-4">
            <h2 className="text-xl font-bold">More in this area</h2>
            <ul className="mt-2 space-y-1">
              {citySlug ? (
                <li>
                  <Link href={`/lawyers/${citySlug}`} className="link">
                    Lawyers in {org.city}
                  </Link>
                </li>
              ) : null}
              {countySlug ? (
                <li>
                  <Link href={`/lawyers/${countySlug}`} className="link">
                    Lawyers in {org.county} County
                  </Link>
                </li>
              ) : null}
              {primary && citySlug ? (
                <li>
                  <Link href={`/${primary.slug}/${citySlug}`} className="link">
                    {categoryNoun(primary)} in {org.city}
                  </Link>
                </li>
              ) : null}
            </ul>
          </nav>

          <section aria-labelledby="owner-heading" className="rounded-lg border border-border p-4">
            <h2 id="owner-heading" className="text-xl font-bold">
              Is this your listing?
            </h2>
            <ul className="mt-2 space-y-1">
              {!org.isClaimed ? (
                <li>
                  <Link href={`/claim/${org.id}`} className="link">
                    Claim this listing
                  </Link>
                </li>
              ) : null}
              <li>
                <Link href={`/claim/${org.id}?action=remove`} className="link">
                  Remove this listing
                </Link>
              </li>
              <li>
                <Link href={`/contact?listing=${org.slug}`} className="link">
                  Report incorrect information
                </Link>
              </li>
            </ul>
          </section>
        </div>
      </div>
      <JsonLd data={jsonLd} />
    </article>
  );
}

function AttorneyProfile({ attorney: a }: { attorney: AttorneyData }) {
  const org = a.organization;
  const citySlug = org?.region?.slug;
  const countySlug = org?.region?.parent?.slug;
  const crumbs: Crumb[] = [...(org ? locationCrumbs(org.city, org.county, citySlug, countySlug) : [{ name: "Home", href: "/" }, { name: "Lawyers", href: "/lawyers" }]), { name: a.fullName, href: `/listing/${a.slug}` }];
  const phone = formatPhone(a.phone ?? org?.phone);
  const verified = a.licenseVerifiedAt && a.barStatus !== "UNKNOWN";
  const attorneyPlace = placeRegions(org?.region ?? null);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: a.fullName,
    jobTitle: "Attorney",
    url: siteUrl(`/listing/${a.slug}`),
    telephone: a.phone ?? org?.phone ?? undefined,
    worksFor: org ? { "@type": "LegalService", name: org.name, url: siteUrl(`/listing/${org.slug}`) } : undefined,
    workLocation: org ? { "@type": "Place", address: { "@type": "PostalAddress", addressLocality: org.city, addressRegion: "ID", addressCountry: "US" } } : undefined,
    sameAs: [a.website, a.licenseSourceUrl].filter(Boolean),
  };

  return (
    <article aria-labelledby="listing-name" className="mx-auto max-w-4xl px-4 py-6">
      <Breadcrumbs items={crumbs} />
      <div className="mt-6 flex flex-wrap items-start gap-5">
        <Avatar name={a.fullName} src={a.headshotUrl} size={96} />
        <div>
          <h1 id="listing-name" className="text-3xl font-bold tracking-tight">{a.fullName}</h1>
          <p className="mt-1 text-lg text-muted-foreground">
            Attorney{a.title ? `, ${a.title}` : ""}
            {org ? (
              <>
                {" at "}
                <Link href={`/listing/${org.slug}`} className="link">
                  {org.name}
                </Link>
              </>
            ) : null}
          </p>
        </div>
      </div>

      <div className="mt-8 space-y-8">
        {a.bio ? (
          <section aria-labelledby="bio-heading">
            <h2 id="bio-heading" className="text-xl font-bold">
              About
            </h2>
            <p className="mt-2 whitespace-pre-line">{a.bio}</p>
          </section>
        ) : null}

        <section aria-labelledby="license-heading">
          <h2 id="license-heading" className="text-xl font-bold">
            Idaho license
          </h2>
          {verified ? (
            <p className="mt-2">
              Status <strong>{a.barStatus.toLowerCase()}</strong> on the Idaho State Bar roster as of {a.licenseVerifiedAt!.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}
              {a.barAdmissionYear ? `; admitted ${a.barAdmissionYear}` : ""}.{" "}
              {a.licenseSourceUrl ? (
                <a href={a.licenseSourceUrl} className="link" rel="nofollow noopener">
                  View on the Idaho State Bar roster<span className="sr-only"> (external site)</span>
                </a>
              ) : null}
            </p>
          ) : (
            <p className="mt-2">
              We have not yet verified this attorney against the Idaho State Bar roster. You can check any lawyer&apos;s license status yourself on the{" "}
              <a href="https://isb.idaho.gov/" className="link" rel="noopener">
                Idaho State Bar website<span className="sr-only"> (external site)</span>
              </a>
              .
            </p>
          )}
        </section>

        {phone || org ? (
          <section aria-labelledby="contact-heading">
            <h2 id="contact-heading" className="text-xl font-bold">
              Contact
            </h2>
            <ul className="mt-2 space-y-1">
              {phone ? (
                <li>
                  Phone:{" "}
                  <a href={`tel:${a.phone ?? org?.phone}`} className="link" data-gtag="call_click">
                    {phone}
                  </a>
                </li>
              ) : null}
              {org ? (
                <li>
                  Office: {org.city}, Idaho ({org.county} County)
                </li>
              ) : null}
            </ul>
          </section>
        ) : null}

        {attorneyPlace ? <CourtsBlock county={attorneyPlace.county} city={attorneyPlace.city} showPopulation /> : null}

        <RelatedGuides listingIds={[a.id, ...(org ? [org.id] : [])]} categorySlugs={org ? org.categories.map((c) => c.category.slug) : []} />

        <section aria-labelledby="sources-heading">
          <h2 id="sources-heading" className="text-xl font-bold">
            Where this information comes from
          </h2>
          <ul className="mt-2 space-y-1 text-sm">
            {a.sourceRecords.map((s) => (
              <li key={s.id}>
                <a href={s.sourceUrl} className="link" rel="nofollow noopener">
                  {s.sourceName}
                  <span className="sr-only"> (external site)</span>
                </a>{" "}
                <span className="text-muted-foreground">— checked {s.retrievedAt.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</span>
              </li>
            ))}
          </ul>
        </section>

        <aside aria-label="Disclaimer" className="rounded-lg border border-border bg-surface p-4 text-sm">
          <p>{LISTING_DISCLAIMER}</p>
        </aside>
      </div>
      <JsonLd data={jsonLd} />
    </article>
  );
}
