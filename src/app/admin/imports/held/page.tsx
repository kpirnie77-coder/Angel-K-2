import Link from "next/link";
import { prisma } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { planHeld } from "@/lib/import/held";
import { TAXONOMY } from "@/data/taxonomy";
import { publishHeldListings } from "../../actions";

export const metadata = { title: "Held listings" };
export const dynamic = "force-dynamic";

const nameOf = (slug: string) => TAXONOMY.find((t) => t.slug === slug)?.name ?? slug;

export default async function HeldListings({ searchParams }: { searchParams: Promise<{ msg?: string; n?: string; r?: string }> }) {
  const q = await searchParams;
  const plan = await planHeld(prisma);
  const publish = plan.filter((d) => d.action === "publish");
  const skip = plan.filter((d) => d.action === "skip");
  const by = (f: (d: (typeof plan)[number]) => boolean) => publish.filter(f).length;
  const newCities = [...new Set(publish.filter((d) => d.newCity).map((d) => d.city))];
  return (
    <div>
      <p>
        <Link href="/admin/imports" className="link">Back to Imports</Link>
      </p>
      <h1 className="mt-2 text-3xl font-bold">Held listings</h1>
      {q.msg === "published" ? (
        <p role="status" className="mt-4 rounded-lg border-2 border-success p-3 font-semibold">
          Published {q.n ?? 0} listings. {Number(q.r) ? `${q.r} more are ready.` : "All ready listings are published."}
        </p>
      ) : null}
      <p className="mt-2 max-w-2xl">
        Import rows that were held because no practice area matched, or because their town wasn&apos;t in the Idaho lookup. They&apos;re checked again with the current practice areas and towns. Practice areas come from the source first, then from the firm&apos;s own name when it states one. Possible duplicates of published listings and businesses that aren&apos;t law practices stay held.
      </p>
      <dl className="mt-4 grid max-w-2xl grid-cols-2 gap-2 text-base">
        <dt>Ready to publish</dt>
        <dd className="font-semibold">{publish.length}</dd>
        <dt>…with practice areas from the source</dt>
        <dd>{by((d) => d.categoriesFrom === "source")}</dd>
        <dt>…with practice areas from the firm&apos;s name</dt>
        <dd>{by((d) => d.categoriesFrom === "name")}</dd>
        <dt>…with no practice area listed</dt>
        <dd>{by((d) => d.categoriesFrom === "none")}</dd>
        <dt>Towns to add</dt>
        <dd>{newCities.length ? newCities.join(", ") : "none"}</dd>
        <dt>Staying held</dt>
        <dd className="font-semibold">{skip.length}</dd>
      </dl>
      {publish.length ? (
        <form action={publishHeldListings} className="mt-4">
          <Button type="submit">Publish the next {Math.min(150, publish.length)}</Button>
        </form>
      ) : null}
      <section aria-labelledby="skip-h" className="mt-8">
        <h2 id="skip-h" className="text-2xl font-bold">Staying held ({skip.length})</h2>
        <ul className="mt-2 space-y-1 text-base">
          {skip.map((d) => (
            <li key={d.id}>
              <Link href={`/admin/listings/${d.id}`} className="link">{d.name}</Link>, {d.city}: {d.reason}
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="pub-h" className="mt-8">
        <h2 id="pub-h" className="text-2xl font-bold">Ready to publish ({publish.length})</h2>
        <ul className="mt-2 space-y-1 text-base">
          {publish.map((d) => (
            <li key={d.id}>
              <Link href={`/admin/listings/${d.id}`} className="link">{d.name}</Link>, {d.city}: {d.categorySlugs.length ? d.categorySlugs.map(nameOf).join(", ") : "no practice area listed"}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
