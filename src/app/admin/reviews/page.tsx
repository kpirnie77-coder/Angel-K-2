import Link from "next/link";
import { prisma } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { REJECT_REASONS, reviewsEnabled } from "@/lib/reviews";
import { decideReview, unpublishReview } from "./actions";

export const metadata = { title: "Reviews" };
export const dynamic = "force-dynamic";

const MSG: Record<string, [string, boolean]> = {
  approved: ["Review published. The reviewer and the listing's owner were emailed.", true],
  rejected: ["Review rejected. The reviewer was emailed the reason.", true],
  unpublished: ["Review taken down.", true],
  done: ["That review was already decided.", true],
  "need-reason": ["Choose a reason before rejecting or taking down a review.", false],
  unverified: ["That reviewer hasn't confirmed their email yet, so the review can't be published.", false],
};

const date = (d: Date) => d.toLocaleDateString("en-US");

function ReasonSelect({ id }: { id: string }) {
  return (
    <div>
      <label htmlFor={id} className="block font-semibold">
        Reason
      </label>
      <Select id={id} name="reason" required defaultValue="">
        <option value="" disabled>
          Choose a reason
        </option>
        {REJECT_REASONS.map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
      </Select>
    </div>
  );
}

export default async function Reviews({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  const include = { organization: { select: { name: true, slug: true } } } as const;
  const [ready, unconfirmed, published] = await Promise.all([
    prisma.review.findMany({ where: { source: "FIRST_PARTY", moderationStatus: "PENDING", verifiedAt: { not: null } }, orderBy: { verifiedAt: "asc" }, include }),
    prisma.review.findMany({ where: { source: "FIRST_PARTY", moderationStatus: "PENDING", verifiedAt: null }, orderBy: { createdAt: "desc" }, take: 50, include }),
    prisma.review.findMany({ where: { source: "FIRST_PARTY", moderationStatus: "APPROVED" }, orderBy: { publishedAt: "desc" }, take: 50, include }),
  ]);
  const m = msg ? MSG[msg] : undefined;
  return (
    <div>
      <h1 className="text-3xl font-bold">Reviews</h1>
      <p className="mt-2 max-w-prose text-muted-foreground">
        Visitor reviews are published only after the reviewer confirms their email and you approve them. Never change a review&apos;s words: publish it as written or reject it with one of the reasons in the{" "}
        <Link href="/editorial-policy#reviews" className="link">
          public review policy
        </Link>
        .
      </p>
      {!reviewsEnabled() ? (
        <p className="mt-4 rounded-lg border-2 border-border p-3">
          Reviews are turned off, so visitors can&apos;t write them and none are shown. To turn them on, set FIRST_PARTY_REVIEWS to true (see <Link href="/admin/settings" className="link">Settings</Link>).
        </p>
      ) : null}
      {m ? (
        <p role={m[1] ? "status" : "alert"} className={`mt-4 rounded-lg border-2 p-3 font-semibold ${m[1] ? "border-success" : "border-danger"}`}>
          {m[0]}
        </p>
      ) : null}

      <section aria-labelledby="ready-h" className="mt-8">
        <h2 id="ready-h" className="text-2xl font-bold">Ready to review ({ready.length})</h2>
        {ready.length ? (
          <ul className="mt-4 space-y-4">
            {ready.map((r) => (
              <li key={r.id} className="rounded-lg border border-border p-4">
                <h3 className="text-lg font-bold">
                  Review of <Link href={`/listing/${r.organization.slug}`} className="link">{r.organization.name}</Link>
                </h3>
                <p className="text-sm">
                  {r.rating} out of 5, by {r.authorDisplayName}. Email confirmed {r.verifiedAt ? date(r.verifiedAt) : ""}.
                </p>
                <blockquote className="mt-2 whitespace-pre-line border-l-4 border-border pl-3">{r.body}</blockquote>
                <div className="mt-4 flex flex-wrap items-end gap-6">
                  <form action={decideReview}>
                    <input type="hidden" name="reviewId" value={r.id} />
                    <input type="hidden" name="decision" value="approve" />
                    <Button type="submit">Publish<span className="sr-only"> review by {r.authorDisplayName} of {r.organization.name}</span></Button>
                  </form>
                  <form action={decideReview} className="flex flex-wrap items-end gap-3">
                    <input type="hidden" name="reviewId" value={r.id} />
                    <input type="hidden" name="decision" value="reject" />
                    <ReasonSelect id={`reason-${r.id}`} />
                    <Button type="submit" variant="outline">Reject<span className="sr-only"> review by {r.authorDisplayName} of {r.organization.name}</span></Button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3">No reviews waiting.</p>
        )}
      </section>

      <section aria-labelledby="unconf-h" className="mt-10">
        <h2 id="unconf-h" className="text-2xl font-bold">Waiting for the reviewer to confirm their email ({unconfirmed.length})</h2>
        <p className="mt-1 text-muted-foreground">Nothing to do here. Confirmation links expire after 7 days.</p>
        {unconfirmed.length ? (
          <ul className="mt-3 list-disc space-y-1 pl-6">
            {unconfirmed.map((r) => (
              <li key={r.id}>
                {r.organization.name}: {r.rating} out of 5 by {r.authorDisplayName}, sent {date(r.createdAt)}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section aria-labelledby="pub-h" className="mt-10">
        <h2 id="pub-h" className="text-2xl font-bold">Recently published ({published.length})</h2>
        {published.length ? (
          <ul className="mt-4 space-y-4">
            {published.map((r) => (
              <li key={r.id} className="rounded-lg border border-border p-4">
                <h3 className="text-lg font-bold">
                  Review of <Link href={`/listing/${r.organization.slug}#reviews`} className="link">{r.organization.name}</Link>
                </h3>
                <p className="text-sm">
                  {r.rating} out of 5, by {r.authorDisplayName}, published {r.publishedAt ? date(r.publishedAt) : ""}
                  {r.ownerResponse ? ". The owner has responded." : "."}
                </p>
                <details className="mt-2">
                  <summary className="cursor-pointer font-semibold">Take down<span className="sr-only"> review by {r.authorDisplayName} of {r.organization.name}</span></summary>
                  <form action={unpublishReview} className="mt-3 flex flex-wrap items-end gap-3">
                    <input type="hidden" name="reviewId" value={r.id} />
                    <ReasonSelect id={`down-${r.id}`} />
                    <Button type="submit" variant="outline">Take down review</Button>
                  </form>
                </details>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3">None yet.</p>
        )}
      </section>
    </div>
  );
}
