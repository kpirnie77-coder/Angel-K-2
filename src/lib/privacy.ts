import { createHmac, randomBytes } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { hashToken } from "@/lib/newsletter";

/**
 * "Remove my information" (spec §11, 30-day SLA). The requester proves they own the address by
 * confirming from an email (a button, not just a link, because scanners open links); then the
 * request lands in Admin → Privacy requests with a due date 30 days after it was received.
 * Editors see everything held for that address and either erase it or send a copy.
 * When a request closes, the address itself is dropped and only a keyed hash is kept.
 */
export const SLA_DAYS = 30;
export const KIND = { DELETE: "Delete my information", ACCESS: "Send a copy" } as const;

export function dueText(due: Date, now = new Date()) {
  const days = Math.ceil((due.getTime() - now.getTime()) / 864e5);
  return days < 0 ? `Overdue by ${-days} day${days === -1 ? "" : "s"}` : days === 0 ? "Due today" : `${days} day${days === 1 ? "" : "s"} left`;
}
export const VERIFY_DAYS = 7;
export type PrivacyKind = "DELETE" | "ACCESS";

export const emailHash = (email: string) => createHmac("sha256", process.env.AUTH_SECRET ?? "").update(`privacy:${email.trim().toLowerCase()}`).digest("hex");

export async function createPrivacyRequest(db: PrismaClient, input: { kind: PrivacyKind; email: string; details?: string; ipHash: string }, now = new Date()) {
  const recent = await db.privacyRequest.count({ where: { ipHash: input.ipHash, createdAt: { gt: new Date(now.getTime() - 24 * 3600_000) } } });
  if (recent >= 3) return { ok: false as const };
  const token = randomBytes(24).toString("base64url");
  const email = input.email.trim().toLowerCase();
  const request = await db.privacyRequest.create({
    data: {
      kind: input.kind,
      email,
      emailHash: emailHash(email),
      details: input.details?.trim().slice(0, 2000) || null,
      verifyTokenHash: hashToken(token),
      dueAt: new Date(now.getTime() + SLA_DAYS * 864e5),
      ipHash: input.ipHash,
      createdAt: now,
    },
  });
  return { ok: true as const, request, token };
}

export async function verifyPrivacyRequest(db: PrismaClient, token: string, now = new Date()) {
  const r = token ? await db.privacyRequest.findUnique({ where: { verifyTokenHash: hashToken(token) } }) : null;
  if (!r) return { status: "invalid" as const };
  if (now.getTime() - r.createdAt.getTime() > VERIFY_DAYS * 864e5) {
    await db.privacyRequest.delete({ where: { id: r.id } });
    return { status: "expired" as const };
  }
  const request = await db.privacyRequest.update({ where: { id: r.id }, data: { status: "OPEN", verifiedAt: now, verifyTokenHash: null } });
  return { status: "verified" as const, request };
}

const ci = (email: string) => ({ equals: email, mode: "insensitive" as const });

/** Everything stored against an address, for the admin view, the copy we send, and erasure. */
export async function findPersonalData(db: PrismaClient, email: string) {
  const [leads, messages, reviews, user, subscriber, removals, listings, attorneys] = await Promise.all([
    db.lead.findMany({ where: { email: ci(email) }, orderBy: { createdAt: "desc" }, include: { organization: { select: { name: true } } } }),
    db.contactMessage.findMany({ where: { email: ci(email) }, orderBy: { createdAt: "desc" } }),
    db.review.findMany({ where: { authorEmail: ci(email) }, orderBy: { createdAt: "desc" }, include: { organization: { select: { name: true } } } }),
    db.user.findFirst({ where: { email: ci(email) }, include: { _count: { select: { claimedListings: true, claimRequests: true, editRequests: true } } } }),
    db.newsletterSubscriber.findFirst({ where: { email: ci(email) } }),
    db.removalRequest.findMany({ where: { requesterEmail: ci(email) }, include: { organization: { select: { name: true } } } }),
    // Directory entries with this address are handled through listing removal, not erased here.
    db.organization.findMany({ where: { email: ci(email) }, select: { id: true, name: true, slug: true, status: true } }),
    db.attorney.findMany({ where: { email: ci(email) }, select: { id: true, fullName: true, slug: true, status: true, organizationId: true } }),
  ]);
  return { leads, messages, reviews, user, subscriber, removals, listings, attorneys };
}
export type PersonalData = Awaited<ReturnType<typeof findPersonalData>>;

/** Why the account can't simply be deleted, or null. Listing owners and staff need a person to decide. */
export function accountBlocker(data: PersonalData) {
  const u = data.user;
  if (!u) return null;
  if (u.role === "ADMIN" || u.role === "EDITOR") return `The account is ${u.role === "ADMIN" ? "an admin" : "an editor"}. Change its role in Settings first.`;
  if (u._count.claimedListings > 0) return `The account manages ${u._count.claimedListings} listing${u._count.claimedListings === 1 ? "" : "s"}. End any featured subscription and release the listing (Listings → the listing) first.`;
  return null;
}

const fmt = (d: Date) => d.toISOString().slice(0, 10);

/** Plain-text copy of the data held, for ACCESS requests. */
export function describeData(email: string, d: PersonalData) {
  const parts: string[] = [`Information IdahoLegal.org holds for ${email}, as of ${fmt(new Date())}:`];
  if (d.user) parts.push(`Account: created ${fmt(d.user.createdAt)}, role ${d.user.role.toLowerCase()}${d.user.name ? `, name "${d.user.name}"` : ""}; ${d.user._count.claimedListings} managed listing(s), ${d.user._count.claimRequests} claim request(s), ${d.user._count.editRequests} edit request(s).`);
  if (d.subscriber) parts.push(`Newsletter: ${d.subscriber.status === "CONFIRMED" ? `subscribed, confirmed ${fmt(d.subscriber.confirmedAt ?? d.subscriber.createdAt)}` : "signed up, not confirmed"}${d.subscriber.source ? `, from ${d.subscriber.source}` : ""}.`);
  for (const l of d.leads) parts.push(`Message to ${l.organization.name} on ${fmt(l.createdAt)}: name "${l.name}"${l.phone ? `, phone ${l.phone}` : ""}, consent to be contacted: ${l.consentToContact ? "yes" : "no"}.\n"${l.message}"`);
  for (const m of d.messages) parts.push(`Message to IdahoLegal.org on ${fmt(m.createdAt)}: name "${m.name}", topic ${m.topic}.\n"${m.message}"`);
  for (const r of d.reviews) parts.push(`Review of ${r.organization.name} on ${fmt(r.createdAt)}: shown as "${r.authorDisplayName}", ${r.rating} out of 5, status ${r.moderationStatus.toLowerCase()}.\n"${r.body ?? ""}"`);
  for (const r of d.removals) parts.push(`Removal request for ${r.organization.name} on ${fmt(r.createdAt)}, name "${r.requesterName}".`);
  for (const o of d.listings) parts.push(`Directory listing "${o.name}" shows this address (from public business records). To have the listing removed, use "Remove this listing" on it.`);
  for (const a of d.attorneys) parts.push(`Attorney profile "${a.fullName}" shows this address. To have it removed, use "Remove this listing" on the firm's listing or reply to this email.`);
  if (parts.length === 1) parts.push("We found nothing stored under this address beyond this request.");
  parts.push("We also keep a one-way hash of your IP address with messages and reviews, for spam protection only, and server logs for up to 30 days. Payment details for featured listings are held by Stripe, not us.");
  return parts.join("\n\n");
}

/** Erase everything held for the request's address, then close it. Refuses while an account needs a person to decide. */
export async function erasePersonalData(db: PrismaClient, requestId: string, actorId: string, now = new Date()) {
  const req = await db.privacyRequest.findUniqueOrThrow({ where: { id: requestId } });
  if (req.status !== "OPEN" || !req.email) return { ok: false as const, error: "This request isn't open." };
  const email = req.email;
  const data = await findPersonalData(db, email);
  const blocker = accountBlocker(data);
  if (blocker) return { ok: false as const, error: blocker };
  const counts = await db.$transaction(async (tx) => {
    const leads = await tx.lead.deleteMany({ where: { email: ci(email) } });
    const messages = await tx.contactMessage.deleteMany({ where: { email: ci(email) } });
    const reviews = await tx.review.deleteMany({ where: { authorEmail: ci(email) } });
    const subscriber = await tx.newsletterSubscriber.deleteMany({ where: { email: ci(email) } });
    // Pending removals still need a contact address; finished ones don't.
    const removals = await tx.removalRequest.updateMany({ where: { requesterEmail: ci(email), status: { not: "PENDING" } }, data: { requesterEmail: "erased", requesterName: "Erased on request" } });
    const users = data.user ? await tx.user.deleteMany({ where: { id: data.user.id } }) : { count: 0 };
    const verificationTokens = await tx.verificationToken.deleteMany({ where: { identifier: ci(email) } });
    const others = await tx.privacyRequest.updateMany({ where: { emailHash: req.emailHash, id: { not: req.id }, status: { in: ["DONE", "DECLINED"] } }, data: { email: null, details: null } });
    return { leads: leads.count, messages: messages.count, reviews: reviews.count, newsletter: subscriber.count, removalRequests: removals.count, accounts: users.count, signInTokens: verificationTokens.count, olderRequests: others.count };
  });
  const outcome = `Erased: ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(", ")}.`;
  await db.privacyRequest.update({ where: { id: req.id }, data: { status: "DONE", completedAt: now, completedById: actorId, outcome, email: null, details: null } });
  return { ok: true as const, email, counts, outcome };
}

/** Close an ACCESS request after the copy is sent, or decline a request. Either way the address is dropped. */
export async function closePrivacyRequest(db: PrismaClient, requestId: string, actorId: string, status: "DONE" | "DECLINED", outcome: string, now = new Date()) {
  return db.privacyRequest.update({ where: { id: requestId }, data: { status, completedAt: now, completedById: actorId, outcome: outcome.slice(0, 1000), email: null, details: null } });
}

/** Daily: unverified requests are deleted after VERIFY_DAYS (the verification email says so). */
export async function purgeUnverifiedPrivacyRequests(db: PrismaClient, now = new Date()) {
  const r = await db.privacyRequest.deleteMany({ where: { status: "UNVERIFIED", createdAt: { lt: new Date(now.getTime() - VERIFY_DAYS * 864e5) } } });
  return r.count;
}
