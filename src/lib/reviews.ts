import { randomBytes } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { z } from "zod";

/**
 * First-party reviews (spec §11): email-verified, moderated before they are
 * published, never edited, and one public response from the listing's owner.
 * Off unless FIRST_PARTY_REVIEWS="true". Ratings from reviews are never put in
 * structured data (no AggregateRating).
 */
export const reviewsEnabled = () => process.env.FIRST_PARTY_REVIEWS === "true";

export const ReviewInput = z.object({
  name: z.string().trim().min(2, "Enter the name to show with your review (a first name is fine).").max(60, "Keep the name under 60 characters."),
  email: z.string().trim().toLowerCase().email("Enter an email address like name@example.com."),
  rating: z.coerce.number({ message: "Choose a rating." }).int().min(1, "Choose a rating.").max(5, "Choose a rating."),
  body: z.string().trim().min(50, "Write at least 50 characters about your experience.").max(3000, "Keep the review under 3,000 characters."),
});

export const REJECT_REASONS = [
  "Not about a first-hand experience with this provider",
  "Includes personal or confidential information",
  "Abusive, discriminatory or threatening language",
  "Appears to be written by the provider, a competitor or someone paid to write it",
  "Advertising, spam or links",
  "About a different provider",
] as const;

export async function createReview(db: PrismaClient, organizationId: string, input: z.infer<typeof ReviewInput>, ipHash: string, now = new Date()) {
  const recent = await db.review.count({ where: { ipHash, createdAt: { gt: new Date(now.getTime() - 24 * 3600_000) } } });
  if (recent >= 3) return { ok: false as const, reason: "rate" };
  const dup = await db.review.findFirst({ where: { organizationId, authorEmail: input.email, moderationStatus: { not: "REJECTED" } } });
  if (dup) return { ok: false as const, reason: "duplicate" };
  const verifyToken = randomBytes(24).toString("base64url");
  const review = await db.review.create({
    data: { organizationId, source: "FIRST_PARTY", authorDisplayName: input.name, authorEmail: input.email, rating: input.rating, body: input.body, verifyToken, ipHash, createdAt: now },
  });
  return { ok: true as const, review, verifyToken };
}

/** Email link → verified (still waits for moderation). Tokens expire after 7 days and work once. */
export async function verifyReview(db: PrismaClient, token: string, now = new Date()) {
  const r = await db.review.findUnique({ where: { verifyToken: token }, include: { organization: { select: { slug: true } } } });
  if (!r) return null;
  if (now.getTime() - r.createdAt.getTime() > 7 * 864e5) return { expired: true as const, slug: r.organization.slug };
  await db.review.update({ where: { id: r.id }, data: { verifiedAt: now, isVerifiedAuthor: true, verifyToken: null } });
  return { expired: false as const, slug: r.organization.slug };
}

export async function moderateReview(db: PrismaClient, id: string, actorId: string, decision: "approve" | "reject", note: string | null, now = new Date()) {
  const r = await db.review.findUniqueOrThrow({ where: { id } });
  if (decision === "approve" && !r.verifiedAt) throw new Error("Only email-verified reviews can be approved.");
  return db.review.update({
    where: { id },
    data: decision === "approve" ? { moderationStatus: "APPROVED", publishedAt: now, moderatedById: actorId, moderationNotes: note } : { moderationStatus: "REJECTED", publishedAt: null, moderatedById: actorId, moderationNotes: note },
    include: { organization: { select: { name: true, slug: true, claimedBy: { select: { email: true } } } } },
  });
}

/** One response per review, from the listing's owner. */
export async function respondToReview(db: PrismaClient, reviewId: string, userId: string, text: string, now = new Date()) {
  const r = await db.review.findUnique({ where: { id: reviewId }, include: { organization: { select: { claimedByUserId: true, slug: true } } } });
  if (!r || r.organization.claimedByUserId !== userId) return { ok: false as const, error: "You can respond only to reviews of your own listing." };
  if (r.moderationStatus !== "APPROVED") return { ok: false as const, error: "This review isn't published." };
  if (r.ownerResponse) return { ok: false as const, error: "You've already responded to this review." };
  const clean = text.trim();
  if (clean.length < 10 || clean.length > 1500) return { ok: false as const, error: "Write a response of 10 to 1,500 characters." };
  await db.review.update({ where: { id: reviewId }, data: { ownerResponse: clean, ownerResponseAt: now } });
  return { ok: true as const, slug: r.organization.slug };
}

/**
 * Daily clean-up: reviews never confirmed within 7 days are deleted (the confirmation email says so),
 * and rejected reviews lose the reviewer's email and IP hash after 30 days.
 */
export async function purgeStaleReviews(db: PrismaClient, now = new Date()) {
  const unconfirmed = await db.review.deleteMany({ where: { source: "FIRST_PARTY", verifiedAt: null, moderationStatus: "PENDING", createdAt: { lt: new Date(now.getTime() - 7 * 864e5) } } });
  const scrubbed = await db.review.updateMany({ where: { source: "FIRST_PARTY", moderationStatus: "REJECTED", createdAt: { lt: new Date(now.getTime() - 30 * 864e5) }, OR: [{ authorEmail: { not: null } }, { ipHash: { not: null } }] }, data: { authorEmail: null, ipHash: null, verifyToken: null } });
  return { unconfirmedDeleted: unconfirmed.count, rejectedScrubbed: scrubbed.count };
}
