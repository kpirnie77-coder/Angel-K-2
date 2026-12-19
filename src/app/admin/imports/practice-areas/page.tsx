import Link from "next/link";
import { prisma } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { planResearchedAreas } from "@/lib/import/research";
import { TAXONOMY } from "@/data/taxonomy";
import { applyResearchedPracticeAreas } from "../../actions";

export const metadata = { title: "Researched practice areas" };
export const dynamic = "force-dynamic";

const nameOf = (slug: string) => TAXONOMY.find((t) => t.slug === slug)?.name ?? slug;

export default async function ResearchedPracticeAreas({ searchParams }: { searchParams: Promise<{ msg?: string; n?: string }> }) {
  const q = await searchParams;
  const { matches, withoutAreas, researched } = await planResearchedAreas(prisma);
  return (
    <div>
      <p>
        <Link href="/admin/imports" className="link">Back to Imports</Link>
      </p>
      <h1 className="mt-2 text-3xl font-bold">Researched practice areas</h1>
      {q.msg === "added" ? (
        <p role="status" className="mt-4 rounded-lg border-2 border-success p-3 font-semibold">
          Added practice areas to {q.n ?? 0} listings.
        </p>
      ) : null}
      <p className="mt-2 max-w-2xl">
        Published listings that came in with no practice area, matched by exact name and town to the practice areas their own website or a directory profile lists. Each listing gets a source line linking to where the practice areas came from. Listings that already have a practice area are left alone.
      </p>
      <dl className="mt-4 grid max-w-2xl grid-cols-2 gap-2 text-base">
        <dt>Published listings with no practice area</dt>
        <dd className="font-semibold">{withoutAreas}</dd>
        <dt>Listings researched</dt>
        <dd>{researched}</dd>
        <dt>Ready to add</dt>
        <dd className="font-semibold">{matches.length}</dd>
      </dl>
      {matches.length ? (
        <form action={applyResearchedPracticeAreas} className="mt-4">
          <Button type="submit">Add practice areas to {matches.length} listings</Button>
        </form>
      ) : null}
      <section aria-labelledby="ready-h" className="mt-8">
        <h2 id="ready-h" className="text-2xl font-bold">Ready to add ({matches.length})</h2>
        <ul className="mt-2 space-y-1 text-base">
          {matches.map((m) => (
            <li key={m.id}>
              <Link href={`/admin/listings/${m.id}`} className="link">{m.name}</Link>, {m.city}: {m.areas.map(nameOf).join(", ")} (
              <a href={m.source} className="link" rel="noopener noreferrer" target="_blank">source</a>)
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
