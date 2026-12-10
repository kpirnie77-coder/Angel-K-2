import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/authz";
import { Button } from "@/components/ui/button";
import { BLOG_CATEGORIES } from "@/data/taxonomy";
import { generationConfigured } from "@/lib/blog/generate";
import { MAX_WAITING } from "@/lib/blog/pipeline";
import { addTopic, createManualDraft, findTopicsAction, setTopicStatus, writeDraftNow } from "./actions";
import { AddTopicForm, NewPostForm } from "./forms";
import { newsletterEnabled } from "@/lib/newsletter";

export const metadata = { title: "Blog" };
export const dynamic = "force-dynamic";
// "Write a draft now" researches and drafts in the request.
export const maxDuration = 800;

const catName = (slug: string | null | undefined) => BLOG_CATEGORIES.find((c) => c.slug === slug?.replace(/^blog-/, ""))?.name ?? "—";
const STATUS: Record<string, string> = { DRAFT: "Draft", IN_REVIEW: "Waiting for review", SCHEDULED: "Scheduled", PUBLISHED: "Published", REJECTED: "Rejected" };
const fmt = (d: Date | null) => (d ? d.toLocaleString("en-US", { timeZone: "America/Boise", dateStyle: "medium", timeStyle: "short" }) : "—");

export default async function AdminBlog({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requireRole("EDITOR", "/admin/blog");
  const { msg } = await searchParams;
  const [review, drafts, live, rejected, queued, suggested] = await Promise.all([
    prisma.blogPost.findMany({ where: { status: "IN_REVIEW" }, orderBy: { createdAt: "asc" }, include: { category: true } }),
    prisma.blogPost.findMany({ where: { status: "DRAFT" }, orderBy: { updatedAt: "desc" }, include: { category: true } }),
    prisma.blogPost.findMany({ where: { status: { in: ["PUBLISHED", "SCHEDULED"] } }, orderBy: { publishedAt: "desc" }, take: 30, include: { category: true } }),
    prisma.blogPost.findMany({ where: { status: "REJECTED" }, orderBy: { updatedAt: "desc" }, take: 10, include: { category: true } }),
    prisma.blogTopic.findMany({ where: { status: { in: ["QUEUED", "IN_PROGRESS"] } }, orderBy: [{ priority: "desc" }, { createdAt: "asc" }] }),
    prisma.blogTopic.findMany({ where: { status: "SUGGESTED" }, orderBy: [{ priority: "desc" }, { createdAt: "desc" }], take: 25 }),
  ]);
  const [subscribers, pendingSubs, issues] = await Promise.all([
    prisma.newsletterSubscriber.count({ where: { status: "CONFIRMED" } }),
    prisma.newsletterSubscriber.count({ where: { status: "PENDING" } }),
    prisma.newsletterIssue.findMany({ orderBy: { startedAt: "desc" }, take: 5, include: { post: { select: { title: true } } } }),
  ]);
  const canGenerate = generationConfigured();
  const errorsOf = (checks: unknown) => (Array.isArray(checks) ? checks.filter((c: { level?: string }) => c.level === "error").length : 0);

  const postTable = (label: string, posts: typeof review, dateCol: "createdAt" | "publishedAt" | "updatedAt", dateLabel: string, showChecks = false) => (
    <div className="relative mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label={label}>
      <table className="w-full min-w-[640px] text-left text-sm">
        <caption className="sr-only">{label}</caption>
        <thead>
          <tr className="border-b-2 border-border">
            <th scope="col" className="py-2 pr-4">Title</th>
            <th scope="col" className="py-2 pr-4">Category</th>
            <th scope="col" className="py-2 pr-4">{dateLabel}</th>
            <th scope="col" className="py-2">{showChecks ? "Checks" : "Status"}</th>
          </tr>
        </thead>
        <tbody>
          {posts.map((p) => {
            const errs = errorsOf(p.checks);
            return (
              <tr key={p.id} className="border-b border-border align-top">
                <td className="py-2 pr-4">
                  <Link href={`/admin/blog/${p.id}`} className="link font-semibold">{p.title}</Link>
                  {p.aiAssisted ? <span className="ml-2 text-muted-foreground">(AI-assisted)</span> : null}
                </td>
                <td className="py-2 pr-4">{p.category?.name ?? "—"}</td>
                <td className="py-2 pr-4">{fmt(p[dateCol])}</td>
                <td className="py-2">{showChecks ? (errs ? `${errs} to fix` : "All pass") : STATUS[p.status]}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <div>
      <h1 className="text-3xl font-bold">Blog</h1>
      {msg ? <p role="status" className="mt-4 rounded-lg border-2 border-success p-3 font-semibold">{msg}</p> : null}
      <p className="mt-2 max-w-3xl">
        Every Tuesday and Friday at 6 a.m. Mountain, the writer takes the top topic from the queue (or, if the queue is empty, the newest suggestion), researches it on approved sources and puts a draft here for review. Nothing is published until someone approves it. Legislation and case-law articles also need an Idaho-licensed attorney as reviewer.
      </p>
      {!canGenerate ? (
        <p className="mt-3 max-w-3xl rounded-lg border-2 border-border p-3">
          Automatic drafting is off because <code>ANTHROPIC_API_KEY</code> isn&apos;t set. You can still queue topics and write posts yourself.
        </p>
      ) : null}

      <section aria-labelledby="review-h" className="mt-8">
        <h2 id="review-h" className="text-2xl font-bold">Waiting for review ({review.length})</h2>
        {review.length >= MAX_WAITING ? <p className="mt-1">Automatic drafting pauses while {MAX_WAITING} or more drafts are waiting.</p> : null}
        {review.length ? postTable("Posts waiting for review", review, "createdAt", "Drafted", true) : <p className="mt-2">Nothing waiting.</p>}
      </section>

      {drafts.length ? (
        <section aria-labelledby="drafts-h" className="mt-10">
          <h2 id="drafts-h" className="text-2xl font-bold">Drafts in progress ({drafts.length})</h2>
          {postTable("Drafts in progress", drafts, "updatedAt", "Last edited", true)}
        </section>
      ) : null}

      <section aria-labelledby="queue-h" className="mt-10">
        <h2 id="queue-h" className="text-2xl font-bold">Topic queue ({queued.length})</h2>
        <p className="mt-1 text-muted-foreground">Written in order of priority, then oldest first.</p>
        {queued.length ? (
          <ol className="mt-3 space-y-3">
            {queued.map((t) => (
              <li key={t.id} className="rounded-lg border border-border p-3">
                <p className="font-semibold">{t.title}</p>
                <p className="text-sm text-muted-foreground">
                  Priority {t.priority} · {catName(t.category)}
                  {t.status === "IN_PROGRESS" ? " · being written now" : ""}
                  {t.angle ? ` · Angle: ${t.angle}` : ""}
                </p>
                {t.notes ? <p className="mt-1 text-sm">{t.notes}</p> : null}
                <div className="mt-2 flex flex-wrap gap-2">
                  {canGenerate ? (
                    <form action={writeDraftNow}>
                      <input type="hidden" name="topicId" value={t.id} />
                      <Button type="submit" size="sm">Write this now<span className="sr-only">: {t.title}</span></Button>
                    </form>
                  ) : null}
                  <form action={setTopicStatus}>
                    <input type="hidden" name="topicId" value={t.id} />
                    <input type="hidden" name="to" value="DISCARDED" />
                    <Button type="submit" size="sm" variant="outline">Remove<span className="sr-only"> topic: {t.title}</span></Button>
                  </form>
                </div>
              </li>
            ))}
          </ol>
        ) : <p className="mt-2">The queue is empty; the next run will use a suggestion.</p>}
        <h3 className="mt-6 text-xl font-bold">Add a topic</h3>
        <div className="mt-2 max-w-3xl">
          <AddTopicForm action={addTopic} />
        </div>
      </section>

      <section aria-labelledby="suggest-h" className="mt-10">
        <h2 id="suggest-h" className="text-2xl font-bold">Suggestions ({suggested.length})</h2>
        <p className="mt-1 max-w-3xl text-muted-foreground">Headlines from Idaho court and news feeds, plus seasonal ideas. Only the headline and link are saved. Add the good ones to the queue.</p>
        <form action={findTopicsAction} className="mt-3">
          <Button type="submit" variant="outline">Find new suggestions</Button>
        </form>
        {suggested.length ? (
          <ul className="mt-3 space-y-3">
            {suggested.map((t) => (
              <li key={t.id} className="rounded-lg border border-border p-3">
                <p className="font-semibold">{t.title}</p>
                <p className="text-sm text-muted-foreground">
                  {t.sourceName ?? "Suggestion"} · {catName(t.category)}
                  {t.sourceUrl?.startsWith("https://") ? (
                    <>
                      {" · "}
                      <a href={t.sourceUrl} className="link" rel="noopener">Open the source<span className="sr-only"> for {t.title} (external site)</span></a>
                    </>
                  ) : null}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <form action={setTopicStatus}>
                    <input type="hidden" name="topicId" value={t.id} />
                    <input type="hidden" name="to" value="QUEUED" />
                    <Button type="submit" size="sm">Add to queue<span className="sr-only">: {t.title}</span></Button>
                  </form>
                  <form action={setTopicStatus}>
                    <input type="hidden" name="topicId" value={t.id} />
                    <input type="hidden" name="to" value="DISCARDED" />
                    <Button type="submit" size="sm" variant="outline">Dismiss<span className="sr-only">: {t.title}</span></Button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2">No suggestions right now.</p>}
      </section>

      <section aria-labelledby="write-h" className="mt-10">
        <h2 id="write-h" className="text-2xl font-bold">Write a post yourself</h2>
        <p className="mt-1 text-muted-foreground">Creates a draft you can write and then approve. It goes through the same checks.</p>
        <div className="mt-3 max-w-3xl">
          <NewPostForm action={createManualDraft} />
        </div>
      </section>

      <section aria-labelledby="live-h" className="mt-10">
        <h2 id="live-h" className="text-2xl font-bold">Published and scheduled ({live.length})</h2>
        {live.length ? postTable("Published and scheduled posts", live, "publishedAt", "Goes live") : <p className="mt-2">Nothing published yet.</p>}
      </section>

      <section aria-labelledby="nl-h" className="mt-10">
        <h2 id="nl-h" className="text-2xl font-bold">Email newsletter</h2>
        <p className="mt-2">
          {newsletterEnabled() ? "On: each published article is emailed to confirmed subscribers." : "Off. Turn it on with NEWSLETTER_ENABLED and MAILING_ADDRESS (Settings lists what's missing)."}{" "}
          {subscribers} confirmed subscriber{subscribers === 1 ? "" : "s"}, {pendingSubs} waiting to confirm. People join only through the signup form and confirm by email; lists can&apos;t be imported.
        </p>
        {issues.length ? (
          <ul className="mt-3 list-disc space-y-1 pl-6">
            {issues.map((i) => (
              <li key={i.id}>
                <strong>{i.post.title}</strong>: sent to {i.sent}, {i.finishedAt ? `finished ${fmt(i.finishedAt)}` : "still sending (continues hourly)"}
                {i.lastError ? <span className="font-semibold text-danger">. Last error: {i.lastError}</span> : null}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {rejected.length ? (
        <section aria-labelledby="rejected-h" className="mt-10">
          <h2 id="rejected-h" className="text-2xl font-bold">Recently rejected</h2>
          {postTable("Recently rejected posts", rejected, "updatedAt", "Rejected")}
        </section>
      ) : null}
    </div>
  );
}
