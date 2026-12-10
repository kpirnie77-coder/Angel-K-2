"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/email";
import { closePrivacyRequest, describeData, erasePersonalData, findPersonalData } from "@/lib/privacy";

const back = (id: string, msg: string): never => redirect(`/admin/privacy/${id}?msg=${encodeURIComponent(msg)}`);

export async function eraseRequest(fd: FormData) {
  const user = await requireRole("EDITOR", "/admin/privacy");
  const id = String(fd.get("requestId") ?? "");
  if (fd.get("confirm") !== "on") back(id, "needs-confirm");
  const r = await erasePersonalData(prisma, id, user.id);
  if (!r.ok) back(id, `error:${r.error}`);
  if (r.ok) {
    await audit({ actorId: user.id, action: "privacy.erase", entityType: "PrivacyRequest", entityId: id, after: r.counts });
    await notify({
      to: r.email,
      subject: "Your information has been deleted from IdahoLegal.org",
      text: `As you asked, we've deleted the information we held about this address: messages, reviews, account and newsletter subscription, as applicable.\n\nWe keep only a one-way scrambled record that the request was completed. If you're also listed in the directory, use "Remove this listing" on the listing to remove it.`,
    });
  }
  revalidatePath("/admin/privacy");
  back(id, "erased");
}

export async function sendCopy(fd: FormData) {
  const user = await requireRole("EDITOR", "/admin/privacy");
  const id = String(fd.get("requestId") ?? "");
  const req = await prisma.privacyRequest.findUniqueOrThrow({ where: { id } });
  if (req.status !== "OPEN" || !req.email) back(id, "error:This request isn't open.");
  const email = req.email!;
  const text = describeData(email, await findPersonalData(prisma, email));
  await notify({ to: email, subject: "A copy of your information from IdahoLegal.org", text });
  await closePrivacyRequest(prisma, id, user.id, "DONE", "Copy of the data sent by email.");
  await audit({ actorId: user.id, action: "privacy.copy_sent", entityType: "PrivacyRequest", entityId: id });
  revalidatePath("/admin/privacy");
  back(id, "copied");
}

export async function declineRequest(fd: FormData) {
  const user = await requireRole("EDITOR", "/admin/privacy");
  const id = String(fd.get("requestId") ?? "");
  const reason = String(fd.get("reason") ?? "").trim();
  if (reason.length < 10) back(id, "needs-reason");
  const req = await prisma.privacyRequest.findUniqueOrThrow({ where: { id } });
  if (req.status !== "OPEN" || !req.email) back(id, "error:This request isn't open.");
  await notify({ to: req.email!, subject: "About your privacy request to IdahoLegal.org", text: `We couldn't complete your request:\n\n${reason}\n\nIf you have questions, reply through our contact page.` });
  await closePrivacyRequest(prisma, id, user.id, "DECLINED", `Declined: ${reason}`);
  await audit({ actorId: user.id, action: "privacy.decline", entityType: "PrivacyRequest", entityId: id, after: { reason } });
  revalidatePath("/admin/privacy");
  back(id, "declined");
}
