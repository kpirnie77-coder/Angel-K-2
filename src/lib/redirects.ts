import { notFound, permanentRedirect } from "next/navigation";
import { prisma } from "@/lib/db";

/** Any slug change leaves a Redirect row; consult it before returning a 404. */
export async function redirectOrNotFound(path: string): Promise<never> {
  const r = await prisma.redirect.findUnique({ where: { fromPath: path } });
  if (r) permanentRedirect(r.toPath);
  notFound();
}

export function parsePage(raw: string | string[] | undefined) {
  const n = Number(Array.isArray(raw) ? raw[0] : raw);
  return Number.isInteger(n) && n > 1 ? n : 1;
}
