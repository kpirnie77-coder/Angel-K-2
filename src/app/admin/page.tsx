import Link from "next/link";
import { prisma } from "@/lib/db";

export const metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

function Kpi({ label, value, note, href }: { label: string; value: string; note?: string; href?: string }) {
  return (
    <div className="rounded-lg border border-border p-4">
      <dt className="text-sm font-semibold text-muted-foreground">{href ? <Link href={href} className="link">{label}</Link> : label}</dt>
      <dd className="mt-1 text-3xl font-bold">{value}</dd>
      {note ? <dd className="mt-1 text-sm text-muted-foreground">{note}</dd> : null}
    </div>
  );
}

export default async function AdminDashboard() {
  const weekAgo = new Date(Date.now() - 7 * 864e5);
  const now = new Date();
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const [published, claimed, drafts, held, activeSubs, mrr, leads, posts, jobs] = await Promise.all([
    prisma.organization.count({ where: { status: "PUBLISHED" } }),
    prisma.organization.count({ where: { status: "PUBLISHED", isClaimed: true } }),
    prisma.organization.count({ where: { status: "DRAFT" } }),
    prisma.organization.count({ where: { status: "UNPUBLISHED" } }),
    prisma.subscription.count({ where: { status: { in: ["active", "trialing", "past_due"] } } }),
    prisma.subscription.aggregate({ where: { status: { in: ["active", "trialing", "past_due"] } }, _sum: { monthlyAmountCents: true } }),
    prisma.lead.count({ where: { createdAt: { gte: weekAgo } } }),
    prisma.blogPost.count({ where: { status: { in: ["PUBLISHED", "SCHEDULED"] }, publishedAt: { gte: monthStart, lte: now } } }),
    prisma.ingestJob.findMany({ orderBy: { startedAt: "desc" }, take: 5 }),
  ]);
  const usd = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

  return (
    <div>
      <h1 className="text-3xl font-bold">Dashboard</h1>
      <section aria-labelledby="kpi-heading" className="mt-6">
        <h2 id="kpi-heading" className="sr-only">
          Key figures
        </h2>
        <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Kpi label="Published listings" value={published.toLocaleString()} href="/admin/listings?status=PUBLISHED" />
          <Kpi label="Claimed" value={published ? `${Math.round((claimed / published) * 100)}%` : "—"} note={`${claimed} of ${published}`} />
          <Kpi label="Featured MRR" value={usd(mrr._sum.monthlyAmountCents ?? 0)} />
          <Kpi label="Active subscriptions" value={activeSubs.toLocaleString()} />
          <Kpi label="Leads, last 7 days" value={leads.toLocaleString()} />
          {/* TODO(POST-LAUNCH): GA4 Data API and Search Console API. */}
          <Kpi label="Organic sessions" value="—" note="Connects to GA4 in Phase 5" />
          <Kpi label="Indexed pages" value="—" note="Connects to Search Console in Phase 5" />
          <Kpi label="Blog posts this month" value={posts.toLocaleString()} />
        </dl>
      </section>

      <section aria-labelledby="attention-heading" className="mt-10">
        <h2 id="attention-heading" className="text-2xl font-bold">
          Needs attention
        </h2>
        <ul className="mt-3 space-y-2">
          <li>
            <Link href="/admin/listings?status=DRAFT" className="link">
              {drafts} draft {drafts === 1 ? "listing" : "listings"}
            </Link>{" "}
            — usually a city that isn&apos;t in the Idaho lookup.
          </li>
          <li>
            <Link href="/admin/listings?status=UNPUBLISHED" className="link">
              {held} unpublished {held === 1 ? "listing" : "listings"}
            </Link>{" "}
            — includes non-legal rows held from import.
          </li>
        </ul>
      </section>

      <section aria-labelledby="imports-heading" className="mt-10">
        <h2 id="imports-heading" className="text-2xl font-bold">
          Recent imports
        </h2>
        {jobs.length ? (
          <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Recent imports table">
          <table className="mt-3 w-full min-w-[560px] text-left text-sm">
            <caption className="sr-only">Five most recent import jobs</caption>
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className="py-2 pr-4">Source</th>
                <th scope="col" className="py-2 pr-4">Started</th>
                <th scope="col" className="py-2 pr-4">Status</th>
                <th scope="col" className="py-2 pr-4">Created / updated / skipped</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id} className="border-b border-border">
                  <td className="py-2 pr-4">{j.sourceName}</td>
                  <td className="py-2 pr-4">{j.startedAt.toLocaleString("en-US")}</td>
                  <td className="py-2 pr-4">{j.status.toLowerCase()}</td>
                  <td className="py-2 pr-4">
                    {j.recordsCreated} / {j.recordsUpdated} / {j.recordsSkipped}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        ) : (
          <p className="mt-3">
            No imports yet. <Link href="/admin/imports" className="link">Import a CSV</Link>.
          </p>
        )}
      </section>
    </div>
  );
}
