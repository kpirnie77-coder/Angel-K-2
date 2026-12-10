import Link from "next/link";
import { prisma } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { decideClaim, decideEdit, restoreRemoval } from "../actions";
import { EDITABLE, hoursText, type EditableField } from "@/lib/edit-requests";
import { formatPhone } from "@/lib/normalize";
import { domainOf } from "@/lib/normalize";

export const metadata = { title: "Claims & requests" };
export const dynamic = "force-dynamic";

const MSG: Record<string, string> = { approved: "Claim approved and the owner notified.", rejected: "Claim rejected and the requester notified.", restored: "Listing restored and republished.", "edit-approved": "Changes applied and the owner notified.", "edit-rejected": "Edit request declined and the owner notified.", "edit-done": "That edit request was already decided." };

export default async function Claims({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  const [claims, removals, edits] = await Promise.all([
    prisma.claimRequest.findMany({ where: { status: "PENDING" }, orderBy: { createdAt: "asc" }, include: { user: true, organization: true } }),
    prisma.removalRequest.findMany({ where: { status: "PENDING" }, orderBy: { createdAt: "desc" }, include: { organization: true } }),
    prisma.editRequest.findMany({ where: { status: "PENDING" }, orderBy: { createdAt: "asc" }, include: { organization: true, user: { select: { email: true } } } }),
  ]);
  // Optional bar-number match (spec §6): does the claimant's number belong to a verified attorney at this firm?
  const barMatches = new Map<string, string>();
  for (const c of claims) {
    if (!c.barNumber) continue;
    const a = await prisma.attorney.findFirst({ where: { organizationId: c.organizationId, barNumber: c.barNumber, licenseVerifiedAt: { not: null } }, select: { fullName: true, barStatus: true } });
    if (a) barMatches.set(c.id, `matches ${a.fullName} (${a.barStatus.toLowerCase()}) at this firm`);
  }
  const show = (k: string, v: unknown) => (v == null || v === "" ? "(empty)" : k === "phone" ? (formatPhone(String(v)) ?? String(v)) : String(v));
  return (
    <div>
      <h1 className="text-3xl font-bold">Claims &amp; requests</h1>
      {msg && MSG[msg] ? <p role="status" className="mt-4 rounded-lg border-2 border-success p-3 font-semibold">{MSG[msg]}</p> : null}

      <section aria-labelledby="claims-h" className="mt-8">
        <h2 id="claims-h" className="text-2xl font-bold">Claims waiting for review ({claims.length})</h2>
        <p className="mt-1 text-muted-foreground">Claims from an email address on the firm&apos;s own website domain are approved automatically and don&apos;t appear here.</p>
        {claims.length ? (
          <ul className="mt-4 space-y-4">
            {claims.map((c) => (
              <li key={c.id} className="rounded-lg border border-border p-4">
                <h3 className="text-lg font-bold"><Link href={`/admin/listings/${c.organizationId}`} className="link">{c.organization.name}</Link></h3>
                <dl className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr]">
                  <dt className="font-semibold">Requested by</dt><dd>{c.user.email}{c.user.name ? ` (${c.user.name})` : ""}</dd>
                  <dt className="font-semibold">Role at firm</dt><dd>{c.roleAtFirm ?? "—"}</dd>
                  <dt className="font-semibold">Bar number</dt><dd>{c.barNumber ?? "—"} {c.barNumber ? <span className="text-muted-foreground">{barMatches.has(c.id) ? `(${barMatches.get(c.id)})` : "(no verified attorney at this firm has this number; check the Idaho State Bar roster)"}</span> : null}</dd>
                  <dt className="font-semibold">Firm website</dt><dd>{domainOf(c.organization.website) ?? "—"}</dd>
                  <dt className="font-semibold">Submitted</dt><dd>{c.createdAt.toLocaleString("en-US")}</dd>
                </dl>
                <div className="mt-3 flex flex-wrap gap-3">
                  <form action={decideClaim}><input type="hidden" name="claimId" value={c.id} /><input type="hidden" name="decision" value="approve" /><Button type="submit">Approve<span className="sr-only"> claim for {c.organization.name}</span></Button></form>
                  <form action={decideClaim}><input type="hidden" name="claimId" value={c.id} /><input type="hidden" name="decision" value="reject" /><Button type="submit" variant="outline">Reject<span className="sr-only"> claim for {c.organization.name}</span></Button></form>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="mt-3">No claims waiting.</p>}
      </section>

      <section aria-labelledby="edits-h" className="mt-10">
        <h2 id="edits-h" className="text-2xl font-bold">Edit requests from owners ({edits.length})</h2>
        <p className="mt-1 text-muted-foreground">Owners can ask to change contact details, hours and the description. Approving applies the changes and records the owner as their source.</p>
        {edits.length ? (
          <ul className="mt-4 space-y-4">
            {edits.map((e) => {
              const changes = e.changes as Record<string, string | null>;
              const current = { ...e.organization, hoursText: hoursText(e.organization.hours) } as Record<string, unknown>;
              return (
                <li key={e.id} className="rounded-lg border border-border p-4">
                  <h3 className="text-lg font-bold"><Link href={`/admin/listings/${e.organizationId}`} className="link">{e.organization.name}</Link></h3>
                  <p className="text-sm">From {e.user.email} on {e.createdAt.toLocaleDateString("en-US")}{e.note ? `. Note: ${e.note}` : ""}</p>
                  <div className="relative mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label={`Requested changes to ${e.organization.name}`}>
                    <table className="w-full min-w-[32rem] text-left text-sm">
                      <caption className="sr-only">Requested changes to {e.organization.name}</caption>
                      <thead><tr className="border-b-2 border-border"><th scope="col" className="py-2 pr-3">Field</th><th scope="col" className="py-2 pr-3">Now</th><th scope="col" className="py-2">Requested</th></tr></thead>
                      <tbody>
                        {Object.entries(changes).map(([k, v]) => (
                          <tr key={k} className="border-b border-border align-top">
                            <th scope="row" className="py-2 pr-3 font-semibold">{EDITABLE[k as EditableField] ?? k}</th>
                            <td className="py-2 pr-3 whitespace-pre-line">{show(k, current[k])}</td>
                            <td className="py-2 whitespace-pre-line">{show(k, v)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-3">
                    <form action={decideEdit}><input type="hidden" name="editId" value={e.id} /><input type="hidden" name="decision" value="approve" /><Button type="submit">Apply changes<span className="sr-only"> to {e.organization.name}</span></Button></form>
                    <form action={decideEdit}><input type="hidden" name="editId" value={e.id} /><input type="hidden" name="decision" value="reject" /><Button type="submit" variant="outline">Decline<span className="sr-only"> changes to {e.organization.name}</span></Button></form>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : <p className="mt-3">No edit requests waiting.</p>}
      </section>

      <section aria-labelledby="rem-h" className="mt-10">
        <h2 id="rem-h" className="text-2xl font-bold">Recent removals ({removals.length})</h2>
        <p className="mt-1 text-muted-foreground">Removals take effect immediately. Restore one only if it was clearly not made by or for the provider; the purge runs after 14 days.</p>
        {removals.length ? (
          <ul className="mt-4 space-y-4">
            {removals.map((r) => (
              <li key={r.id} className="rounded-lg border border-border p-4">
                <h3 className="text-lg font-bold">{r.organization.name}</h3>
                <p>Requested by {r.requesterName} ({r.requesterEmail}) on {r.createdAt.toLocaleDateString("en-US")}. Permanent deletion after {r.purgeAfter.toLocaleDateString("en-US")}.</p>
                {r.reason ? <p className="mt-1">Reason: {r.reason}</p> : null}
                <form action={restoreRemoval} className="mt-3"><input type="hidden" name="removalId" value={r.id} /><Button type="submit" variant="outline">Restore listing<span className="sr-only"> {r.organization.name}</span></Button></form>
              </li>
            ))}
          </ul>
        ) : <p className="mt-3">No pending removals.</p>}
      </section>
    </div>
  );
}
