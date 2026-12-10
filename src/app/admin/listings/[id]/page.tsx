import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { updateListing } from "../../actions";
import { ListingForm } from "../listing-form";

export const metadata = { title: "Edit listing" };
export const dynamic = "force-dynamic";

export default async function EditListing({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> }) {
  const { id } = await params;
  const { created } = await searchParams;
  const [org, categories, history] = await Promise.all([
    prisma.organization.findUnique({ where: { id }, include: { categories: true, sourceRecords: { orderBy: { retrievedAt: "desc" } }, attorneys: true } }),
    prisma.category.findMany({ where: { kind: { in: ["PRACTICE_AREA", "SERVICE_TYPE"] } }, orderBy: [{ kind: "asc" }, { name: "asc" }], select: { id: true, name: true, kind: true } }),
    prisma.auditLog.findMany({ where: { entityType: "Organization", entityId: id }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);
  if (!org) notFound();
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

      {org.attorneys.length ? (
        <section aria-labelledby="att-h" className="mt-10">
          <h2 id="att-h" className="text-2xl font-bold">Attorneys</h2>
          <ul className="mt-2 space-y-1">
            {org.attorneys.map((a) => <li key={a.id}>{a.fullName} — bar status {a.barStatus.toLowerCase()}{a.barNumber ? `, #${a.barNumber} (unverified)` : ""}</li>)}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="hist-h" className="mt-10">
        <h2 id="hist-h" className="text-2xl font-bold">History</h2>
        <ul className="mt-2 space-y-1 text-sm">
          {history.map((h) => <li key={h.id}>{h.createdAt.toLocaleString("en-US")} — {h.action}</li>)}
        </ul>
      </section>
    </div>
  );
}
