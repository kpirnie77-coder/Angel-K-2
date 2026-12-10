/** Phase 8: newsletter double opt-in, per-article sends and unsubscribe; privacy requests with erasure. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/db";
import {
  confirmSubscription,
  continueIssues,
  issueMessage,
  purgeUnconfirmedSubscribers,
  sendIssue,
  subscribe,
  subscriberIdFromToken,
  unsubscribe,
  unsubscribeToken,
  type NewsletterMessage,
} from "@/lib/newsletter";
import { announce } from "@/lib/blog/posts";
import { createPrivacyRequest, describeData, erasePersonalData, findPersonalData, purgeUnverifiedPrivacyRequests, verifyPrivacyRequest } from "@/lib/privacy";

const run = process.env.DATABASE_URL ? describe : describe.skip;
const T = "zz-p8";
const mail = (n: string) => `${T}-${n}@example.com`;

async function cleanup() {
  await prisma.newsletterIssue.deleteMany({ where: { post: { slug: { startsWith: T } } } });
  await prisma.blogPost.deleteMany({ where: { slug: { startsWith: T } } });
  await prisma.newsletterSubscriber.deleteMany({ where: { email: { startsWith: T } } });
  await prisma.privacyRequest.deleteMany({ where: { OR: [{ email: { startsWith: T } }, { ipHash: { startsWith: T } }] } });
  await prisma.lead.deleteMany({ where: { email: { startsWith: T } } });
  await prisma.contactMessage.deleteMany({ where: { email: { startsWith: T } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: T } } });
  await prisma.organization.deleteMany({ where: { slug: { startsWith: T } } });
}

run("newsletter", () => {
  beforeAll(async () => {
    vi.stubEnv("NEWSLETTER_ENABLED", "true");
    vi.stubEnv("MAILING_ADDRESS", "PO Box 1, Boise, ID 83701");
    await cleanup();
  });
  afterAll(async () => {
    await cleanup();
    vi.unstubAllEnvs();
  });

  it("needs a confirmation, and doesn't reveal or re-send for listed addresses", async () => {
    const now = new Date();
    const r = await subscribe(prisma, mail("a"), { ipHash: `${T}-ip1`, source: "/blog", now });
    expect(r.status).toBe("send");
    // Second try within 10 minutes: quiet (no second email).
    expect((await subscribe(prisma, mail("a"), { ipHash: `${T}-ip1`, now: new Date(now.getTime() + 60_000) })).status).toBe("quiet");
    expect((await prisma.newsletterSubscriber.findUnique({ where: { email: mail("a") } }))?.status).toBe("PENDING");
    if (r.status !== "send") throw new Error("expected send");
    expect(await confirmSubscription(prisma, r.token)).toBe("confirmed");
    expect(await confirmSubscription(prisma, r.token)).toBe("invalid"); // single use
    expect((await subscribe(prisma, mail("a"), { ipHash: `${T}-ip1`, now: new Date(now.getTime() + 3600_000) })).status).toBe("quiet");
  });

  it("expires confirmations after 7 days and purges them", async () => {
    const old = new Date(Date.now() - 8 * 864e5);
    const r = await subscribe(prisma, mail("late"), { ipHash: `${T}-ip2`, now: old });
    if (r.status !== "send") throw new Error("expected send");
    expect(await confirmSubscription(prisma, r.token)).toBe("expired");
    expect(await purgeUnconfirmedSubscribers(prisma)).toBeGreaterThanOrEqual(1);
    expect(await prisma.newsletterSubscriber.findUnique({ where: { email: mail("late") } })).toBeNull();
  });

  it("limits sign-ups per connection", async () => {
    for (let i = 0; i < 5; i++) await subscribe(prisma, mail(`rate${i}`), { ipHash: `${T}-ip3` });
    expect((await subscribe(prisma, mail("rate5"), { ipHash: `${T}-ip3` })).status).toBe("rate");
  });

  it("unsubscribe tokens are signed and deleting is idempotent", async () => {
    const sub = await prisma.newsletterSubscriber.findUniqueOrThrow({ where: { email: mail("a") } });
    const token = unsubscribeToken(sub.id);
    expect(subscriberIdFromToken(token)).toBe(sub.id);
    expect(subscriberIdFromToken(`${sub.id}.forged`)).toBeNull();
    expect(subscriberIdFromToken(`other.${token.split(".")[1]}`)).toBeNull();
    const msg = issueMessage({ title: "T", dek: "D <b>", slug: "s" }, sub);
    expect(msg.headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(msg.headers["List-Unsubscribe"]).toContain("/api/newsletter/unsubscribe?token=");
    expect(msg.text).toContain("PO Box 1, Boise, ID 83701");
    expect(msg.html).toContain("Unsubscribe");
    expect(msg.html).toContain("D &lt;b&gt;");
    expect(await unsubscribe(prisma, "nope.nope")).toBe(false);
  });

  it("sends each new post once to confirmed subscribers, in batches that resume after a failure", async () => {
    await prisma.newsletterSubscriber.deleteMany({ where: { email: { startsWith: T } } });
    const now = new Date();
    await prisma.newsletterSubscriber.createMany({
      data: [
        ...Array.from({ length: 150 }, (_, i) => ({ email: mail(`c${String(i).padStart(3, "0")}`), status: "CONFIRMED" as const, confirmedAt: now })),
        { email: mail("pending"), status: "PENDING" as const },
      ],
    });
    const post = await prisma.blogPost.create({ data: { slug: `${T}-post`, title: "Test article", dek: "Summary", bodyMdx: "x", authorName: "t", status: "PUBLISHED", publishedAt: now } });
    const sent: NewsletterMessage[][] = [];
    const keys: string[] = [];
    let fail = true;
    const send = async (m: NewsletterMessage[], key: string) => {
      keys.push(key);
      if (sent.length === 1 && fail) {
        fail = false;
        throw new Error("Resend: rate limited");
      }
      sent.push(m);
    };
    let issue = await sendIssue(prisma, post, { send, now });
    expect(issue?.lastError).toContain("rate limited");
    expect(issue?.sent).toBe(100);
    issue = await sendIssue(prisma, post, { send, now });
    expect(issue?.finishedAt).not.toBeNull();
    const recipients = sent.flat().map((m) => m.to).filter((t) => t.startsWith(T));
    expect(recipients).toHaveLength(150);
    expect(new Set(recipients).size).toBe(150);
    expect(recipients).not.toContain(mail("pending"));
    // The retried batch reuses its idempotency key.
    expect(keys[1]).toBe(keys[2]);
    // Finished issues don't send again; the hourly job has nothing to do for this post.
    await sendIssue(prisma, post, { send, now });
    await continueIssues(prisma, { send, now });
    expect(sent.flat().filter((m) => m.to.startsWith(T))).toHaveLength(150);
  });

  it("publishing a post starts its newsletter send", async () => {
    const post = await prisma.blogPost.create({ data: { slug: `${T}-announce`, title: "Announced", bodyMdx: "x", authorName: "t", status: "PUBLISHED", publishedAt: new Date(), indexNowAt: new Date() } });
    const batches: NewsletterMessage[][] = [];
    await announce(prisma, post, { sendBatch: async (m) => void batches.push(m) });
    const issue = await prisma.newsletterIssue.findUnique({ where: { postId: post.id } });
    expect(issue?.finishedAt).not.toBeNull();
    expect(batches.flat().some((m) => m.subject === "Announced")).toBe(true);
  });

  it("never sends old posts or anything while switched off", async () => {
    const send = vi.fn();
    const old = await prisma.blogPost.create({ data: { slug: `${T}-old`, title: "Old", bodyMdx: "x", authorName: "t", status: "PUBLISHED", publishedAt: new Date(Date.now() - 10 * 864e5) } });
    expect(await sendIssue(prisma, old, { send })).toBeNull();
    vi.stubEnv("MAILING_ADDRESS", "");
    const fresh = await prisma.blogPost.create({ data: { slug: `${T}-fresh`, title: "Fresh", bodyMdx: "x", authorName: "t", status: "PUBLISHED", publishedAt: new Date() } });
    expect(await sendIssue(prisma, fresh, { send })).toBeNull();
    vi.stubEnv("MAILING_ADDRESS", "PO Box 1, Boise, ID 83701");
    expect(send).not.toHaveBeenCalled();
  });
});

run("privacy requests", () => {
  beforeAll(cleanup);
  afterAll(cleanup);

  it("verifies by token, sets a 30-day due date and expires unverified requests", async () => {
    const now = new Date();
    const r = await createPrivacyRequest(prisma, { kind: "DELETE", email: mail("P1").toUpperCase(), ipHash: `${T}-pip` }, now);
    if (!r.ok) throw new Error("expected ok");
    expect(r.request.email).toBe(mail("p1"));
    expect(Math.round((r.request.dueAt.getTime() - now.getTime()) / 864e5)).toBe(30);
    expect((await verifyPrivacyRequest(prisma, "wrong")).status).toBe("invalid");
    const v = await verifyPrivacyRequest(prisma, r.token);
    expect(v.status).toBe("verified");
    expect((await verifyPrivacyRequest(prisma, r.token)).status).toBe("invalid");

    const old = await createPrivacyRequest(prisma, { kind: "ACCESS", email: mail("p2"), ipHash: `${T}-pip2` }, new Date(Date.now() - 8 * 864e5));
    if (!old.ok) throw new Error("expected ok");
    expect((await verifyPrivacyRequest(prisma, old.token)).status).toBe("expired");
    await createPrivacyRequest(prisma, { kind: "ACCESS", email: mail("p3"), ipHash: `${T}-pip2` }, new Date(Date.now() - 8 * 864e5));
    expect(await purgeUnverifiedPrivacyRequests(prisma)).toBeGreaterThanOrEqual(1);
  });

  it("finds and erases everything for an address, then keeps only a hash", async () => {
    const email = mail("p1");
    const org = await prisma.organization.create({ data: { slug: `${T}-org`, name: "ZZ P8 Firm", entityType: "FIRM", status: "PUBLISHED", city: "Boise", county: "Ada" } });
    await prisma.lead.create({ data: { organizationId: org.id, name: "P One", email: email.toUpperCase(), message: "Help please", consentToContact: true } });
    await prisma.contactMessage.create({ data: { name: "P One", email, topic: "general", message: "Hello" } });
    await prisma.review.create({ data: { organizationId: org.id, source: "FIRST_PARTY", authorDisplayName: "P", authorEmail: email, rating: 5, body: "x".repeat(60), moderationStatus: "APPROVED", publishedAt: new Date() } });
    await prisma.newsletterSubscriber.create({ data: { email, status: "CONFIRMED", confirmedAt: new Date() } });
    await prisma.user.create({ data: { email } });

    const data = await findPersonalData(prisma, email);
    expect([data.leads.length, data.messages.length, data.reviews.length, data.subscriber ? 1 : 0, data.user ? 1 : 0]).toEqual([1, 1, 1, 1, 1]);
    const copy = describeData(email, data);
    expect(copy).toContain("Help please");
    expect(copy).toContain("ZZ P8 Firm");

    const req = await prisma.privacyRequest.findFirstOrThrow({ where: { email, status: "OPEN" } });
    const r = await erasePersonalData(prisma, req.id, "test-admin");
    expect(r.ok).toBe(true);
    const after = await findPersonalData(prisma, email);
    expect([after.leads.length, after.messages.length, after.reviews.length, after.subscriber, after.user]).toEqual([0, 0, 0, null, null]);
    const closed = await prisma.privacyRequest.findUniqueOrThrow({ where: { id: req.id } });
    expect(closed.status).toBe("DONE");
    expect(closed.email).toBeNull();
    expect(closed.outcome).toContain("leads 1");
    expect((await erasePersonalData(prisma, req.id, "test-admin")).ok).toBe(false);
  });

  it("won't delete an account that manages a listing or is staff", async () => {
    const email = mail("owner");
    const user = await prisma.user.create({ data: { email, role: "OWNER" } });
    await prisma.organization.create({ data: { slug: `${T}-owned`, name: "ZZ Owned", entityType: "FIRM", status: "PUBLISHED", city: "Boise", county: "Ada", claimedByUserId: user.id, isClaimed: true } });
    const r = await createPrivacyRequest(prisma, { kind: "DELETE", email, ipHash: `${T}-pip3` });
    if (!r.ok) throw new Error("expected ok");
    await verifyPrivacyRequest(prisma, r.token);
    const res = await erasePersonalData(prisma, r.request.id, "test-admin");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toMatch(/manages 1 listing/);
    expect(await prisma.user.findUnique({ where: { email } })).not.toBeNull();
  });
});
