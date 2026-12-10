import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { addAttorney, addExternalProfile, matchThirdParty, recordBarCheckAction, refreshFromWebsite, removeExternalProfile, updateListing } from "../../actions";
import { Button } from "@/components/ui/button";
import { LINK_ONLY_SOURCES } from "@/lib/enrich/link-only";
import { ISB_ROSTER_URL } from "@/lib/enrich/isb";
import { placesConfigured } from "@/lib/enrich/places";
import { yelpConfigured } from "@/lib/enrich/yelp";
import { AddAttorneyForm, BarCheckForm, ProfileLinkForm } from "./data-forms";
import { ListingForm } from "../listing-form";
import { checkLogos, deleteLogo, uploadLogo, useWebsiteLogo } from "./logo-actions";
import { Avatar } from "@/components/avatar";
import { Flash } from "@/components/flash";
import { r2Configured } from "@/lib/images/r2";
import { LOGO_MIN_PX } from "@/lib/images/inspect";
import type { LogoCheck } from "@/lib/images/logo";

export const metadata = { title: "Edit listing" };
export const dynamic = "force-dynamic";

export default async function EditListing({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string; msg?: string; logo?: string; ok?: string }> }) {
  const { id } = await params;
  const { created, msg, logo, ok } = await searchParams;
  const [org, categories, history] = await Promise.all([
    prisma.organization.findUnique({ where: { id }, include: { categories: true, sourceRecords: { orderBy: { retrievedAt: "desc" } }, attorneys: { orderBy: { fullName: "asc" } }, externalProfiles: { orderBy: { sourceName: "asc" } } } }),
    prisma.category.findMany({ where: { kind: { in: ["PRACTICE_AREA", "SERVICE_TYPE"] } }, orderBy: [{ kind: "asc" }, { name: "asc" }], select: { id: true, name: true, kind: true } }),
    prisma.auditLog.findMany({ where: { entityType: "Organization", entityId: id }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);
  if (!org) notFound();
  const website = org.sourceRecords.find((s) => s.sourceName === "Firm website");
  const wp = (website?.payload ?? {}) as { logoCandidates?: unknown[]; logoChecks?: LogoCheck[] };
  const checks = wp.logoChecks ?? [];
  const storage = r2Configured();
  return (
    <div>
      <p><Link href="/admin/listings" className="link">← All listings</Link></p>
      <h1 className="mt-2 text-3xl font-bold">{org.name}</h1>
      <p className="mt-1 text-muted-foreground">
        {org.status === "PUBLISHED" ? <Link href={`/listing/${org.slug}`} className="link">View on site</Link> : "Not visible on the site"} · {org.county} County
      </p>
      {created ? <p role="status" className="mt-4 rounded-lg border-2 border-success p-3 font-semibold">Listing created.</p> : null}
      <div className="mt-6">
        <ListingForm
          action={updateListing.bind(null, org.id)}
          categories={categories}
          values={{ ...org, categoryIds: org.categories.map((c) => c.categoryId), primaryCategoryId: org.categories.find((c) => c.isPrimary)?.categoryId ?? null }}
        />
      </div>

      <section aria-labelledby="sources-h" className="mt-10">
        <h2 id="sources-h" className="text-2xl font-bold">Sources</h2>
        <ul className="mt-2 space-y-1">
          {org.sourceRecords.map((s) => (
            <li key={s.id}>
              <a href={s.sourceUrl} className="link" rel="noopener">{s.sourceName}<span className="sr-only"> (external site)</span></a> — {s.sourceType.toLowerCase()}, retrieved {s.retrievedAt.toLocaleDateString("en-US")}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="data-h" className="mt-10">
        <h2 id="data-h" className="text-2xl font-bold">Data sources</h2>
        {msg ? <Flash key={msg}>{msg}</Flash> : null}
        <p className="mt-2 max-w-3xl text-muted-foreground">
          The firm&apos;s website is read only where its robots.txt allows, at most once every 90 days (the button below reads it now). Google and Yelp matches store only their id and link; ratings are never stored.
        </p>
        <div className="mt-3 flex flex-wrap gap-3">
          <form action={refreshFromWebsite}>
            <input type="hidden" name="listingId" value={org.id} />
            <Button type="submit" variant="outline" disabled={!org.website}>
              Read firm website
            </Button>
          </form>
          <form action={matchThirdParty}>
            <input type="hidden" name="listingId" value={org.id} />
            <input type="hidden" name="provider" value="google" />
            <Button type="submit" variant="outline" disabled={!placesConfigured()}>
              Match on Google
            </Button>
          </form>
          <form action={matchThirdParty}>
            <input type="hidden" name="listingId" value={org.id} />
            <input type="hidden" name="provider" value="yelp" />
            <Button type="submit" variant="outline" disabled={!yelpConfigured()}>
              Match on Yelp
            </Button>
          </form>
        </div>
        {!org.website || !placesConfigured() || !yelpConfigured() ? (
          <p className="mt-2 text-sm text-muted-foreground">
            {[!org.website && "No website on file.", !placesConfigured() && "Google matching needs GOOGLE_PLACES_API_KEY.", !yelpConfigured() && "Yelp matching needs YELP_API_KEY."].filter(Boolean).join(" ")}
          </p>
        ) : null}

        <h3 className="mt-6 text-xl font-bold">Profiles on other sites</h3>
        {org.externalProfiles.length ? (
          <ul className="mt-2 space-y-2">
            {org.externalProfiles.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3">
                <a href={p.url} className="link" rel="noopener">
                  {p.sourceName}
                  <span className="sr-only"> (external site)</span>
                </a>
                <span className="text-sm text-muted-foreground">{p.kind === "official-api" ? "matched through the official API" : "link only"}</span>
                <form action={removeExternalProfile}>
                  <input type="hidden" name="profileId" value={p.id} />
                  <Button type="submit" variant="outline">
                    Remove<span className="sr-only"> {p.sourceName} link</span>
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2">None yet.</p>
        )}
        <div className="mt-4 max-w-3xl">
          <ProfileLinkForm action={addExternalProfile.bind(null, org.id)} sources={LINK_ONLY_SOURCES.map((s) => s.name)} />
        </div>
      </section>

      <section aria-labelledby="logo-h" className="mt-10">
        <h2 id="logo-h" className="scroll-mt-4 text-2xl font-bold">Logo</h2>
        {logo ? <Flash key={`${logo}-${ok}`} ok={ok === "1"}>{logo}</Flash> : null}
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <Avatar name={org.name} src={org.logoUrl} size={96} />
          <div>
            <p>{org.logoUrl ? "This logo is shown on the listing." : "No logo: the listing shows the firm's initials."}</p>
            {org.imageLicenseNote ? <p className="text-sm text-muted-foreground">{org.imageLicenseNote}{org.imageSourceUrl ? <> Source: <a href={org.imageSourceUrl} className="link break-all" rel="noopener">{org.imageSourceUrl}<span className="sr-only"> (external site)</span></a></> : null}</p> : null}
            {org.logoUrl ? (
              <form action={deleteLogo} className="mt-2">
                <input type="hidden" name="listingId" value={org.id} />
                <Button type="submit" variant="outline" size="sm">Remove logo</Button>
              </form>
            ) : null}
          </div>
        </div>
        <p className="mt-3 max-w-3xl text-muted-foreground">
          Only the firm&apos;s own logo: at least {LOGO_MIN_PX}×{LOGO_MIN_PX} pixels, not animated, and never a stock photo or a watermarked image. A person checks every logo before it&apos;s shown.
          {!storage ? " Saving logos needs Cloudflare R2 (see Settings)." : ""}
        </p>

        <h3 className="mt-5 text-xl font-bold">From the firm&apos;s website</h3>
        <form action={checkLogos} className="mt-2">
          <input type="hidden" name="listingId" value={org.id} />
          <Button type="submit" variant="outline" disabled={!wp.logoCandidates?.length}>Check website logos</Button>
          {!wp.logoCandidates?.length ? <span className="ml-3 text-sm text-muted-foreground">No candidates yet: use &ldquo;Read firm website&rdquo; above first.</span> : null}
        </form>
        {checks.length ? (
          <ul className="mt-3 space-y-3">
            {checks.map((c) => (
              <li key={c.url} className="flex flex-wrap items-center gap-4 rounded-lg border border-border p-3">
                {c.ok ? (
                  // Preview straight from the firm's site, for editors only; never shown publicly until approved.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.url} alt={`Logo candidate from the website (${c.from})`} width={96} height={96} className="h-24 w-24 rounded-md border border-border bg-white object-contain" loading="lazy" />
                ) : null}
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{c.from}{c.width ? `, ${c.width}×${c.height} ${c.type?.toUpperCase()}` : ""}</p>
                  <p className="break-all text-sm text-muted-foreground">{c.url}</p>
                  {c.problem ? <p className="text-sm">Can&apos;t use: {c.problem}</p> : null}
                </div>
                {c.ok ? (
                  <form action={useWebsiteLogo}>
                    <input type="hidden" name="listingId" value={org.id} />
                    <input type="hidden" name="url" value={c.url} />
                    <Button type="submit" disabled={!storage}>Use this logo<span className="sr-only"> ({c.from})</span></Button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}

        <h3 className="mt-6 text-xl font-bold">Upload a logo the firm sent you</h3>
        <form action={uploadLogo} className="mt-2 max-w-xl space-y-3">
          <input type="hidden" name="listingId" value={org.id} />
          <div>
            <label htmlFor="logo-file" className="block font-semibold">Logo file</label>
            <p id="logo-file-hint" className="text-sm text-muted-foreground">PNG, JPEG, WebP or GIF, up to 1.5 MB.</p>
            <input id="logo-file" name="logo-file" type="file" accept="image/png,image/jpeg,image/webp,image/gif" required aria-describedby="logo-file-hint" className="mt-1 block min-h-11" />
          </div>
          <div className="flex items-start gap-2">
            <input type="checkbox" id="logo-permission" name="logo-permission" required className="mt-1 h-5 w-5" />
            <label htmlFor="logo-permission">The firm gave us this logo to use on its listing.</label>
          </div>
          <Button type="submit" disabled={!storage}>Upload logo</Button>
        </form>
      </section>

      <section aria-labelledby="att-h" className="mt-10">
        <h2 id="att-h" className="text-2xl font-bold">Attorneys</h2>
        <p className="mt-2 max-w-3xl text-muted-foreground">
          Attorney profiles are public only after an editor checks the{" "}
          <a href={ISB_ROSTER_URL} className="link" rel="noopener">
            Idaho State Bar roster<span className="sr-only"> (external site)</span>
          </a>{" "}
          and records an active license here. Checks are due again after 30 days.
        </p>
        {org.attorneys.length ? (
          <ul className="mt-4 space-y-6">
            {org.attorneys.map((a) => (
              <li key={a.id} className="rounded-lg border border-border p-4">
                <h3 className="text-lg font-bold">{a.fullName}</h3>
                <p className="text-sm">
                  {a.licenseVerifiedAt
                    ? `Bar #${a.barNumber}, ${a.barStatus.toLowerCase()}, checked ${a.licenseVerifiedAt.toLocaleDateString("en-US")}.`
                    : `Not checked yet${a.barNumber ? ` (bar #${a.barNumber} from an import, unverified)` : ""}.`}{" "}
                  Profile {a.status === "PUBLISHED" ? "public" : "hidden"}.
                </p>
                <div className="mt-3">
                  <BarCheckForm action={recordBarCheckAction.bind(null, a.id)} attorneyId={a.id} name={a.fullName} current={{ barNumber: a.barNumber, barStatus: a.barStatus, admissionYear: a.barAdmissionYear }} />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2">No attorneys listed for this firm.</p>
        )}
        <h3 className="mt-6 text-xl font-bold">Add an attorney</h3>
        <div className="mt-2 max-w-xl">
          <AddAttorneyForm action={addAttorney.bind(null, org.id)} />
        </div>
      </section>

      <section aria-labelledby="hist-h" className="mt-10">
        <h2 id="hist-h" className="text-2xl font-bold">History</h2>
        <ul className="mt-2 space-y-1 text-sm">
          {history.map((h) => <li key={h.id}>{h.createdAt.toLocaleString("en-US")} — {h.action}</li>)}
        </ul>
      </section>
    </div>
  );
}
