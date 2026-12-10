import Link from "next/link";
import { prisma } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { formatPhone, domainOf } from "@/lib/normalize";
import { dismissDuplicate, mergeDuplicate, unmergeListing } from "../actions";

export const metadata = { title: "Duplicates" };
export const dynamic = "force-dynamic";

const MSG: Record<string, string> = {
  merged: "Listings merged. The old address now redirects to the listing you kept.",
  dismissed: "Marked as two different providers.",
  unmerged: "Merge undone. Both listings are back as they were.",
};

const orgSelect = {
  id: true,
  name: true,
  slug: true,
  status: true,
  entityType: true,
  addressLine1: true,
  city: true,
  postalCode: true,
  phone: true,
  website: true,
  isClaimed: true,
  featuredTier: true,
  categories: { select: { category: { select: { name: true } } } },
  _count: { select: { sourceRecords: true, attorneys: true } },
} as const;

export default async function Duplicates({ searchParams }: { searchParams: Promise<{ msg?: string; error?: string }> }) {
  const { msg, error } = await searchParams;
  const [pairs, merged] = await Promise.all([
    // Pairs where one side was merged elsewhere stay hidden (and come back if that merge is undone).
    prisma.duplicateCandidate.findMany({ where: { status: "PENDING", a: { status: { not: "DUPLICATE" } }, b: { status: { not: "DUPLICATE" } } }, orderBy: { score: "desc" }, take: 50, include: { a: { select: orgSelect }, b: { select: orgSelect } } }),
    prisma.organization.findMany({ where: { status: "DUPLICATE" }, orderBy: { updatedAt: "desc" }, take: 20, select: { id: true, name: true, city: true, mergedIntoId: true, updatedAt: true } }),
  ]);
  const survivors = await prisma.organization.findMany({ where: { id: { in: merged.map((m) => m.mergedIntoId).filter((x): x is string => !!x) } }, select: { id: true, name: true } });
  const survivorName = new Map(survivors.map((s) => [s.id, s.name]));

  return (
    <div>
      <h1 className="text-3xl font-bold">Duplicates</h1>
      <p className="mt-2 max-w-3xl text-muted-foreground">
        Imports flag pairs that may be the same provider (score 0.65–0.85: same phone, similar name, same ZIP code or website). Merging keeps one listing, moves sources, attorneys and categories onto it, and redirects the other listing&apos;s address. Every merge can be undone below.
      </p>
      {msg && MSG[msg] ? (
        <p role="status" className="mt-4 rounded-lg border-2 border-success p-3 font-semibold">
          {MSG[msg]}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-4 rounded-lg border-2 border-danger p-3 font-semibold">
          Not merged: {error}
        </p>
      ) : null}

      <section aria-labelledby="pairs-h" className="mt-8">
        <h2 id="pairs-h" className="text-2xl font-bold">
          Possible duplicates ({pairs.length})
        </h2>
        {pairs.length ? (
          <ul className="mt-4 space-y-6">
            {pairs.map((p) => {
              const rows: [string, (o: typeof p.a) => React.ReactNode][] = [
                ["Status", (o) => o.status.toLowerCase()],
                ["Address", (o) => [o.addressLine1, o.city, o.postalCode].filter(Boolean).join(", ")],
                ["Phone", (o) => formatPhone(o.phone) ?? "—"],
                ["Website", (o) => domainOf(o.website) ?? "—"],
                ["Categories", (o) => o.categories.map((c) => c.category.name).join(", ") || "—"],
                ["Sources / attorneys", (o) => `${o._count.sourceRecords} / ${o._count.attorneys}`],
                ["Claimed or featured", (o) => [o.isClaimed ? "claimed" : null, o.featuredTier !== "NONE" ? "featured" : null].filter(Boolean).join(", ") || "no"],
              ];
              const label = `${p.a.name} and ${p.b.name}`;
              return (
                <li key={p.id} className="rounded-lg border border-border p-4">
                  <h3 className="text-lg font-bold">
                    Score {p.score.toFixed(2)}: {p.reasons.join(", ")}
                  </h3>
                  <div className="relative mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label={`Comparison of ${label}`}>
                    <table className="w-full min-w-[36rem] text-left text-sm">
                      <caption className="sr-only">Comparison of {label}</caption>
                      <thead>
                        <tr className="border-b border-border">
                          <th scope="col" className="py-2 pr-3">
                            Field
                          </th>
                          <th scope="col" className="py-2 pr-3">
                            <Link href={`/admin/listings/${p.a.id}`} className="link">
                              {p.a.name}
                            </Link>{" "}
                            <span className="font-normal text-muted-foreground">(existing)</span>
                          </th>
                          <th scope="col" className="py-2">
                            <Link href={`/admin/listings/${p.b.id}`} className="link">
                              {p.b.name}
                            </Link>{" "}
                            <span className="font-normal text-muted-foreground">(newer)</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map(([name, get]) => (
                          <tr key={name} className="border-b border-border align-top">
                            <th scope="row" className="py-2 pr-3 font-semibold">
                              {name}
                            </th>
                            <td className="py-2 pr-3">{get(p.a)}</td>
                            <td className="py-2">{get(p.b)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-3">
                    <form action={mergeDuplicate}>
                      <input type="hidden" name="keepId" value={p.a.id} />
                      <input type="hidden" name="dropId" value={p.b.id} />
                      <Button type="submit">
                        Keep {p.a.name}
                        <span className="sr-only">, merge {p.b.name} into it</span>
                      </Button>
                    </form>
                    <form action={mergeDuplicate}>
                      <input type="hidden" name="keepId" value={p.b.id} />
                      <input type="hidden" name="dropId" value={p.a.id} />
                      <Button type="submit" variant="outline">
                        Keep {p.b.name}
                        <span className="sr-only">, merge {p.a.name} into it</span>
                      </Button>
                    </form>
                    <form action={dismissDuplicate}>
                      <input type="hidden" name="candidateId" value={p.id} />
                      <Button type="submit" variant="outline">
                        Not duplicates
                        <span className="sr-only">: {label}</span>
                      </Button>
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-3">No possible duplicates waiting.</p>
        )}
      </section>

      <section aria-labelledby="merged-h" className="mt-10">
        <h2 id="merged-h" className="text-2xl font-bold">
          Recently merged ({merged.length})
        </h2>
        {merged.length ? (
          <ul className="mt-4 space-y-3">
            {merged.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-3">
                <p className="flex-1">
                  <strong>{m.name}</strong> ({m.city}) merged into {m.mergedIntoId ? (survivorName.get(m.mergedIntoId) ?? "another listing") : "another listing"} on {m.updatedAt.toLocaleDateString("en-US")}.
                </p>
                <form action={unmergeListing}>
                  <input type="hidden" name="listingId" value={m.id} />
                  <Button type="submit" variant="outline">
                    Undo merge<span className="sr-only"> of {m.name}</span>
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3">Nothing merged yet.</p>
        )}
      </section>
    </div>
  );
}
