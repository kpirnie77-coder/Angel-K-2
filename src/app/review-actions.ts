"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/components/action-form";
import { prisma } from "@/lib/db";
import { notify } from "@/lib/email";
import { requireUser } from "@/lib/authz";
import { requestIpHash } from "@/lib/client-ip";
import { ReviewInput, createReview, respondToReview, reviewsEnabled } from "@/lib/reviews";
import { siteUrl } from "@/lib/utils";

const values = (fd: FormData) => Object.fromEntries([...fd.entries()].filter(([k, v]) => typeof v === "string" && !k.startsWith("$")).map(([k, v]) => [k, String(v)]));

export async function submitReview(organizationId: string, _s: ActionState, fd: FormData): Promise<ActionState> {
  if (!reviewsEnabled()) return { message: "Reviews aren't open yet." };
  if (String(fd.get("website") ?? "")) return { ok: true, message: "Thanks. Check your email to confirm your review." };
  const parsed = ReviewInput.safeParse({ name: fd.get("rv-name"), email: fd.get("rv-email"), rating: fd.get("rating"), body: fd.get("rv-body") });
  const errors: Record<string, string> = {};
  const map: Record<string, string> = { name: "rv-name", email: "rv-email", rating: "rating-1", body: "rv-body" };
  if (!parsed.success) for (const i of parsed.error.issues) errors[map[String(i.path[0])] ?? String(i.path[0])] ??= i.message;
  if (fd.get("rv-attest") !== "on") errors["rv-attest"] = "Confirm that this is your own first-hand experience.";
  if (Object.keys(errors).length) return { message: "Fix the highlighted fields.", errors, values: values(fd) };

  const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { id: true, name: true, slug: true, status: true } });
  if (!org || org.status !== "PUBLISHED") return { message: "This listing can't take reviews." };
  const r = await createReview(prisma, org.id, parsed.data!, await requestIpHash());
  if (!r.ok) return { message: r.reason === "rate" ? "You've sent several reviews today. Please try again tomorrow." : "You've already reviewed this provider with that email address.", values: values(fd) };
  const link = siteUrl(`/api/reviews/verify?token=${r.verifyToken}`);
  await notify({
    to: parsed.data!.email,
    subject: `Confirm your review of ${org.name}`,
    text: `Thanks for reviewing ${org.name} on IdahoLegal.org.\n\nConfirm it's your review by opening this link within 7 days:\n${link}\n\nAfter you confirm, a person reads every review before it's published, using our review policy: ${siteUrl("/editorial-policy#reviews")}\n\nIf you didn't write this review, ignore this email and it will be deleted.`,
  });
  return { ok: true, message: "Thanks. We've emailed you a link to confirm your review. After you confirm, we read every review before publishing it." };
}

export async function respondToReviewAction(reviewId: string, _s: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser("/dashboard");
  const text = String(fd.get(`resp-${reviewId}`) ?? "");
  const r = await respondToReview(prisma, reviewId, user.id, text);
  if (!r.ok) return { message: r.error, errors: { [`resp-${reviewId}`]: r.error }, values: values(fd) };
  revalidatePath(`/listing/${r.slug}`);
  revalidatePath("/dashboard");
  return { ok: true, message: "Response published." };
}
