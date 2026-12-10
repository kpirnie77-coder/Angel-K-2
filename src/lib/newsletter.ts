import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { BlogPost, PrismaClient } from "@prisma/client";
import { escapeHtml, renderEmail } from "@/lib/email-layout";
import { siteUrl } from "@/lib/utils";

/**
 * Newsletter (spec §9 "newsletter", §11 "double opt-in for marketing, unsubscribe in every send,
 * no purchased lists"). One email per newly published article, to confirmed subscribers only.
 *
 * - Double opt-in: the confirmation email links to a page with a Confirm button (POST). A bare link
 *   isn't proof, because email security scanners open every link in a message.
 * - Unsubscribe: every send carries a visible link and RFC 8058 one-click headers; unsubscribing deletes
 *   the address. Unsubscribe tokens are HMACs of the subscriber id, so nothing extra is stored.
 * - No imports: the only way onto the list is `subscribe()`.
 * - CAN-SPAM: every send shows MAILING_ADDRESS; without it nothing is sent and signup is hidden.
 */
export const newsletterEnabled = () => process.env.NEWSLETTER_ENABLED === "true" && Boolean(process.env.MAILING_ADDRESS?.trim());

export const CONFIRM_DAYS = 7;
const BATCH = 100;
/** Posts older than this when the newsletter first sees them are never sent (no surprise backlog). */
const FRESH_DAYS = 3;

export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

const mac = (id: string) => createHmac("sha256", process.env.AUTH_SECRET ?? "").update(`newsletter-unsubscribe:${id}`).digest("base64url");
export const unsubscribeToken = (subscriberId: string) => `${subscriberId}.${mac(subscriberId)}`;
export function subscriberIdFromToken(token: string) {
  const [id, sig] = token.split(".");
  if (!id || !sig) return null;
  const want = Buffer.from(mac(id));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got) ? id : null;
}
export const unsubscribeUrl = (subscriberId: string) => siteUrl(`/blog?newsletter=unsubscribe&token=${encodeURIComponent(unsubscribeToken(subscriberId))}`);
export const oneClickUrl = (subscriberId: string) => siteUrl(`/api/newsletter/unsubscribe?token=${encodeURIComponent(unsubscribeToken(subscriberId))}`);

export type SubscribeResult = { status: "send"; token: string; subscriberId: string } | { status: "quiet" } | { status: "rate" };

/**
 * Start (or restart) double opt-in. The visible answer is the same whatever happens, so the form
 * never reveals whether an address is on the list. "quiet" means: say thanks, send nothing.
 */
export async function subscribe(db: PrismaClient, email: string, opts: { ipHash: string; source?: string; now?: Date }): Promise<SubscribeResult> {
  const now = opts.now ?? new Date();
  const recent = await db.newsletterSubscriber.count({ where: { ipHash: opts.ipHash, confirmSentAt: { gt: new Date(now.getTime() - 3600_000) } } });
  if (recent >= 5) return { status: "rate" };
  const existing = await db.newsletterSubscriber.findUnique({ where: { email } });
  if (existing?.status === "CONFIRMED") return { status: "quiet" };
  // One confirmation email per address per 10 minutes, so the form can't be used to flood someone.
  if (existing?.confirmSentAt && now.getTime() - existing.confirmSentAt.getTime() < 10 * 60_000) return { status: "quiet" };
  const token = randomBytes(24).toString("base64url");
  const data = { confirmTokenHash: hashToken(token), confirmSentAt: now, ipHash: opts.ipHash, source: opts.source?.slice(0, 200) ?? null };
  const sub = existing
    ? await db.newsletterSubscriber.update({ where: { id: existing.id }, data })
    : await db.newsletterSubscriber.create({ data: { email, ...data, createdAt: now } });
  return { status: "send", token, subscriberId: sub.id };
}

export function confirmationEmail(token: string) {
  const url = siteUrl(`/blog?newsletter=confirm&token=${encodeURIComponent(token)}`);
  const subject = "Confirm your IdahoLegal.org newsletter subscription";
  const text = `Please confirm you want the IdahoLegal.org newsletter: one email for each new article on Idaho law, usually two a week.\n\nOpen this link and press Confirm (within ${CONFIRM_DAYS} days):\n${url}\n\nIf you didn't ask for this, ignore this email: you won't be added and we'll delete your address.`;
  return {
    subject,
    text,
    html: renderEmail({
      subject,
      bodyHtml: `<p style="margin:0 0 16px;">Please confirm you want the IdahoLegal.org newsletter: one email for each new article on Idaho law, usually two a week.</p><p style="margin:0 0 16px;">Open the link and press <strong>Confirm</strong> within ${CONFIRM_DAYS} days.</p>`,
      action: { label: "Confirm my subscription", url },
      reason: "You're getting this email because someone entered this address in the newsletter form on IdahoLegal.org. If it wasn't you, ignore it: you won't be added, and we delete unconfirmed addresses after 7 days.",
    }),
  };
}

export async function confirmSubscription(db: PrismaClient, token: string, now = new Date()) {
  const sub = token ? await db.newsletterSubscriber.findUnique({ where: { confirmTokenHash: hashToken(token) } }) : null;
  if (!sub) return "invalid" as const;
  if (!sub.confirmSentAt || now.getTime() - sub.confirmSentAt.getTime() > CONFIRM_DAYS * 864e5) return "expired" as const;
  await db.newsletterSubscriber.update({ where: { id: sub.id }, data: { status: "CONFIRMED", confirmedAt: sub.confirmedAt ?? now, confirmTokenHash: null } });
  return "confirmed" as const;
}

/** Deletes the subscriber. True when the token was valid (whether or not the address was still listed). */
export async function unsubscribe(db: PrismaClient, token: string) {
  const id = subscriberIdFromToken(token);
  if (!id) return false;
  await db.newsletterSubscriber.deleteMany({ where: { id } });
  return true;
}

/** Daily: addresses never confirmed are deleted after CONFIRM_DAYS (the confirmation email says so). */
export async function purgeUnconfirmedSubscribers(db: PrismaClient, now = new Date()) {
  const r = await db.newsletterSubscriber.deleteMany({ where: { status: "PENDING", OR: [{ confirmSentAt: null }, { confirmSentAt: { lt: new Date(now.getTime() - CONFIRM_DAYS * 864e5) } }] } });
  return r.count;
}

export type NewsletterMessage = { to: string; subject: string; text: string; html: string; headers: Record<string, string> };
export type SendBatch = (messages: NewsletterMessage[], idempotencyKey: string) => Promise<void>;

export function issueMessage(post: Pick<BlogPost, "title" | "dek" | "slug">, subscriber: { id: string; email: string }): NewsletterMessage {
  const url = siteUrl(`/blog/${post.slug}`);
  const unsub = unsubscribeUrl(subscriber.id);
  const address = process.env.MAILING_ADDRESS?.trim() ?? "";
  const dek = post.dek?.trim() ?? "";
  const text = `${dek ? `${dek}\n\n` : ""}Read the article: ${url}\n\nThis article is general information, not legal advice.\n\n—\nYou're getting this because you subscribed to the IdahoLegal.org newsletter and confirmed your address.\nUnsubscribe: ${unsub}\nIdahoLegal.org, ${address}`;
  return {
    to: subscriber.email,
    subject: post.title,
    text,
    html: renderEmail({
      subject: post.title,
      bodyHtml: `${dek ? `<p style="margin:0 0 16px;">${escapeHtml(dek)}</p>` : ""}<p style="margin:0 0 16px;">This article is general information, not legal advice.</p>`,
      action: { label: "Read the article", url },
      reason: "You're getting this because you subscribed to the IdahoLegal.org newsletter and confirmed your address.",
      footerHtml: `<p style="margin:8px 0 0;"><a href="${escapeHtml(unsub)}" style="color:#1d3f99;text-decoration:underline;">Unsubscribe</a> (one click, no sign-in).</p><p style="margin:8px 0 0;">IdahoLegal.org, ${escapeHtml(address)}</p>`,
    }),
    headers: {
      "List-Unsubscribe": `<${oneClickUrl(subscriber.id)}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}

/** Resend batch send (100 per call) with an idempotency key, so a retried batch isn't delivered twice. */
export const resendBatch: SendBatch = async (messages, idempotencyKey) => {
  const { Resend } = await import("resend");
  const from = process.env.EMAIL_FROM ?? "IdahoLegal.org <noreply@idaholegal.org>";
  const { error } = await new Resend(process.env.RESEND_API_KEY).batch.send(
    messages.map((m) => ({ from, ...m })),
    { idempotencyKey },
  );
  if (error) throw new Error(`Resend: ${error.message}`);
};

/**
 * Send (or continue sending) a post to confirmed subscribers, up to `maxBatches` batches per call.
 * Progress is stored on the NewsletterIssue, so the daily job picks up where a call stopped.
 */
export async function sendIssue(db: PrismaClient, post: BlogPost, deps: { send?: SendBatch; now?: Date; maxBatches?: number } = {}) {
  const now = deps.now ?? new Date();
  if (!newsletterEnabled() || post.status !== "PUBLISHED" || !post.publishedAt) return null;
  let issue = await db.newsletterIssue.findUnique({ where: { postId: post.id } });
  if (!issue) {
    if (now.getTime() - post.publishedAt.getTime() > FRESH_DAYS * 864e5) return null;
    issue = await db.newsletterIssue.upsert({ where: { postId: post.id }, create: { postId: post.id, startedAt: now }, update: {} });
  }
  if (issue.finishedAt) return issue;
  const send = deps.send ?? resendBatch;
  for (let i = 0; i < (deps.maxBatches ?? 20); i++) {
    const batch: { id: string; email: string }[] = await db.newsletterSubscriber.findMany({
      where: { status: "CONFIRMED", ...(issue.cursor ? { id: { gt: issue.cursor } } : {}) },
      orderBy: { id: "asc" },
      take: BATCH,
      select: { id: true, email: true },
    });
    if (batch.length === 0) {
      return db.newsletterIssue.update({ where: { id: issue.id }, data: { finishedAt: now, lastError: null } });
    }
    const key = `nl-${issue.id}-${hashToken(batch.map((s) => s.id).join(",")).slice(0, 24)}`;
    try {
      await send(batch.map((s) => issueMessage(post, s)), key);
    } catch (e) {
      return db.newsletterIssue.update({ where: { id: issue.id }, data: { failed: { increment: 1 }, lastError: (e as Error).message.slice(0, 500) } });
    }
    issue = await db.newsletterIssue.update({ where: { id: issue.id }, data: { cursor: batch.at(-1)!.id, sent: { increment: batch.length }, lastError: null } });
  }
  return issue;
}

/** Daily job: continue unfinished issues (posts published in the last few days). */
export async function continueIssues(db: PrismaClient, deps: { send?: SendBatch; now?: Date } = {}) {
  const now = deps.now ?? new Date();
  const open = await db.newsletterIssue.findMany({ where: { finishedAt: null, startedAt: { gt: new Date(now.getTime() - 7 * 864e5) } }, include: { post: true } });
  let sent = 0;
  for (const issue of open) {
    const before = issue.sent;
    const after = await sendIssue(db, issue.post, { ...deps, now, maxBatches: 200 });
    sent += (after?.sent ?? before) - before;
  }
  return { issues: open.length, sent };
}
