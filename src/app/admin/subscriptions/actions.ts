"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/email";
import { decideReviewRefund, refundEarlyEnd } from "@/lib/refunds";
import { refundDeps } from "@/lib/stripe";

const deps = () => ({ ...refundDeps(), sendEmail: notify });

/** End a subscription now, cancel it in Stripe and refund the unused part of the period. */
export async function endWithRefund(fd: FormData) {
  const user = await requireRole("ADMIN", "/admin/subscriptions");
  const id = String(fd.get("subscriptionId") ?? "");
  if (fd.get("confirm") !== "on") redirect("/admin/subscriptions?msg=confirm");
  const sub = await prisma.subscription.findUniqueOrThrow({ where: { id } });
  let ok = true;
  try {
    const r = await refundEarlyEnd(prisma, deps(), sub);
    ok = r.status === "REFUNDED" || r.status === "UNPAID";
  } catch (e) {
    await audit({ actorId: user.id, action: "subscription.end_failed", entityType: "Subscription", entityId: id, after: { error: e instanceof Error ? e.message : String(e) } });
    redirect("/admin/subscriptions?msg=end-failed");
  }
  await audit({ actorId: user.id, action: "subscription.end_with_refund", entityType: "Subscription", entityId: id });
  revalidatePath("/admin/subscriptions");
  redirect(`/admin/subscriptions?msg=${ok ? "ended-refunded" : "refund-failed"}`);
}

/** Decide a refund flagged for review (downtime in a period with a late payment). */
export async function decideRefund(fd: FormData) {
  const user = await requireRole("ADMIN", "/admin/subscriptions");
  const id = String(fd.get("refundId") ?? "");
  const approve = fd.get("decision") === "approve";
  const r = await decideReviewRefund(prisma, deps(), id, approve, user.id);
  await audit({ actorId: user.id, action: approve ? "refund.approve" : "refund.decline", entityType: "BillingRefund", entityId: id, after: { status: r.status } });
  revalidatePath("/admin/subscriptions");
  redirect(`/admin/subscriptions?msg=${!approve ? "declined" : r.status === "REFUNDED" || r.status === "UNPAID" ? "refunded" : "refund-failed"}#refunds-h`);
}
