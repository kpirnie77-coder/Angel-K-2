"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { saveRedirect } from "@/lib/redirects";
import type { ActionState } from "@/components/action-form";

export async function addRedirect(_s: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireRole("EDITOR", "/admin/redirects");
  const values = { fromPath: String(fd.get("fromPath") ?? ""), toPath: String(fd.get("toPath") ?? "") };
  const r = await saveRedirect(prisma, values.fromPath, values.toPath);
  if (!r.ok) return { message: "Fix the highlighted field.", errors: { [r.field]: r.error }, values };
  await audit({ actorId: user.id, action: "redirect.save", entityType: "Redirect", entityId: r.from, after: { toPath: r.to } });
  revalidatePath("/admin/redirects");
  return { ok: true, message: `Saved: ${r.from} now goes to ${r.to}. It takes effect within a minute.` };
}

export async function deleteRedirect(fd: FormData) {
  const user = await requireRole("EDITOR", "/admin/redirects");
  const id = String(fd.get("id"));
  const r = await prisma.redirect.delete({ where: { id } });
  await audit({ actorId: user.id, action: "redirect.delete", entityType: "Redirect", entityId: r.fromPath, before: { toPath: r.toPath } });
  redirect(`/admin/redirects?msg=${encodeURIComponent(`Removed the redirect from ${r.fromPath}.`)}`);
}
