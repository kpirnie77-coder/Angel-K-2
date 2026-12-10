"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/email";
import { moderateReview, REJECT_REASONS } from "@/lib/reviews";

const SITE = () => process.env.NEXT_PUBLIC_SITE_URL ?? "https://idaholegal.org";

/** Approve or reject a verified review. Text is never edited; a rejection records one of the published reasons. */
export async function decideReview(fd: FormData) {
  const user = await requireRole("EDITOR", "/admin/reviews");
  const id = String(fd.get("reviewId") ?? "");
  const decision = fd.get("decision") === "approve" ? "approve" : "reject";
  const reason = String(fd.get("reason") ?? "");
  if (decision === "reject" && !(REJECT_REASONS as readonly string[]).includes(reason)) redirect("/admin/reviews?msg=need-reason");
  const current = await prisma.review.findUnique({ where: { id }, select: { moderationStatus: true, verifiedAt: true } });
  if (!current || current.moderationStatus !== "PENDING") redirect("/admin/reviews?msg=done");
  if (decision === "approve" && !current.verifiedAt) redirect("/admin/reviews?msg=unverified");
  const r = await moderateReview(prisma, id, user.id, decision, decision === "reject" ? reason : null);
  await audit({ actorId: user.id, action: `review.${decision}`, entityType: "Review", entityId: id, after: { organizationId: r.organizationId, reason: decision === "reject" ? reason : undefined } });
  if (decision === "approve") {
    revalidatePath(`/listing/${r.organization.slug}`);
    const owner = r.organization.claimedBy?.email;
    if (owner) await notify({ to: owner, subject: `New review of ${r.organization.name}`, text: `A new visitor review of ${r.organization.name} is now published on IdahoLegal.org.\n\nYou can post one public response from your dashboard: ${SITE()}/dashboard\n\nRead it here: ${SITE()}/listing/${r.organization.slug}#reviews` });
  }
  if (r.authorEmail) {
    await notify(
      decision === "approve"
        ? { to: r.authorEmail, subject: "Your review is published", text: `Thanks for your review of ${r.organization.name}. It's now published: ${SITE()}/listing/${r.organization.slug}#reviews` }
        : { to: r.authorEmail, subject: "About your review", text: `We couldn't publish your review of ${r.organization.name}. Reason: ${reason}.\n\nOur review policy: ${SITE()}/editorial-policy#reviews` },
    );
  }
  revalidatePath("/admin/reviews");
  redirect(`/admin/reviews?msg=${decision === "approve" ? "approved" : "rejected"}`);
}

/** Take down a published review (for example after a valid complaint). Recorded in the audit log. */
export async function unpublishReview(fd: FormData) {
  const user = await requireRole("EDITOR", "/admin/reviews");
  const id = String(fd.get("reviewId") ?? "");
  const reason = String(fd.get("reason") ?? "");
  if (!(REJECT_REASONS as readonly string[]).includes(reason)) redirect("/admin/reviews?msg=need-reason");
  const r = await moderateReview(prisma, id, user.id, "reject", reason);
  await audit({ actorId: user.id, action: "review.unpublish", entityType: "Review", entityId: id, after: { organizationId: r.organizationId, reason } });
  revalidatePath(`/listing/${r.organization.slug}`);
  revalidatePath("/admin/reviews");
  redirect("/admin/reviews?msg=unpublished");
}
