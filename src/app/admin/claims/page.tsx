import Link from "next/link";
import { prisma } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { decideClaim, restoreRemoval } from "../actions";
import { domainOf } from "@/lib/normalize";

export const metadata = { title: "Claims & removals" };
export const dynamic = "force-dynamic";

const MSG: Record<string, string> = { approved: "Claim approved and the owner notified.", rejected: "Claim rejected and the requester notified.", restored: "Listing restored and republished." };

export default async function Claims({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  const [claims, removals] = await Promise.all([
    prisma.claimRequest.findMany({ where: { status: "PENDING" }, orderBy: { createdAt: "asc" }, include: { user: true, organization: true } }),
    prisma.removalRequest.findMany({ where: { status: "PENDING" }, orderBy: { createdAt: "desc" }, include: { organization: true } }),
  ]);
  return (
    <div>
      <h1 className="text-3xl font-bold">Claims &amp; removals</h1>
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
                  <dt className="font-semibold">Bar number</dt><dd>{c.barNumber ?? "—"} {c.barNumber ? <span className="text-muted-foreground">(check it on the Idaho State Bar roster)</span> : null}</dd>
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
