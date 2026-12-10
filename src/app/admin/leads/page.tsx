import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/authz";

export const metadata = { title: "Leads" };
export const dynamic = "force-dynamic";

export default async function Leads() {
  // Contact details: check the role here too, not only in the layout.
  await requireRole("EDITOR", "/admin/leads");
  const weekAgo = new Date(Date.now() - 7 * 864e5);
  const [leads, week] = await Promise.all([
    prisma.lead.findMany({ orderBy: { createdAt: "desc" }, take: 100, include: { organization: { select: { id: true, name: true } } } }),
    prisma.lead.count({ where: { createdAt: { gte: weekAgo } } }),
  ]);
  return (
    <div>
      <h1 className="text-3xl font-bold">Leads</h1>
      <p className="mt-2 max-w-3xl">
        Messages visitors sent to claimed listings. Each was emailed to the listing&apos;s owner. Every sender agreed to be contacted about their inquiry; none agreed to marketing, so don&apos;t add them to mailing lists.
      </p>
      <p className="mt-2">
        {week} in the last 7 days.{" "}
        <a href="/admin/leads/export" className="link" download>
          Download all as CSV
        </a>
      </p>
      {leads.length ? (
        <div className="relative mt-4 overflow-x-auto" tabIndex={0} role="region" aria-label="Leads table">
          <table className="w-full min-w-[760px] text-left text-sm">
            <caption className="sr-only">Latest 100 leads</caption>
            <thead>
              <tr className="border-b-2 border-border">
                <th scope="col" className="py-2 pr-4">Received</th>
                <th scope="col" className="py-2 pr-4">Listing</th>
                <th scope="col" className="py-2 pr-4">From</th>
                <th scope="col" className="py-2 pr-4">Message</th>
                <th scope="col" className="py-2">Sent to owner</th>
              </tr>
            </thead>
            <tbody>
              {leads.map((l) => (
                <tr key={l.id} className="border-b border-border align-top">
                  <td className="py-2 pr-4">{l.createdAt.toLocaleString("en-US")}</td>
                  <td className="py-2 pr-4">
                    <Link href={`/admin/listings/${l.organization.id}`} className="link">
                      {l.organization.name}
                    </Link>
                  </td>
                  <td className="py-2 pr-4">
                    {l.name}
                    <br />
                    {l.email}
                    {l.phone ? (
                      <>
                        <br />
                        {l.phone}
                      </>
                    ) : null}
                  </td>
                  <td className="max-w-md py-2 pr-4 whitespace-pre-line">{l.message}</td>
                  <td className="py-2">{l.forwardedAt ? "Yes" : "No"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-4">No leads yet. Messages can only be sent to listings that have been claimed.</p>
      )}
    </div>
  );
}
