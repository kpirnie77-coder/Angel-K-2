import type { BlogPost, Prisma, PrismaClient } from "@prisma/client";
import { BLOG_CATEGORIES } from "@/data/taxonomy";
import { slugify } from "@/lib/normalize";
import { locationHubs, practiceAreaHubs, publishedListingPaths } from "@/lib/sitemap";
import { siteUrl } from "@/lib/utils";
import { TOOLS } from "@/data/tools";
import { postIndexNow } from "@/lib/indexnow-post";
import type { Fetcher } from "@/lib/enrich/http";
import { sendIssue, type SendBatch } from "@/lib/newsletter";
import { pingWebSub } from "./feed";
import { blocking, citationKeys, validateDraft, type BlogSource, type Check } from "./validate";

export type StoredSource = BlogSource & { retrievedAt?: string | null };

export const AUTHOR_NAME = "IdahoLegal.org editorial team";
export const blogCategorySlug = (categorySlug: string) => `blog-${categorySlug}`;
export const fromBlogCategorySlug = (slug: string | null | undefined) => (slug?.startsWith("blog-") ? slug.slice(5) : slug ?? null);

/** Directory pages an article may link to: the indexable hubs, the three statewide indexes, the free
 * tools and every published listing (so an article can link a lawyer's name to their listing; listing
 * and tool links don't count toward the hub-link limit). */
export async function internalLinkTargets() {
  const [places, areas, listings] = await Promise.all([locationHubs(), practiceAreaHubs(), publishedListingPaths()]);
  const strip = (loc: string) => loc.replace(siteUrl("/").replace(/\/$/, ""), "") || "/";
  const all = ["/lawyers", "/law-firms", "/legal-services", "/tools", ...TOOLS.map((t) => t.path), ...places.map((e) => strip(e.loc)), ...areas.map((e) => strip(e.loc)), ...listings];
  // A shorter list for the model: statewide practice areas and the location hubs.
  const forPrompt = all.filter((p) => p.split("/").length === 2 || p.startsWith("/lawyers/") || /^\/[^/]+\/(boise|meridian|nampa|idaho-falls|pocatello|coeur-d-alene|twin-falls)$/.test(p));
  return { paths: new Set(all), forPrompt };
}

export function sourcesOf(post: Pick<BlogPost, "sourceCitations">): StoredSource[] {
  return Array.isArray(post.sourceCitations) ? (post.sourceCitations as unknown as StoredSource[]) : [];
}

export function checkPost(post: Pick<BlogPost, "title" | "dek" | "bodyMdx" | "sourceCitations" | "verifiedCitations"> & { categorySlug: string | null; reviewerIsAttorney?: boolean }, internalPaths: Set<string>): Check[] {
  const checks = validateDraft(
    { title: post.title, dek: post.dek, categorySlug: post.categorySlug, bodyMdx: post.bodyMdx, sources: sourcesOf(post) },
    // On review, sources the editor added are vouched for by the editor, so fetchedUrls isn't enforced here.
    { internalPaths, verifiedCitations: new Set(post.verifiedCitations) },
  );
  return checks;
}

/** Citation keys from lines an editor typed in "Citations I checked". */
export function editorVerifiedKeys(text: string) {
  return text
    .split("\n")
    .flatMap((l) => citationKeys(l).map((c) => c.key));
}

export async function uniquePostSlug(db: PrismaClient | Prisma.TransactionClient, title: string, exceptId?: string) {
  const base = slugify(title).slice(0, 80).replace(/-+$/, "") || "article";
  const reserved = new Set(BLOG_CATEGORIES.map((c) => c.slug));
  let slug = base;
  for (let i = 2; reserved.has(slug) || (await db.blogPost.findFirst({ where: { slug, NOT: exceptId ? { id: exceptId } : undefined }, select: { id: true } })); i++) slug = `${base}-${i}`;
  return slug;
}

// ───────────── Publishing ─────────────

export type PublishHooks = { fetcher?: Fetcher; sendBatch?: SendBatch };

/** Tell IndexNow (Bing, Yandex, Seznam…) about a new or changed URL. Needs INDEXNOW_KEY, with the
 * same key in public/<key>.txt (root key file; /api/ is disallowed in robots.txt). */
export async function pingIndexNow(urls: string[], hooks: PublishHooks = {}) {
  const key = process.env.INDEXNOW_KEY;
  if (!key) return false;
  const host = new URL(siteUrl("/")).host;
  const r = await postIndexNow({ host, key, keyLocation: siteUrl(`/${key}.txt`), urlList: urls }, hooks.fetcher, 10_000);
  if (r.problems.length) console.warn(`[blog] IndexNow ${r.ok ? `sent through ${r.endpoint} after` : "refused"}: ${r.problems.join("; ")}`);
  return r.ok;
}

/**
 * Newsletter hook: POSTs the published post to NEWSLETTER_WEBHOOK_URL (an email
 * provider's automation or the owner's own endpoint). Subscribers and sends
 * live with that provider, which handles double opt-in and unsubscribes.
 */
export async function newsletterHook(post: Pick<BlogPost, "title" | "dek" | "slug" | "publishedAt">, hooks: PublishHooks = {}) {
  const url = process.env.NEWSLETTER_WEBHOOK_URL;
  if (!url) return false;
  const secret = process.env.NEWSLETTER_WEBHOOK_SECRET;
  const r = await (hooks.fetcher ?? fetch)(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...(secret ? { authorization: `Bearer ${secret}` } : {}) },
    body: JSON.stringify({ type: "blog.published", title: post.title, summary: post.dek, url: siteUrl(`/blog/${post.slug}`), publishedAt: post.publishedAt?.toISOString() }),
    signal: AbortSignal.timeout(10_000),
  });
  return r.ok;
}

/** Best-effort announcements after a post goes live. Failures are logged and never undo the publish. */
export async function announce(db: PrismaClient, post: BlogPost, hooks: PublishHooks = {}) {
  const data: Prisma.BlogPostUpdateInput = {};
  try {
    if (!post.indexNowAt && (await pingIndexNow([siteUrl(`/blog/${post.slug}`), siteUrl("/blog")], hooks))) data.indexNowAt = new Date();
  } catch (e) {
    console.error(`[blog] IndexNow failed: ${(e as Error).message}`);
  }
  try {
    await pingWebSub(hooks.fetcher);
  } catch (e) {
    console.error(`[blog] WebSub failed: ${(e as Error).message}`);
  }
  try {
    if (!post.newsletterAt && (await newsletterHook(post, hooks))) data.newsletterAt = new Date();
  } catch (e) {
    console.error(`[blog] newsletter hook failed: ${(e as Error).message}`);
  }
  try {
    // Built-in newsletter: the first few batches now, the rest from the hourly newsletter job.
    await sendIssue(db, post, { send: hooks.sendBatch, maxBatches: 5 });
  } catch (e) {
    console.error(`[blog] newsletter send failed: ${(e as Error).message}`);
  }
  if (Object.keys(data).length) await db.blogPost.update({ where: { id: post.id }, data });
}

export type ApproveInput = { actorId: string; publishAt?: Date | null; now?: Date };

/**
 * The review gate's only way out: re-runs every check and refuses while any
 * error remains (including a missing attorney reviewer where one is required).
 */
export async function approvePost(db: PrismaClient, id: string, input: ApproveInput, internalPaths: Set<string>, hooks: PublishHooks = {}) {
  const now = input.now ?? new Date();
  const post = await db.blogPost.findUniqueOrThrow({ where: { id }, include: { category: true } });
  if (post.status !== "IN_REVIEW" && post.status !== "DRAFT") return { ok: false as const, errors: [{ level: "error", code: "status", message: `This post is ${post.status.toLowerCase().replace("_", " ")}, not waiting for review.` }] as Check[] };
  if (!post.reviewerName?.trim()) return { ok: false as const, errors: [{ level: "error", code: "reviewer", message: "Record who reviewed the post." }] as Check[] };
  const checks = checkPost({ ...post, categorySlug: fromBlogCategorySlug(post.category?.slug) }, internalPaths);
  const errors = blocking(checks);
  if (errors.length) {
    await db.blogPost.update({ where: { id }, data: { checks: checks as unknown as Prisma.InputJsonValue } });
    return { ok: false as const, errors };
  }
  const when = input.publishAt && input.publishAt > now ? input.publishAt : now;
  const status = when > now ? "SCHEDULED" : "PUBLISHED";
  const updated = await db.blogPost.update({
    where: { id },
    data: { status, publishedAt: when, reviewedAt: now, decidedById: input.actorId, rejectedReason: null, checks: checks as unknown as Prisma.InputJsonValue },
  });
  if (status === "PUBLISHED") await announce(db, updated, hooks);
  return { ok: true as const, status, post: updated };
}

export async function rejectPost(db: PrismaClient, id: string, actorId: string, reason: string) {
  return db.blogPost.update({ where: { id }, data: { status: "REJECTED", rejectedReason: reason, decidedById: actorId, reviewedAt: new Date() } });
}

/** Publish SCHEDULED posts whose time has come. */
export async function publishDue(db: PrismaClient, now = new Date(), hooks: PublishHooks = {}) {
  const due = await db.blogPost.findMany({ where: { status: "SCHEDULED", publishedAt: { lte: now } } });
  for (const p of due) {
    const updated = await db.blogPost.update({ where: { id: p.id }, data: { status: "PUBLISHED" } });
    await announce(db, updated, hooks);
  }
  return due.length;
}
