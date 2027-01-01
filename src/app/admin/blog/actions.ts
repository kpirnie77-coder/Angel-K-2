"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/authz";
import { audit } from "@/lib/audit";
import type { ActionState } from "@/components/action-form";
import { BLOG_CATEGORIES } from "@/data/taxonomy";
import { AUTHOR_NAME, approvePost, blogCategorySlug, checkPost, editorVerifiedKeys, internalLinkTargets, rejectPost, uniquePostSlug, type StoredSource } from "@/lib/blog/posts";
import { readingTime } from "@/lib/blog/validate";
import { findTopics } from "@/lib/blog/topics";
import { runBlogPipeline } from "@/lib/blog/pipeline";
import { generationConfigured } from "@/lib/blog/generate";

const flat = (fd: FormData) => Object.fromEntries([...fd.entries()].filter(([k, v]) => typeof v === "string" && !k.startsWith("$")).map(([k, v]) => [k, String(v)]));
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const CATS = new Set(BLOG_CATEGORIES.map((c) => c.slug));

function back(path: string, msg: string): never {
  redirect(`${path}?msg=${encodeURIComponent(msg)}`);
}

function refreshPublic(slug?: string) {
  revalidatePath("/blog", "layout");
  revalidatePath("/"); // home page Featured articles
  if (slug) revalidatePath(`/blog/${slug}`);
  revalidatePath("/sitemap-blog.xml");
}

// ───────────── Topics ─────────────

export async function addTopic(_s: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireRole("EDITOR", "/admin/blog");
  const title = str(fd, "topicTitle");
  const category = str(fd, "topicCategory");
  const priority = Number.parseInt(str(fd, "topicPriority") || "0", 10);
  const errors: Record<string, string> = {};
  if (title.length < 8) errors.topicTitle = "Describe the topic in at least a few words.";
  if (category && !CATS.has(category)) errors.topicCategory = "Choose a category from the list.";
  if (!Number.isFinite(priority) || priority < 0 || priority > 10) errors.topicPriority = "Enter a number from 0 to 10.";
  if (Object.keys(errors).length) return { message: "Fix the highlighted fields.", errors, values: flat(fd) };
  const t = await prisma.blogTopic.create({ data: { title, angle: str(fd, "topicAngle") || null, category: category || null, priority, status: "QUEUED" } });
  await audit({ actorId: user.id, action: "blog.topic.add", entityType: "BlogTopic", entityId: t.id, after: { title } });
  revalidatePath("/admin/blog");
  return { ok: true, message: `Topic added to the queue: ${title}` };
}

export async function setTopicStatus(fd: FormData) {
  const user = await requireRole("EDITOR", "/admin/blog");
  const id = str(fd, "topicId");
  const to = str(fd, "to");
  if (!["QUEUED", "DISCARDED", "SUGGESTED"].includes(to)) back("/admin/blog", "Unknown action.");
  const t = await prisma.blogTopic.update({ where: { id }, data: { status: to as "QUEUED" | "DISCARDED" | "SUGGESTED" } });
  await audit({ actorId: user.id, action: "blog.topic.status", entityType: "BlogTopic", entityId: id, after: { status: to } });
  back("/admin/blog", to === "QUEUED" ? `Added to the queue: ${t.title}` : to === "DISCARDED" ? `Dismissed: ${t.title}` : `Moved back to suggestions: ${t.title}`);
}

export async function findTopicsAction() {
  await requireRole("EDITOR", "/admin/blog");
  const r = await findTopics(prisma, { minDelayMs: 0 });
  back("/admin/blog", `Topic finder: ${r.added} new suggestion${r.added === 1 ? "" : "s"}. ${r.feeds.map((f) => `${f.name}: ${f.status}`).join("; ")}.`);
}

/** Research and draft now, instead of waiting for Tuesday or Friday. */
export async function writeDraftNow(fd: FormData) {
  const user = await requireRole("EDITOR", "/admin/blog");
  if (!generationConfigured()) back("/admin/blog", "Drafting needs ANTHROPIC_API_KEY. Ask the site owner to add it.");
  const topicId = str(fd, "topicId") || undefined;
  let result;
  try {
    result = await runBlogPipeline(prisma, { topicId });
  } catch (e) {
    back("/admin/blog", `Drafting failed: ${(e as Error).message}`);
  }
  await audit({ actorId: user.id, action: "blog.generate", entityType: "BlogTopic", entityId: topicId ?? "next", after: result });
  if (result.status === "drafted") redirect(`/admin/blog/${result.postId}?msg=${encodeURIComponent("Draft written. Review it below; nothing is published until you approve it.")}`);
  back("/admin/blog", `No draft written: ${result.reason ?? "unknown reason"}.`);
}

// ───────────── Posts ─────────────

export async function createManualDraft(_s: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireRole("EDITOR", "/admin/blog");
  const title = str(fd, "newTitle");
  const category = str(fd, "newCategory");
  const errors: Record<string, string> = {};
  if (title.length < 10) errors.newTitle = "Enter a headline of at least 10 characters.";
  if (!CATS.has(category)) errors.newCategory = "Choose a category.";
  if (Object.keys(errors).length) return { message: "Fix the highlighted fields.", errors, values: flat(fd) };
  const cat = await prisma.category.findUnique({ where: { slug: blogCategorySlug(category) } });
  const post = await prisma.blogPost.create({ data: { slug: await uniquePostSlug(prisma, title), title, bodyMdx: "", categoryId: cat?.id, authorName: AUTHOR_NAME, status: "DRAFT", aiAssisted: false } });
  await audit({ actorId: user.id, action: "blog.create", entityType: "BlogPost", entityId: post.id, after: { title } });
  redirect(`/admin/blog/${post.id}?msg=${encodeURIComponent("Draft created. Write the article below.")}#edit`);
}

/** "Title | https://… | Publisher" per line. */
function parseSources(text: string, previous: StoredSource[]) {
  const prev = new Map(previous.map((s) => [s.url, s]));
  const out: StoredSource[] = [];
  const bad: string[] = [];
  for (const line of text.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const parts = line.split("|").map((p) => p.trim());
    const url = parts.find((p) => /^https?:\/\//i.test(p));
    if (!url) {
      bad.push(line);
      continue;
    }
    const rest = parts.filter((p) => p !== url);
    out.push({ title: rest[0] ?? "", url, publisher: rest[1] || undefined, retrievedAt: prev.get(url)?.retrievedAt ?? new Date().toISOString() });
  }
  return { sources: out, bad };
}

export async function savePost(id: string, _s: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireRole("EDITOR", "/admin/blog");
  const post = await prisma.blogPost.findUniqueOrThrow({ where: { id } });
  const title = str(fd, "title");
  const category = str(fd, "category");
  const errors: Record<string, string> = {};
  if (title.length < 10) errors.title = "Enter a headline of at least 10 characters.";
  if (!CATS.has(category)) errors.category = "Choose a category.";
  const previousSources = Array.isArray(post.sourceCitations) ? (post.sourceCitations as unknown as StoredSource[]) : [];
  const { sources, bad } = parseSources(String(fd.get("sources") ?? ""), previousSources);
  if (bad.length) errors.sources = `Each line needs a title and an address, separated by "|". Check: ${bad[0]}`;
  const seoDescription = str(fd, "seoDescription");
  if (seoDescription && (seoDescription.length < 50 || seoDescription.length > 170)) errors.seoDescription = `Use 50–170 characters (now ${seoDescription.length}).`;
  const heroImageUrl = str(fd, "heroImageUrl");
  if (heroImageUrl && !/^\/[^/\s][^\s]*\.(jpe?g|png|webp|avif)$/i.test(heroImageUrl) && !/^https:\/\/[^\s]+$/i.test(heroImageUrl)) errors.heroImageUrl = "Use a path on this site ending in .jpg, .png, .webp or .avif, or an https address.";
  const authorName = str(fd, "authorName") || AUTHOR_NAME;
  if (authorName.length < 2 || authorName.length > 80) errors.authorName = "Use 2–80 characters, or leave it blank for the editorial team.";
  const reviewerIsAttorney = fd.get("reviewerIsAttorney") === "on";
  const reviewerName = str(fd, "reviewerName");
  if (reviewerIsAttorney && !reviewerName) errors.reviewerName = "Enter the reviewing attorney's name.";
  if (Object.keys(errors).length) return { message: "Fix the highlighted fields.", errors, values: flat(fd) };

  const body = String(fd.get("bodyMdx") ?? "").replace(/\r\n/g, "\n");
  const cat = await prisma.category.findUnique({ where: { slug: blogCategorySlug(category) } });
  const checked = editorVerifiedKeys(String(fd.get("citationsChecked") ?? ""));
  const live = post.status === "PUBLISHED" || post.status === "SCHEDULED";
  const data = {
    title,
    dek: str(fd, "dek") || null,
    categoryId: cat?.id ?? null,
    bodyMdx: body,
    sourceCitations: sources as unknown as Prisma.InputJsonValue,
    seoDescription: seoDescription || null,
    heroImageUrl: heroImageUrl || null,
    authorName,
    reviewerName: reviewerName || null,
    reviewerTitle: str(fd, "reviewerTitle") || null,
    reviewerIsAttorney,
    readingTimeMin: readingTime(body),
    verifiedCitations: [...new Set([...post.verifiedCitations, ...checked])],
    // The address only follows the headline until the post is published.
    slug: live ? post.slug : await uniquePostSlug(prisma, title, id),
  };
  const { paths } = await internalLinkTargets();
  const checks = checkPost({ ...data, sourceCitations: sources as unknown as Prisma.JsonValue, categorySlug: category }, paths);
  await prisma.blogPost.update({ where: { id }, data: { ...data, checks: checks as unknown as Prisma.InputJsonValue } });
  await audit({ actorId: user.id, action: "blog.edit", entityType: "BlogPost", entityId: id, before: { title: post.title, authorName: post.authorName, bodyMdx: post.bodyMdx }, after: { title, authorName, bodyMdx: body } });
  if (live) refreshPublic(data.slug);
  revalidatePath(`/admin/blog/${id}`);
  const errs = checks.filter((c) => c.level === "error").length;
  return { ok: true, message: errs ? `Saved. ${errs} check${errs === 1 ? " is" : "s are"} still failing; see "Checks" above.` : "Saved. All checks pass." };
}

/** Mountain-time "YYYY-MM-DDTHH:mm" from a datetime-local field to a Date. */
function boiseLocal(value: string) {
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if (!m) return null;
  const asUtc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Boise", timeZoneName: "longOffset" }).formatToParts(new Date(asUtc));
  const off = parts.find((p) => p.type === "timeZoneName")?.value.match(/GMT([+-])(\d{2}):(\d{2})/);
  const minutes = off ? (off[1] === "-" ? -1 : 1) * (+off[2] * 60 + +off[3]) : 0;
  return new Date(asUtc - minutes * 60_000);
}

export async function approve(id: string, _s: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireRole("EDITOR", "/admin/blog");
  const when = str(fd, "publishAt");
  const publishAt = when ? boiseLocal(when) : null;
  if (when && !publishAt) return { message: "Fix the highlighted field.", errors: { publishAt: "Enter a date and time." }, values: flat(fd) };
  if (fd.get("confirmReviewed") !== "on") return { message: "Fix the highlighted field.", errors: { confirmReviewed: "Confirm that you read the article and checked its sources." }, values: flat(fd) };
  const { paths } = await internalLinkTargets();
  const r = await approvePost(prisma, id, { actorId: user.id, publishAt }, paths);
  if (!r.ok) {
    revalidatePath(`/admin/blog/${id}`);
    return { message: `Not approved. Fix ${r.errors.length === 1 ? "this problem" : `these ${r.errors.length} problems`} first, then approve again.`, errors: { checks: r.errors.map((e) => e.message).join(" ") } };
  }
  await audit({ actorId: user.id, action: "blog.approve", entityType: "BlogPost", entityId: id, after: { status: r.status, publishedAt: r.post.publishedAt } });
  refreshPublic(r.post.slug);
  revalidatePath("/admin/blog");
  // The Approve section disappears once approved, so confirm with the page's status banner.
  back(`/admin/blog/${id}`, r.status === "PUBLISHED" ? "Approved and published." : `Approved. It will go live ${r.post.publishedAt?.toLocaleString("en-US", { timeZone: "America/Boise", dateStyle: "long", timeStyle: "short" })} Mountain time.`);
}

export async function reject(id: string, _s: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireRole("EDITOR", "/admin/blog");
  const reason = str(fd, "reason");
  if (reason.length < 5) return { message: "Fix the highlighted field.", errors: { reason: "Say briefly why, so the next draft can avoid it." }, values: flat(fd) };
  const post = await prisma.blogPost.findUniqueOrThrow({ where: { id } });
  const wasLive = post.status === "PUBLISHED" || post.status === "SCHEDULED";
  await rejectPost(prisma, id, user.id, reason);
  await audit({ actorId: user.id, action: "blog.reject", entityType: "BlogPost", entityId: id, after: { reason } });
  if (wasLive) refreshPublic(post.slug);
  revalidatePath("/admin/blog");
  back(`/admin/blog/${id}`, wasLive ? "Rejected and taken off the site." : "Rejected. It won't be published.");
}

/** Send a published, scheduled or rejected post back to review (corrections). */
export async function returnToReview(fd: FormData) {
  const user = await requireRole("EDITOR", "/admin/blog");
  const id = str(fd, "postId");
  const post = await prisma.blogPost.update({ where: { id }, data: { status: "IN_REVIEW", rejectedReason: null } });
  await audit({ actorId: user.id, action: "blog.return-to-review", entityType: "BlogPost", entityId: id });
  refreshPublic(post.slug);
  back(`/admin/blog/${id}`, "Moved back to review. It is no longer on the site.");
}
