import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";
import { auth } from "@/auth";

const RANK: Record<Role, number> = { VISITOR: 0, OWNER: 1, EDITOR: 2, ADMIN: 3 };

/** Require a signed-in user with at least `min` role. Use in layouts, pages AND server actions. */
export async function requireRole(min: Role, callbackUrl = "/") {
  const session = await auth();
  if (!session?.user) redirect(`/signin?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  if (RANK[session.user.role] < RANK[min]) redirect("/?denied=1");
  return session.user;
}

export async function requireUser(callbackUrl = "/") {
  const session = await auth();
  if (!session?.user) redirect(`/signin?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  return session.user;
}

export function hasRole(role: Role, min: Role) {
  return RANK[role] >= RANK[min];
}
