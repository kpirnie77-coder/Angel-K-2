import Link from "next/link";
import type { ListingStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { Pagination } from "@/components/pagination";
import { Button, ButtonLink } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { bulkSetStatus } from "../actions";

export const metadata = { title: "Listings" };
export const dynamic = "force-dynamic";

const STATUSES: ListingStatus[] = ["PUBLISHED", "DRAFT", "UNPUBLISHED", "DUPLICATE", "CLOSED"];
const PER = 50;

type Props = { searchParams: Promise<{ q?: string; status?: string; county?: string; page?: string; msg?: string; skipped?: string }> };

export default async function AdminListings({ searchParams }: Props) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const status = STATUSES.includes(sp.status as ListingStatus) ? (sp.status as ListingStatus) : undefined;
  const where: Prisma.OrganizationWhereInput = {
    ...(status ? { status } : {}),
    ...(sp.county ? { county: sp.county } : {}),
    ...(sp.q ? { OR: [{ name: { contains: sp.q, mode: "insensitive" } }, { city: { contains: sp.q, mode: "insensitive" } }, { phone: { contains: sp.q.replace(/\D/g, "") || sp.q } }] } : {}),
  };
  const [rows, total, counties, counts] = await Promise.all([
    prisma.organization.findMany({ where, orderBy: { updatedAt: "desc" }, skip: (page - 1) * PER, take: PER, select: { id: true, name: true, city: true, county: true, status: true, statusReason: true, entityType: true, isClaimed: true, featuredTier: true, updatedAt: true } }),
    prisma.organization.count({ where }),
    prisma.organization.groupBy({ by: ["county"], orderBy: { county: "asc" } }),
    prisma.organization.groupBy({ by: ["status"], _count: { status: true } }),
  ]);
  const qs = new URLSearchParams(Object.entries({ q: sp.q, status: sp.status, county: sp.county }).filter(([, v]) => v) as [string, string][]);
  const back = `/admin/listings${qs.size ? `?${qs}` : ""}`;
  const [msgCount, msgStatus] = (sp.msg ?? "").split("-");

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">Listings</h1>
        <ButtonLink href="/admin/listings/new">Add a listing</ButtonLink>
      </div>
      <p className="mt-2 text-muted-foreground">
        {counts.map((c) => `${c._count.status} ${c.status.toLowerCase()}`).join(" · ") || "No listings yet."}
      </p>

      {sp.msg ? (
        <div role="status" className="mt-4 rounded-lg border-2 border-success p-3 font-semibold">
          {sp.msg === "none" ? "Select at least one listing and a status." : `${msgCount} ${Number(msgCount) === 1 ? "listing" : "listings"} set to ${msgStatus?.toLowerCase()}.`}
          {sp.skipped ? ` ${sp.skipped} skipped because their city isn't in the Idaho lookup.` : ""}
        </div>
      ) : null}

      <form method="get" className="mt-6 grid gap-3 rounded-lg bg-surface p-4 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end" aria-label="Filter listings">
        <div>
          <label htmlFor="f-q" className="mb-1 block font-semibold">Name, city or phone</label>
          <Input id="f-q" name="q" type="search" defaultValue={sp.q} />
        </div>
        <div>
          <label htmlFor="f-status" className="mb-1 block font-semibold">Status</label>
          <Select id="f-status" name="status" defaultValue={sp.status ?? ""}>
            <option value="">Any status</option>
            {STATUSES.map((s) => <option key={s} value={s}>{s.toLowerCase()}</option>)}
          </Select>
        </div>
        <div>
          <label htmlFor="f-county" className="mb-1 block font-semibold">County</label>
          <Select id="f-county" name="county" defaultValue={sp.county ?? ""}>
            <option value="">Any county</option>
            {counties.map((c) => <option key={c.county} value={c.county}>{c.county}</option>)}
          </Select>
        </div>
        <Button type="submit" variant="outline">Filter</Button>
      </form>

      <form action={bulkSetStatus} className="mt-6">
        <input type="hidden" name="back" value={back} />
        <fieldset className="flex flex-wrap items-end gap-3">
          <legend className="sr-only">Change status of selected listings</legend>
          <div>
            <label htmlFor="bulkStatus" className="mb-1 block font-semibold">Set selected listings to</label>
            <Select id="bulkStatus" name="bulkStatus" defaultValue="PUBLISHED" className="w-48">
              {STATUSES.filter((s) => s !== "DUPLICATE").map((s) => <option key={s} value={s}>{s.toLowerCase()}</option>)}
            </Select>
          </div>
          <Button type="submit">Apply</Button>
        </fieldset>

        <div className="relative mt-4 overflow-x-auto" tabIndex={0} role="region" aria-label="Listings table">
          <table className="w-full min-w-[720px] text-left">
            <caption className="py-2 text-left text-muted-foreground">
              {total.toLocaleString()} {total === 1 ? "listing" : "listings"}, most recently updated first
            </caption>
            <thead>
              <tr className="border-b-2 border-border">
                <th scope="col" className="w-12 py-2"><span className="sr-only">Select</span></th>
                <th scope="col" className="py-2 pr-4">Name</th>
                <th scope="col" className="py-2 pr-4">Location</th>
                <th scope="col" className="py-2 pr-4">Type</th>
                <th scope="col" className="py-2 pr-4">Status</th>
                <th scope="col" className="py-2">Updated</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-border align-top">
                  <td className="py-2">
                    <input type="checkbox" name="ids" value={r.id} id={`sel-${r.id}`} className="h-6 w-6" aria-label={`Select ${r.name}`} />
                  </td>
                  <td className="py-2 pr-4">
                    <Link href={`/admin/listings/${r.id}`} className="link font-semibold">{r.name}</Link>
                    {r.isClaimed ? <span className="ml-2 text-sm">(claimed)</span> : null}
                    {r.featuredTier === "FEATURED" ? <span className="ml-2 text-sm">(featured)</span> : null}
                  </td>
                  <td className="py-2 pr-4">{r.city}, {r.county}</td>
                  <td className="py-2 pr-4">{r.entityType.toLowerCase()}</td>
                  <td className="py-2 pr-4">
                    {r.status.toLowerCase()}
                    {r.statusReason ? <span className="block text-sm text-muted-foreground">{r.statusReason}</span> : null}
                  </td>
                  <td className="py-2 text-sm">{r.updatedAt.toLocaleDateString("en-US")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </form>
      <Pagination page={page} pages={Math.max(1, Math.ceil(total / PER))} href={(p) => { const u = new URLSearchParams(qs); if (p > 1) u.set("page", String(p)); return `/admin/listings${u.size ? `?${u}` : ""}`; }} />
    </div>
  );
}
