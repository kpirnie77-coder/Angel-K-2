import Link from "next/link";
import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { reviewsEnabled } from "@/lib/reviews";
import { submitReview } from "@/app/review-actions";
import { ReviewForm } from "./review-form";
import { ReviewQueryStatus } from "./query-status";

const fmt = (d: Date) => d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

/** Visitor reviews on a listing. Ratings are shown as text per review; no averages, no structured data. */
export async function ReviewsSection({ org }: { org: { id: string; name: string } }) {
  if (!reviewsEnabled()) return null;
  const reviews = await prisma.review.findMany({ where: { organizationId: org.id, source: "FIRST_PARTY", moderationStatus: "APPROVED" }, orderBy: { publishedAt: "desc" }, take: 50 });
  return (
    <section aria-labelledby="reviews" className="rounded-lg border border-border p-4">
      <h2 id="reviews" className="text-xl font-bold">
        Reviews from IdahoLegal.org visitors
      </h2>
      <Suspense fallback={null}>
        <ReviewQueryStatus />
      </Suspense>
      <p className="mt-1 text-sm text-muted-foreground">
        Every reviewer confirmed their email, and a person checked each review against our{" "}
        <Link href="/editorial-policy#reviews" className="link">
          review policy
        </Link>
        . We never edit reviews, and reviews are not endorsements.
      </p>
      {reviews.length ? (
        <ul className="mt-4 space-y-5">
          {reviews.map((r) => (
            <li key={r.id}>
              <article aria-label={`Review by ${r.authorDisplayName}`}>
                <p className="font-semibold">
                  {r.rating} out of 5{" "}
                  <span aria-hidden="true">
                    {"★".repeat(r.rating)}
                    {"☆".repeat(5 - r.rating)}
                  </span>
                </p>
                <p className="text-sm text-muted-foreground">
                  {r.authorDisplayName}
                  {r.publishedAt ? `, ${fmt(r.publishedAt)}` : ""}
                </p>
                <p className="mt-2 whitespace-pre-line">{r.body}</p>
                {r.ownerResponse ? (
                  <div className="mt-3 border-l-4 border-border pl-3">
                    <p className="text-sm font-semibold">Response from {org.name}</p>
                    <p className="mt-1 whitespace-pre-line">{r.ownerResponse}</p>
                  </div>
                ) : null}
              </article>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3">No reviews yet.</p>
      )}
      <h3 id="write-review" className="mt-6 text-lg font-bold">
        Write a review
      </h3>
      <p className="mt-1 text-sm text-muted-foreground">We&apos;ll email you a link to confirm it. All fields are required.</p>
      <div className="mt-3">
        <ReviewForm action={submitReview.bind(null, org.id)} providerName={org.name} />
      </div>
    </section>
  );
}
