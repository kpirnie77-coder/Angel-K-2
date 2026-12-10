"use server";

import { z } from "zod";
import type { ActionState } from "@/components/action-form";
import { prisma } from "@/lib/db";
import { notify } from "@/lib/email";
import { renderEmail } from "@/lib/email-layout";
import { requestIpHash } from "@/lib/client-ip";
import { VERIFY_DAYS, createPrivacyRequest, verifyPrivacyRequest } from "@/lib/privacy";
import { siteUrl } from "@/lib/utils";

const Input = z.object({
  kind: z.enum(["DELETE", "ACCESS"], { message: "Choose what you'd like us to do." }),
  email: z.string().trim().toLowerCase().email("Enter an email address like name@example.com.").max(254),
  details: z.string().trim().max(2000, "Keep this under 2,000 characters.").optional(),
});
const FIELD: Record<string, string> = { kind: "pr-kind-DELETE", email: "pr-email", details: "pr-details" };
const values = (fd: FormData) => ({ "pr-email": String(fd.get("pr-email") ?? ""), "pr-details": String(fd.get("pr-details") ?? ""), "pr-kind": String(fd.get("pr-kind") ?? "") });
const fmtDate = (d: Date) => d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "America/Boise" });

export async function submitPrivacyRequest(_s: ActionState, fd: FormData): Promise<ActionState> {
  const sent = "Thanks. We've emailed you a link to confirm the request comes from you. Open it and press Confirm; we start work once it's confirmed.";
  if (String(fd.get("website") ?? "")) return { ok: true, message: sent };
  const parsed = Input.safeParse({ kind: fd.get("pr-kind") ?? undefined, email: fd.get("pr-email"), details: fd.get("pr-details") || undefined });
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[FIELD[String(i.path[0])]] ??= i.message;
    return { message: "Fix the highlighted fields.", errors, values: values(fd) };
  }
  const r = await createPrivacyRequest(prisma, { ...parsed.data, ipHash: await requestIpHash() });
  if (!r.ok) return { message: "Several requests have come from this connection today. Please try again tomorrow, or use the contact page.", values: values(fd) };
  const url = siteUrl(`/privacy?request=verify&token=${encodeURIComponent(r.token)}`);
  const what = parsed.data.kind === "DELETE" ? "delete the information we hold about you" : "send you a copy of the information we hold about you";
  const subject = "Confirm your privacy request to IdahoLegal.org";
  await notify({
    to: parsed.data.email,
    subject,
    text: `We received a request to ${what}.\n\nTo confirm it comes from you, open this link and press Confirm within ${VERIFY_DAYS} days:\n${url}\n\nIf you didn't ask for this, ignore this email and nothing will happen.`,
    html: renderEmail({
      subject,
      bodyHtml: `<p style="margin:0 0 16px;">We received a request to ${what}.</p><p style="margin:0 0 16px;">To confirm it comes from you, open the link and press <strong>Confirm</strong> within ${VERIFY_DAYS} days.</p>`,
      action: { label: "Confirm my request", url },
      reason: "You're getting this email because someone entered this address in the privacy request form on IdahoLegal.org. If it wasn't you, ignore it: nothing happens unless the request is confirmed.",
    }),
  });
  return { ok: true, message: sent };
}

export async function verifyPrivacyAction(token: string): Promise<ActionState> {
  const r = await verifyPrivacyRequest(prisma, token);
  if (r.status === "invalid") return { message: "That link isn't valid. It may have been used already. If you still need help, send the form again." };
  if (r.status === "expired") return { message: `That link has expired (links last ${VERIFY_DAYS} days). Please send the form again.` };
  const due = fmtDate(r.request.dueAt);
  const kind = r.request.kind === "DELETE" ? "delete your information" : "send a copy of your information";
  const staff = [...new Set([...(process.env.ADMIN_EMAILS ?? "").split(","), process.env.CONTACT_EMAIL ?? ""].map((e) => e.trim()).filter(Boolean))];
  for (const to of staff) {
    await notify({ to, subject: `Privacy request: ${r.request.kind === "DELETE" ? "delete" : "copy"} (due ${due})`, text: `A confirmed privacy request is waiting. It must be completed by ${due}.\n\nOpen it: ${siteUrl(`/admin/privacy/${r.request.id}`)}` });
  }
  return { ok: true, message: `Confirmed. We'll ${kind} and email you when it's done, by ${due} at the latest.` };
}
