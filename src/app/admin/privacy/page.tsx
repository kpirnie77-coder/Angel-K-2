import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/authz";
import { KIND, dueText } from "@/lib/privacy";

export const metadata = { title: "Privacy requests" };
export const dynamic = "force-dynamic";

const fmt = (d: Date) => d.toLocaleDateString("en-US", { timeZone: "America/Boise", dateStyle: "medium" });
export default async function PrivacyRequests() {
  await requireRole("EDITOR", "/admin/privacy");
  const [open, closed, unverified] = await Promise.all([
    prisma.privacyRequest.findMany({ where: { status: "OPEN" }, orderBy: { dueAt: "asc" } }),
    prisma.privacyRequest.findMany({ where: { status: { in: ["DONE", "DECLINED"] } }, orderBy: { completedAt: "desc" }, take: 20 }),
    prisma.privacyRequest.count({ where: { status: "UNVERIFIED" } }),
  ]);
  const now = new Date();
  return (
    <div>
      <h1 className="text-3xl font-bold">Privacy requests</h1>
      <p className="mt-2 max-w-3xl">
        Requests from the form on the privacy page, after the person confirmed by email. Each must be finished within 30 days of when it was sent. {unverified} more {unverified === 1 ? "is" : "are"} waiting for the person to confirm (deleted after 7 days if they don&apos;t).
      </p>

      <section aria-labelledby="open-h" className="mt-8">
        <h2 id="open-h" className="text-2xl font-bold">Waiting ({open.length})</h2>
        {open.length ? (
          <div className="relative mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="Waiting privacy requests">
            <table className="w-full min-w-[640px] text-left">
              <caption className="sr-only">Waiting privacy requests, soonest due first</caption>
              <thead>
                <tr className="border-b-2 border-border">
                  <th scope="col" className="py-2 pr-4">Request</th>
                  <th scope="col" className="py-2 pr-4">Email</th>
                  <th scope="col" className="py-2 pr-4">Received</th>
                  <th scope="col" className="py-2">Due</th>
                </tr>
              </thead>
              <tbody>
                {open.map((r) => {
                  const late = r.dueAt < now;
                  return (
                    <tr key={r.id} className="border-b border-border">
                      <th scope="row" className="py-2 pr-4 font-normal">
                        <Link href={`/admin/privacy/${r.id}`} className="link font-semibold">
                          {KIND[r.kind]}
                          <span className="sr-only"> for {r.email}</span>
                        </Link>
                      </th>
                      <td className="py-2 pr-4">{r.email}</td>
                      <td className="py-2 pr-4">{fmt(r.createdAt)}</td>
                      <td className={`py-2 ${late ? "font-bold text-danger" : ""}`}>
                        {late ? <span aria-hidden="true">⚠ </span> : null}
                        {fmt(r.dueAt)} ({dueText(r.dueAt, now)})
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-2">Nothing waiting.</p>
        )}
      </section>

      <section aria-labelledby="closed-h" className="mt-10">
        <h2 id="closed-h" className="text-2xl font-bold">Recently finished</h2>
        {closed.length ? (
          <ul className="mt-3 list-disc space-y-1 pl-6">
            {closed.map((r) => (
              <li key={r.id}>
                {KIND[r.kind]}, received {fmt(r.createdAt)}, {r.status === "DONE" ? "done" : "declined"} {r.completedAt ? fmt(r.completedAt) : ""}
                {r.completedAt && r.completedAt > r.dueAt ? <strong className="text-danger"> (late)</strong> : null}: {r.outcome}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2">None yet.</p>
        )}
      </section>
    </div>
  );
}
