"use server";

import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/authz";
import { audit } from "@/lib/audit";

const ROLES: Role[] = ["VISITOR", "OWNER", "EDITOR", "ADMIN"];

export async function setUserRole(fd: FormData) {
  const me = await requireRole("ADMIN", "/admin/settings");
  const userId = String(fd.get("userId"));
  const role = String(fd.get("role")) as Role;
  if (!ROLES.includes(role)) redirect("/admin/settings?msg=Unknown%20role.#people-h");
  if (userId === me.id && role !== "ADMIN") redirect(`/admin/settings?msg=${encodeURIComponent("You can't remove your own admin access. Ask another admin.")}#people-h`);
  const before = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  // Owners keep OWNER while they have a claimed listing; editors/admins outrank it anyway.
  const u = await prisma.user.update({ where: { id: userId }, data: { role } });
  await audit({ actorId: me.id, action: "user.role", entityType: "User", entityId: userId, before: { role: before.role }, after: { role } });
  redirect(`/admin/settings?msg=${encodeURIComponent(`${u.email ?? "User"} is now ${role.toLowerCase()}.`)}#people-h`);
}

export async function setRoleByEmail(fd: FormData) {
  const me = await requireRole("ADMIN", "/admin/settings");
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const u = email ? await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } } }) : null;
  if (!u) redirect(`/admin/settings?msg=${encodeURIComponent(`No account for ${email || "that address"} yet. Ask them to sign in once, then try again.`)}#people-h`);
  if (u.role === "ADMIN" || u.role === "EDITOR") redirect(`/admin/settings?msg=${encodeURIComponent(`${email} is already ${u.role === "ADMIN" ? "an admin" : "an editor"}.`)}#people-h`);
  await prisma.user.update({ where: { id: u.id }, data: { role: "EDITOR" } });
  await audit({ actorId: me.id, action: "user.role", entityType: "User", entityId: u.id, before: { role: u.role }, after: { role: "EDITOR" } });
  redirect(`/admin/settings?msg=${encodeURIComponent(`${email} is now an editor.`)}#people-h`);
}
