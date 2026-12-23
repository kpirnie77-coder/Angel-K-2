import Link from "next/link";
import { prisma } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/avatar";
import { AUTO_LICENSE_PREFIX, autoLogoStats } from "@/lib/images/auto-logo";
import { pullWebsiteLogos, removeListingLogo } from "../../actions";

export const metadata = { title: "Logos and headshots" };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ msg?: string; sites?: string; added?: string; none?: string; show?: string; page?: string; n?: string }> };

const PER_PAGE = 30;

export default async function Logos({ searchParams }: Props) {
  const q = await searchParams;
  const stats = await autoLogoStats(prisma);
  const showAll = q.show === "all";
  const where = { status: "PUBLISHED" as const, logoUrl: { not: null }, ...(showAll ? {} : { imageLicenseNote: { startsWith: AUTO_LICENSE_PREFIX } }) };
  // One tile per image: a firm's logo shared by many of its lawyers is reviewed (and removed) once.
  const rows = await prisma.organization.findMany({
    where,
    select: { id: true, name: true, city: true, logoUrl: true, imageSourceUrl: true, imageLicenseNote: true },
    orderBy: { name: "asc" },
  });
  const byImage = new Map<string, typeof rows>();
  for (const r of rows) byImage.set(r.logoUrl!, [...(byImage.get(r.logoUrl!) ?? []), r]);
  const groups = [...byImage.values()].sort((a, b) => b.length - a.length || a[0].name.localeCompare(b[0].name));
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(groups.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number(q.page) || 1));
  const shown = groups.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const pageHref = (n: number) => `/admin/imports/logos?${showAll ? "show=all&" : ""}page=${n}#gallery-h`;

  return (
    <div>
      <p>
        <Link href="/admin/imports" className="link">Back to Imports</Link>
      </p>
      <h1 className="mt-2 text-3xl font-bold">Logos and headshots</h1>
      <div id="result">
        {q.msg === "pulled" ? (
          <p role="status" className="mt-4 rounded-lg border-2 border-success p-3 font-semibold">
            Looked at {q.sites ?? 0} websites: {q.added ?? 0} listings got a logo, {q.none ?? 0} had none we could use.
          </p>
        ) : null}
        {q.msg === "removed" ? (
          <p role="status" className="mt-4 rounded-lg border-2 border-success p-3 font-semibold">
            Logo removed from {q.n ?? 1} {q.n && q.n !== "1" ? "listings" : "listing"}. They show initials instead, and the automatic pass won&apos;t add it back.
          </p>
        ) : null}
      </div>
      <p className="mt-2 max-w-3xl">
        For published listings with a website and no logo, this reads the firm&apos;s own home page and uses the logo it publishes there: its schema.org logo, app icon, or social share image, in that order. Directory, review and social sites, universities and government offices are skipped. Images must be at least 200×200 pixels and not animated. Owners can also upload a logo or headshot from their dashboard after claiming a listing.
      </p>
      <dl className="mt-4 grid max-w-2xl grid-cols-2 gap-2 text-base">
        <dt>Published listings</dt>
        <dd className="font-semibold">{stats.published}</dd>
        <dt>With a website</dt>
        <dd>{stats.withWebsite}</dd>
        <dt>Showing a logo or headshot</dt>
        <dd className="font-semibold">{stats.withLogo}</dd>
        <dt>From the firm&apos;s own website</dt>
        <dd>{stats.auto}</dd>
        <dt>Uploaded by the owner</dt>
        <dd>{stats.owner}</dd>
        <dt>Websites not looked at yet</dt>
        <dd className="font-semibold">{stats.waiting}</dd>
      </dl>
      {stats.waiting ? (
        <form action={pullWebsiteLogos} className="mt-4">
          <Button type="submit">Pull logos for the next 50 websites</Button>
          <p className="mt-1 text-sm text-muted-foreground">Takes up to a couple of minutes. The daily website check also does a few each day.</p>
        </form>
      ) : null}

      <section aria-labelledby="gallery-h" className="mt-8">
        <h2 id="gallery-h" className="scroll-mt-4 text-2xl font-bold">
          {showAll ? "Every listing with a logo" : "Logos added from firm websites"} ({total})
        </h2>
        <p className="mt-1">
          {showAll ? <Link href="/admin/imports/logos#gallery-h" className="link">Show only logos added from websites</Link> : <Link href="/admin/imports/logos?show=all#gallery-h" className="link">Show every listing with a logo</Link>}
        </p>
        <p className="mt-1 max-w-3xl text-muted-foreground">Remove any image that isn&apos;t the firm&apos;s own logo or the lawyer&apos;s photo, such as a stock photo, a banner or another company&apos;s logo.</p>
        <p className="mt-1">{total} listings share {groups.length} images.</p>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((g) => {
            const o = g[0];
            const label = g.length > 1 ? `${o.name} and ${g.length - 1} more` : o.name;
            return (
              <li key={o.logoUrl} className="flex items-start gap-3 rounded-lg border border-border p-3">
                <Avatar name={o.name} src={o.logoUrl} size={80} eager />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    <Link href={`/admin/listings/${o.id}`} className="link">{o.name}</Link>
                    {g.length > 1 ? <span className="font-normal"> and {g.length - 1} more {g.length === 2 ? "listing" : "listings"}</span> : null}
                  </p>
                  <p className="text-sm text-muted-foreground">{o.city}</p>
                  {o.imageSourceUrl ? (
                    <p className="break-all text-sm">
                      <a href={o.imageSourceUrl} className="link" rel="noopener noreferrer" target="_blank">Image source<span className="sr-only"> for {label}</span></a>
                    </p>
                  ) : (
                    <p className="text-sm">{o.imageLicenseNote ?? "Added by an editor"}</p>
                  )}
                  <div className="mt-2 flex items-center gap-2">
                    <input type="checkbox" id={`pick-${o.id}`} name="group" value={g.map((x) => x.id).join(",")} form="remove-selected" className="h-5 w-5" />
                    <label htmlFor={`pick-${o.id}`} className="text-sm">Select<span className="sr-only"> {label}</span></label>
                  </div>
                  <form action={removeListingLogo} className="mt-2">
                    <input type="hidden" name="page" value={page} />
                    {g.map((x) => <input key={x.id} type="hidden" name="listingId" value={x.id} />)}
                    <Button type="submit" variant="outline" size="sm">{g.length > 1 ? `Remove from all ${g.length}` : "Remove"}<span className="sr-only"> logo for {label}</span></Button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
        <form id="remove-selected" action={removeListingLogo} className="mt-4">
          <input type="hidden" name="page" value={page} />
          <Button type="submit" variant="outline">Remove selected logos</Button>
        </form>
        {pages > 1 ? (
          <nav aria-label="Logo pages" className="mt-4 flex flex-wrap items-center gap-4">
            {page > 1 ? <Link href={pageHref(page - 1)} className="link">Previous page</Link> : null}
            <span>Page {page} of {pages}</span>
            {page < pages ? <Link href={pageHref(page + 1)} className="link">Next page</Link> : null}
          </nav>
        ) : null}
      </section>
    </div>
  );
}
