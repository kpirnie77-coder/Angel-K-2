import type { Prisma, PrismaClient } from "@prisma/client";
import { notify } from "@/lib/email";
import { readingTime } from "./validate";
import { generateDraft, generationConfigured, type Streamer } from "./generate";
import { AUTHOR_NAME, blogCategorySlug, internalLinkTargets, publishDue, uniquePostSlug, type PublishHooks, type StoredSource } from "./posts";
import { findTopics, nextTopic } from "./topics";
import type { Fetcher } from "@/lib/enrich/http";
import { siteUrl } from "@/lib/utils";

/** Don't let unreviewed drafts pile up: generation pauses while this many wait. */
export const MAX_WAITING = 6;

export type PipelineOptions = {
  now?: Date;
  stream?: Streamer;
  feedFetcher?: Fetcher;
  hooks?: PublishHooks;
  internal?: { paths: Set<string>; forPrompt: string[] };
  /** Only for "Write a draft now" in admin: pick this topic. */
  topicId?: string;
};

export async function reviewerEmails(db: PrismaClient) {
  const fromEnv = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim()).filter(Boolean);
  const users = await db.user.findMany({ where: { role: { in: ["EDITOR", "ADMIN"] }, email: { not: null } }, select: { email: true } });
  return [...new Set([...fromEnv, ...users.map((u) => u.email!)].map((e) => e.toLowerCase()))];
}

/**
 * The twice-weekly job (spec §9): publish anything scheduled, pick a topic,
 * research and draft it, and put the draft in the review queue. It never
 * publishes a generated draft itself.
 */
export async function runBlogPipeline(db: PrismaClient, opts: PipelineOptions = {}) {
  const now = opts.now ?? new Date();
  const published = await publishDue(db, now, opts.hooks);
  if (!opts.stream && !generationConfigured()) return { published, status: "skipped" as const, reason: "ANTHROPIC_API_KEY is not set" };

  const waiting = await db.blogPost.count({ where: { status: "IN_REVIEW" } });
  if (!opts.topicId && waiting >= MAX_WAITING) return { published, status: "skipped" as const, reason: `${waiting} drafts are already waiting for review` };

  let topic = opts.topicId ? await db.blogTopic.findUnique({ where: { id: opts.topicId } }) : await nextTopic(db);
  if (!topic && !opts.topicId) {
    await findTopics(db, { fetcher: opts.feedFetcher, now });
    topic = await nextTopic(db);
  }
  if (!topic) return { published, status: "skipped" as const, reason: "no topic in the queue and none found" };

  const previous = topic.status;
  await db.blogTopic.update({ where: { id: topic.id }, data: { status: "IN_PROGRESS" } });
  let result;
  try {
    const internal = opts.internal ?? (await internalLinkTargets());
    result = await generateDraft(topic, { internalPaths: internal.paths, internalLinkList: internal.forPrompt, stream: opts.stream, today: now });
  } catch (e) {
    await db.blogTopic.update({ where: { id: topic.id }, data: { status: previous, notes: `Draft failed ${now.toISOString().slice(0, 10)}: ${(e as Error).message}`.slice(0, 500) } });
    throw e;
  }
  if (!result.draft) {
    await db.blogTopic.update({ where: { id: topic.id }, data: { status: previous, notes: `No draft ${now.toISOString().slice(0, 10)}: ${result.note ?? "unknown"}` } });
    return { published, status: "no-draft" as const, reason: result.note, topicId: topic.id };
  }

  const d = result.draft;
  const fetchedAt = new Map(result.research.fetched.map((f) => [f.url, f.retrievedAt]));
  const sources: StoredSource[] = d.sources.map((s) => ({ ...s, retrievedAt: fetchedAt.get(s.url) ?? now.toISOString() }));
  const category = await db.category.findUnique({ where: { slug: blogCategorySlug(d.category) } });
  const post = await db.blogPost.create({
    data: {
      slug: await uniquePostSlug(db, d.title),
      title: d.title,
      dek: d.dek,
      bodyMdx: d.body_markdown,
      categoryId: category?.id,
      authorName: AUTHOR_NAME,
      status: "IN_REVIEW",
      aiAssisted: true,
      sourceCitations: sources as unknown as Prisma.InputJsonValue,
      seoDescription: d.seo_description,
      readingTimeMin: readingTime(d.body_markdown),
      topicId: topic.id,
      checks: result.checks as unknown as Prisma.InputJsonValue,
      verifiedCitations: result.research.verifiedCitations,
      generation: { model: result.model, usage: result.usage, stopReason: result.stopReason, note: result.note ?? null, fetched: result.research.fetched, searched: result.research.searched, createdAt: now.toISOString() } as unknown as Prisma.InputJsonValue,
    },
  });
  await db.blogTopic.update({ where: { id: topic.id }, data: { status: "USED" } });

  const errors = result.checks.filter((c) => c.level === "error").length;
  const link = siteUrl(`/admin/blog/${post.id}`);
  for (const to of await reviewerEmails(db)) {
    await notify({
      to,
      subject: `Blog draft to review: ${post.title}`,
      text: `A new draft is waiting for review. Nothing is published until someone approves it.\n\n${post.title}\n${post.dek ?? ""}\n\n${errors ? `${errors} check${errors === 1 ? "" : "s"} still failing; fix them before approving.\n\n` : ""}Review and approve: ${link}#approve\nEdit: ${link}#edit\nReject: ${link}#reject\n`,
      html: `<p>A new draft is waiting for review. Nothing is published until someone approves it.</p><p><strong>${escapeHtml(post.title)}</strong><br>${escapeHtml(post.dek ?? "")}</p>${errors ? `<p>${errors} check${errors === 1 ? "" : "s"} still failing; fix them before approving.</p>` : ""}<p><a href="${link}#approve">Approve</a> · <a href="${link}#edit">Edit</a> · <a href="${link}#reject">Reject</a></p>`,
    });
  }
  return { published, status: "drafted" as const, postId: post.id, errors };
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
