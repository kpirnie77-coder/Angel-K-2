import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/authz";
import { Button } from "@/components/ui/button";
import { addRedirect, deleteRedirect } from "./actions";
import { RedirectForm } from "./form";

export const metadata = { title: "Redirects" };
export const dynamic = "force-dynamic";

export default async function Redirects({ searchParams }: { searchParams: Promise<{ msg?: string; q?: string }> }) {
  await requireRole("EDITOR", "/admin/redirects");
  const { msg, q } = await searchParams;
  const where = q ? { OR: [{ fromPath: { contains: q, mode: "insensitive" as const } }, { toPath: { contains: q, mode: "insensitive" as const } }] } : {};
  const [rows, total] = await Promise.all([prisma.redirect.findMany({ where, orderBy: { createdAt: "desc" }, take: 200 }), prisma.redirect.count()]);
  return (
    <div>
      <h1 className="text-3xl font-bold">Redirects</h1>
      {msg ? <p role="status" className="mt-4 rounded-lg border-2 border-success p-3 font-semibold">{msg}</p> : null}
      <p className="mt-2 max-w-3xl">
        A redirect sends visitors and search engines from an old address to a new one (a permanent 301). Renamed and merged listings get one automatically. Add one here when a page moves for another reason.
      </p>
      <section aria-labelledby="add-h" className="mt-6 max-w-3xl">
        <h2 id="add-h" className="text-2xl font-bold">Add a redirect</h2>
        <div className="mt-3">
          <RedirectForm action={addRedirect} />
        </div>
      </section>
      <section aria-labelledby="list-h" className="mt-10">
        <h2 id="list-h" className="text-2xl font-bold">All redirects ({total})</h2>
        <form role="search" className="mt-3 flex max-w-xl flex-wrap items-end gap-3" action="/admin/redirects">
          <div className="grow">
            <label htmlFor="q" className="block font-semibold">Find a path</label>
            <input id="q" name="q" defaultValue={q ?? ""} className="block min-h-11 w-full rounded-md border-2 border-input-border bg-background px-3" />
          </div>
          <Button type="submit" variant="outline">Search</Button>
        </form>
        {rows.length ? (
          <div className="relative mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="Redirects table">
            <table className="w-full min-w-[640px] text-left text-sm">
              <caption className="sr-only">Redirects{q ? ` matching ${q}` : ""}, newest first</caption>
              <thead>
                <tr className="border-b-2 border-border">
                  <th scope="col" className="py-2 pr-4">Old path</th>
                  <th scope="col" className="py-2 pr-4">Goes to</th>
                  <th scope="col" className="py-2 pr-4">Added</th>
                  <th scope="col" className="py-2"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-border align-top">
                    <td className="py-2 pr-4 font-mono">{r.fromPath}</td>
                    <td className="py-2 pr-4 font-mono"><Link href={r.toPath} className="link">{r.toPath}</Link></td>
                    <td className="py-2 pr-4">{r.createdAt.toLocaleDateString("en-US")}</td>
                    <td className="py-2">
                      <form action={deleteRedirect}>
                        <input type="hidden" name="id" value={r.id} />
                        <Button type="submit" size="sm" variant="outline">Remove<span className="sr-only"> redirect from {r.fromPath}</span></Button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="mt-3">{q ? "No redirects match." : "No redirects yet."}</p>}
      </section>
    </div>
  );
}
