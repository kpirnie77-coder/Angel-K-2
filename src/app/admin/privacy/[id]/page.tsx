import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/authz";
import { KIND, accountBlocker, dueText, findPersonalData } from "@/lib/privacy";
import { Button } from "@/components/ui/button";
import { Flash } from "@/components/flash";
import { declineRequest, eraseRequest, sendCopy } from "../actions";

export const metadata = { title: "Privacy request" };
export const dynamic = "force-dynamic";

const fmt = (d: Date) => d.toLocaleDateString("en-US", { timeZone: "America/Boise", dateStyle: "medium" });
const MSG: Record<string, [boolean, string]> = {
  erased: [true, "Erased. The person has been emailed, and only a scrambled record of the request is kept."],
  copied: [true, "Copy sent to the person, and the request is closed."],
  declined: [true, "Request declined and the person told why."],
  "needs-confirm": [false, "Tick the box to confirm the erasure."],
  "needs-reason": [false, "Write a reason of at least 10 characters; it's sent to the person."],
};

export default async function PrivacyRequestPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string }> }) {
  await requireRole("EDITOR", "/admin/privacy");
  const { id } = await params;
  const { msg } = await searchParams;
  const req = await prisma.privacyRequest.findUnique({ where: { id } });
  if (!req || req.status === "UNVERIFIED") notFound();
  const flash = msg ? (msg.startsWith("error:") ? ([false, msg.slice(6)] as [boolean, string]) : MSG[msg]) : null;
  const data = req.status === "OPEN" && req.email ? await findPersonalData(prisma, req.email) : null;
  const blocker = data ? accountBlocker(data) : null;
  const late = req.dueAt < new Date();

  return (
    <div className="max-w-4xl">
      <p>
        <Link href="/admin/privacy" className="link">
          ← All privacy requests
        </Link>
      </p>
      <h1 className="mt-3 text-3xl font-bold">{KIND[req.kind]}</h1>
      {flash ? <Flash key={msg} ok={flash[0]}>{flash[1]}</Flash> : null}
      <dl className="mt-4 grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1">
        <dt className="font-semibold">Email</dt>
        <dd>{req.email ?? "Removed (request closed)"}</dd>
        <dt className="font-semibold">Received</dt>
        <dd>{fmt(req.createdAt)}{req.verifiedAt ? `, confirmed ${fmt(req.verifiedAt)}` : ""}</dd>
        <dt className="font-semibold">Due</dt>
        <dd className={req.status === "OPEN" && late ? "font-bold text-danger" : ""}>
          {fmt(req.dueAt)}
          {req.status === "OPEN" ? ` (${dueText(req.dueAt)})` : ""}
        </dd>
        <dt className="font-semibold">Status</dt>
        <dd>{req.status === "OPEN" ? "Waiting" : req.status === "DONE" ? `Done ${req.completedAt ? fmt(req.completedAt) : ""}` : "Declined"}</dd>
        {req.details ? (
          <>
            <dt className="font-semibold">Their note</dt>
            <dd className="whitespace-pre-wrap">{req.details}</dd>
          </>
        ) : null}
        {req.outcome ? (
          <>
            <dt className="font-semibold">Outcome</dt>
            <dd>{req.outcome}</dd>
          </>
        ) : null}
      </dl>

      {data ? (
        <>
          <section aria-labelledby="held-h" className="mt-8">
            <h2 id="held-h" className="text-2xl font-bold">What we hold for this address</h2>
            <ul className="mt-3 list-disc space-y-1 pl-6">
              <li>Account: {data.user ? `yes (${data.user.role.toLowerCase()}, ${data.user._count.claimedListings} managed listing(s))` : "none"}</li>
              <li>Newsletter: {data.subscriber ? (data.subscriber.status === "CONFIRMED" ? "subscribed" : "signed up, not confirmed") : "not subscribed"}</li>
              <li>Messages to listings (leads): {data.leads.length}</li>
              <li>Messages to us: {data.messages.length}</li>
              <li>Reviews: {data.reviews.length}{data.reviews.some((r) => r.moderationStatus === "APPROVED") ? " (some are published and will disappear from listings)" : ""}</li>
              <li>Listing removal requests they made: {data.removals.length}</li>
            </ul>
            {data.listings.length || data.attorneys.length ? (
              <div className="mt-4 rounded-lg border-2 border-border p-4">
                <p className="font-semibold">This address also appears in the directory. Erasing doesn&apos;t change listings; if they want a listing gone, use its removal process.</p>
                <ul className="mt-2 list-disc pl-6">
                  {data.listings.map((o) => (
                    <li key={o.id}>
                      <Link href={`/admin/listings/${o.id}`} className="link">{o.name}</Link> (listing, {o.status.toLowerCase()})
                    </li>
                  ))}
                  {data.attorneys.map((a) => (
                    <li key={a.id}>
                      {a.organizationId ? <Link href={`/admin/listings/${a.organizationId}`} className="link">{a.fullName}</Link> : a.fullName} (attorney profile, {a.status.toLowerCase()})
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          <section aria-labelledby="act-h" className="mt-8">
            <h2 id="act-h" className="text-2xl font-bold">Finish the request</h2>
            {req.kind === "DELETE" ? (
              blocker ? (
                <p className="mt-3 rounded-lg border-2 border-danger p-3 font-semibold">Can&apos;t erase yet: {blocker}</p>
              ) : (
                <form action={eraseRequest} className="mt-3 space-y-3">
                  <input type="hidden" name="requestId" value={req.id} />
                  <div className="flex items-start gap-3">
                    <input type="checkbox" id="erase-confirm" name="confirm" className="mt-1 h-6 w-6 shrink-0" />
                    <label htmlFor="erase-confirm">I understand this permanently deletes everything listed above for this address and can&apos;t be undone.</label>
                  </div>
                  <Button type="submit" variant="danger">Erase and email the person</Button>
                </form>
              )
            ) : (
              <form action={sendCopy} className="mt-3">
                <input type="hidden" name="requestId" value={req.id} />
                <p>Emails the person a plain-text summary of everything listed above, then closes the request.</p>
                <Button type="submit" className="mt-3">Send the copy</Button>
              </form>
            )}
            <form action={declineRequest} className="mt-8 space-y-3">
              <input type="hidden" name="requestId" value={req.id} />
              <label htmlFor="decline-reason" className="block font-semibold">
                Or decline, with a reason sent to the person
              </label>
              <p id="decline-hint" className="text-sm">For example: the request is about a directory listing, which has its own removal link. Required.</p>
              <textarea id="decline-reason" name="reason" rows={3} minLength={10} maxLength={1000} required aria-describedby="decline-hint" className="block w-full rounded-md border-2 border-input-border bg-background px-3 py-2" />
              <Button type="submit" variant="outline">Decline request</Button>
            </form>
          </section>
        </>
      ) : null}
    </div>
  );
}
