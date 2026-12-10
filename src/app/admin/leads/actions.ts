"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/authz";
import { audit } from "@/lib/audit";

export async function markMessageHandled(fd: FormData) {
  const user = await requireRole("EDITOR", "/admin/leads");
  const id = String(fd.get("messageId") ?? "");
  const reopen = fd.get("reopen") === "1";
  await prisma.contactMessage.update({ where: { id }, data: reopen ? { handledAt: null, handledById: null } : { handledAt: new Date(), handledById: user.id } });
  await audit({ actorId: user.id, action: reopen ? "contact.reopen" : "contact.handled", entityType: "ContactMessage", entityId: id });
  revalidatePath("/admin/leads");
  redirect(`/admin/leads?msg=${reopen ? "reopened" : "handled"}#messages-h`);
}
