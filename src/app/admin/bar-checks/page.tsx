import Link from "next/link";
import { prisma } from "@/lib/db";
import { ISB_ROSTER_URL, dueForBarCheck } from "@/lib/enrich/isb";

export const metadata = { title: "Bar checks" };
export const dynamic = "force-dynamic";

export default async function BarChecks() {
  const [due, unpublished] = await Promise.all([dueForBarCheck(prisma), prisma.attorney.count({ where: { status: "DRAFT", licenseVerifiedAt: null } })]);
  return (
    <div>
      <h1 className="text-3xl font-bold">Bar checks</h1>
      <p className="mt-2 max-w-3xl">
        Public attorney profiles are re-checked against the{" "}
        <a href={ISB_ROSTER_URL} className="link" rel="noopener">
          Idaho State Bar roster<span className="sr-only"> (external site)</span>
        </a>{" "}
        every 30 days. Open the listing, look the attorney up on the roster, and record what it shows. An attorney the roster no longer lists as active is hidden automatically when you save.
      </p>
      <p className="mt-2 text-muted-foreground">{unpublished} new attorney profiles are waiting for their first check and stay hidden until then.</p>
      <section aria-labelledby="due-h" className="mt-8">
        <h2 id="due-h" className="text-2xl font-bold">
          Due now ({due.length})
        </h2>
        {due.length ? (
          <ul className="mt-3 space-y-2">
            {due.map((a) => (
              <li key={a.id}>
                <strong>{a.fullName}</strong>
                {a.organization ? (
                  <>
                    {" "}
                    at{" "}
                    <Link href={`/admin/listings/${a.organization.id}#att-h`} className="link">
                      {a.organization.name}
                    </Link>
                  </>
                ) : null}{" "}
                <span className="text-muted-foreground">— {a.licenseVerifiedAt ? `last checked ${a.licenseVerifiedAt.toLocaleDateString("en-US")}` : "never checked"}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3">No public attorney profiles are due for a check.</p>
        )}
      </section>
    </div>
  );
}
