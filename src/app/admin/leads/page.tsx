import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/authz";
import { Button } from "@/components/ui/button";
import { CONTACT_TOPICS, type ContactTopic } from "@/lib/contact";
import { markMessageHandled } from "./actions";

export const metadata = { title: "Leads & messages" };
export const dynamic = "force-dynamic";

const MSG: Record<string, string> = { handled: "Message marked as handled.", reopened: "Message moved back to the open list." };

export default async function Leads({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  // Contact details: check the role here too, not only in the layout.
  await requireRole("EDITOR", "/admin/leads");
  const weekAgo = new Date(Date.now() - 7 * 864e5);
  const [leads, week] = await Promise.all([
    prisma.lead.findMany({ orderBy: { createdAt: "desc" }, take: 100, include: { organization: { select: { id: true, name: true } } } }),
    prisma.lead.count({ where: { createdAt: { gte: weekAgo } } }),
  ]);
  const [open, handled] = await Promise.all([
    prisma.contactMessage.findMany({ where: { handledAt: null }, orderBy: { createdAt: "asc" }, take: 100 }),
    prisma.contactMessage.findMany({ where: { handledAt: { not: null } }, orderBy: { handledAt: "desc" }, take: 20 }),
  ]);
  const topic = (t: string) => CONTACT_TOPICS[t as ContactTopic] ?? t;
  return (
    <div>
      <h1 className="text-3xl font-bold">Leads &amp; messages</h1>
      {msg && MSG[msg] ? <p role="status" className="mt-4 rounded-lg border-2 border-success p-3 font-semibold">{MSG[msg]}</p> : null}
      <nav aria-label="On this page" className="mt-3">
        <ul className="flex flex-wrap gap-4">
          <li><a href="#leads-h" className="link">Leads to listings</a></li>
          <li><a href="#messages-h" className="link">Contact form messages ({open.length} open)</a></li>
        </ul>
      </nav>
      <h2 id="leads-h" className="mt-8 text-2xl font-bold">Leads to listings</h2>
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

      <section aria-labelledby="messages-h" className="mt-12">
        <h2 id="messages-h" className="scroll-mt-4 text-2xl font-bold">Contact form messages ({open.length} open)</h2>
        <p className="mt-1 text-muted-foreground">Sent from the Contact page. Reply by email, then mark the message handled. Privacy requests must be completed within 30 days.</p>
        {open.length ? (
          <ul className="mt-4 space-y-4">
            {open.map((m) => (
              <li key={m.id} id={`msg-${m.id}`} className="scroll-mt-4 rounded-lg border border-border p-4">
                <h3 className="text-lg font-bold">{topic(m.topic)} from {m.name}</h3>
                <p className="text-sm">
                  <a href={`mailto:${m.email}`} className="link">{m.email}</a>, received {m.createdAt.toLocaleString("en-US")}
                  {m.topic === "privacy" ? <strong>. Due by {new Date(m.createdAt.getTime() + 30 * 864e5).toLocaleDateString("en-US")}</strong> : null}
                </p>
                <p className="mt-2 whitespace-pre-line">{m.message}</p>
                <form action={markMessageHandled} className="mt-3">
                  <input type="hidden" name="messageId" value={m.id} />
                  <Button type="submit" variant="outline">Mark handled<span className="sr-only">: {topic(m.topic)} from {m.name}</span></Button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3">No open messages.</p>
        )}
        {handled.length ? (
          <details className="mt-6">
            <summary className="cursor-pointer font-semibold">Recently handled ({handled.length})</summary>
            <ul className="mt-3 space-y-3">
              {handled.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center gap-3">
                  <span>{topic(m.topic)} from {m.name}, handled {m.handledAt?.toLocaleDateString("en-US")}</span>
                  <form action={markMessageHandled}>
                    <input type="hidden" name="messageId" value={m.id} />
                    <input type="hidden" name="reopen" value="1" />
                    <Button type="submit" variant="ghost">Reopen<span className="sr-only">: {topic(m.topic)} from {m.name}</span></Button>
                  </form>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </section>
    </div>
  );
}
