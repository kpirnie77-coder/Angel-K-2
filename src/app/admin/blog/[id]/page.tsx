import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/authz";
import { Button } from "@/components/ui/button";
import { BlogArticle } from "@/components/blog/article";
import { ATTORNEY_REVIEW_CATEGORIES } from "@/data/blog-sources";
import { fromBlogCategorySlug, sourcesOf } from "@/lib/blog/posts";
import type { Check } from "@/lib/blog/validate";
import { wordCount } from "@/lib/blog/validate";
import { approve, reject, returnToReview, savePost } from "../actions";
import { ApproveForm, EditPostForm, RejectForm } from "../forms";

export const metadata = { title: "Review post" };
export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = { DRAFT: "Draft", IN_REVIEW: "Waiting for review", SCHEDULED: "Approved, scheduled", PUBLISHED: "Published", REJECTED: "Rejected" };
const fmt = (d: Date | null | undefined) => (d ? d.toLocaleString("en-US", { timeZone: "America/Boise", dateStyle: "medium", timeStyle: "short" }) : "—");

type Generation = { model?: string; usage?: { inputTokens: number; outputTokens: number; requests: number }; note?: string | null; fetched?: { url: string; title: string | null }[]; searched?: string[] };

export default async function ReviewPost({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string }> }) {
  await requireRole("EDITOR", "/admin/blog");
  const { id } = await params;
  const { msg } = await searchParams;
  const post = await prisma.blogPost.findUnique({ where: { id }, include: { category: true, topic: true } });
  if (!post) notFound();
  const categorySlug = fromBlogCategorySlug(post.category?.slug) ?? "";
  const checks = (Array.isArray(post.checks) ? post.checks : []) as unknown as Check[];
  const errors = checks.filter((c) => c.level === "error");
  const warnings = checks.filter((c) => c.level === "warning");
  const gen = (post.generation ?? null) as Generation | null;
  const live = (post.status === "PUBLISHED" || post.status === "SCHEDULED") && post.publishedAt && post.publishedAt <= new Date();
  const reviewable = post.status === "IN_REVIEW" || post.status === "DRAFT";
  const sourcesText = sourcesOf(post).map((s) => [s.title, s.url, s.publisher].filter(Boolean).join(" | ")).join("\n");

  return (
    <div>
      <p>
        <Link href="/admin/blog" className="link">Back to Blog</Link>
      </p>
      <h1 className="mt-2 text-3xl font-bold">{post.title}</h1>
      {msg ? <p role="status" className="mt-4 rounded-lg border-2 border-success p-3 font-semibold">{msg}</p> : null}
      <dl className="mt-3 grid max-w-3xl gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr]">
        <dt className="font-semibold">Status</dt>
        <dd>
          {STATUS[post.status]}
          {post.status === "SCHEDULED" || post.status === "PUBLISHED" ? `, live ${fmt(post.publishedAt)} Mountain time` : ""}
          {live ? (
            <>
              {" · "}
              <Link href={`/blog/${post.slug}`} className="link">View on the site</Link>
            </>
          ) : null}
        </dd>
        <dt className="font-semibold">Address</dt>
        <dd>/blog/{post.slug}</dd>
        <dt className="font-semibold">Length</dt>
        <dd>{wordCount(post.bodyMdx)} words</dd>
        <dt className="font-semibold">Written by</dt>
        <dd>{post.aiAssisted ? `AI-assisted draft${gen?.model ? ` (${gen.model})` : ""}` : post.authorName}</dd>
        {post.topic ? (
          <>
            <dt className="font-semibold">Topic</dt>
            <dd>{post.topic.title}</dd>
          </>
        ) : null}
        {post.rejectedReason ? (
          <>
            <dt className="font-semibold">Rejected because</dt>
            <dd>{post.rejectedReason}</dd>
          </>
        ) : null}
      </dl>

      <section aria-labelledby="checks" className="mt-8 max-w-3xl">
        <h2 id="checks" tabIndex={-1} className="text-2xl font-bold">Checks</h2>
        {post.checks == null ? (
          <p className="mt-2">Not checked yet. Save the post to run the checks.</p>
        ) : errors.length ? (
          <>
            <p className="mt-2">{errors.length} problem{errors.length === 1 ? "" : "s"} must be fixed before this can be approved:</p>
            <ul className="mt-2 list-disc space-y-1 pl-6">
              {errors.map((c, i) => <li key={i}>{c.message}</li>)}
            </ul>
          </>
        ) : (
          <p className="mt-2">All required checks pass.</p>
        )}
        {warnings.length ? (
          <>
            <h3 className="mt-4 text-lg font-bold">Worth a second look</h3>
            <ul className="mt-1 list-disc space-y-1 pl-6">
              {warnings.map((c, i) => <li key={i}>{c.message}</li>)}
            </ul>
          </>
        ) : null}
      </section>

      {gen ? (
        <section aria-labelledby="research-h" className="mt-8 max-w-3xl">
          <h2 id="research-h" className="text-2xl font-bold">Research</h2>
          {gen.note ? <p className="mt-2">Note from the writer: {gen.note}</p> : null}
          <p className="mt-2">
            {gen.fetched?.length ?? 0} pages read, {gen.searched?.length ?? 0} search results seen
            {gen.usage ? `, ${gen.usage.requests} requests, ${gen.usage.inputTokens.toLocaleString()} input and ${gen.usage.outputTokens.toLocaleString()} output tokens` : ""}.
          </p>
          {gen.fetched?.length ? (
            <details className="mt-2">
              <summary className="cursor-pointer font-semibold">Pages the writer read</summary>
              <ul className="prose-link mt-2 list-disc space-y-1 pl-6">
                {gen.fetched.map((f) => (
                  <li key={f.url}>
                    <a href={f.url} rel="noopener">{f.title || f.url}<span className="sr-only"> (external site)</span></a>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </section>
      ) : null}

      {reviewable ? (
        <section aria-labelledby="approve" className="mt-8 max-w-3xl rounded-lg border-2 border-border p-5">
          <h2 id="approve" className="text-2xl font-bold">Approve</h2>
          <p className="mt-1">Approving re-runs every check. {ATTORNEY_REVIEW_CATEGORIES.has(categorySlug) ? "This category also needs an Idaho-licensed attorney recorded as reviewer." : "Record a reviewer below first."}</p>
          <div className="mt-3">
            <ApproveForm action={approve.bind(null, post.id)} canApprove={!errors.length && Boolean(post.reviewerName)} />
          </div>
        </section>
      ) : (
        <section aria-labelledby="corrections-h" className="mt-8 max-w-3xl">
          <h2 id="corrections-h" className="text-2xl font-bold">{post.status === "REJECTED" ? "Reconsider" : "Corrections"}</h2>
          <p className="mt-1">{post.status === "REJECTED" ? "Send it back to review to edit and approve it after all." : "Small fixes can be saved directly below. To take the post off the site while you rework it, send it back to review."}</p>
          <form action={returnToReview} className="mt-3">
            <input type="hidden" name="postId" value={post.id} />
            <Button type="submit" variant="outline">Send back to review</Button>
          </form>
        </section>
      )}

      <section aria-labelledby="edit" className="mt-8 max-w-3xl">
        <h2 id="edit" className="text-2xl font-bold">Edit</h2>
        <div className="mt-3">
          <EditPostForm
            action={savePost.bind(null, post.id)}
            attorneyRequired={ATTORNEY_REVIEW_CATEGORIES.has(categorySlug)}
            initial={{
              title: post.title,
              dek: post.dek ?? "",
              category: categorySlug,
              bodyMdx: post.bodyMdx,
              sources: sourcesText,
              seoDescription: post.seoDescription ?? "",
              heroImageUrl: post.heroImageUrl ?? "",
              reviewerName: post.reviewerName ?? "",
              reviewerTitle: post.reviewerTitle ?? "",
              reviewerIsAttorney: post.reviewerIsAttorney,
            }}
          />
        </div>
      </section>

      {post.status !== "REJECTED" ? (
        <section aria-labelledby="reject" className="mt-8 max-w-3xl rounded-lg border-2 border-border p-5">
          <h2 id="reject" className="text-2xl font-bold">Reject</h2>
          <p className="mt-1">{live ? "Rejecting takes the post off the site." : "The post won't be published."}</p>
          <div className="mt-3">
            <RejectForm action={reject.bind(null, post.id)} />
          </div>
        </section>
      ) : null}

      <section aria-labelledby="preview-h" className="mt-10">
        <h2 id="preview-h" className="text-2xl font-bold">Preview</h2>
        <p className="mt-1 text-muted-foreground">How the article will look on the site, as last saved.</p>
        <div className="mt-3 rounded-lg border-2 border-border">
          <BlogArticle post={post} preview />
        </div>
      </section>
    </div>
  );
}
