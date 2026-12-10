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

/** A site path: starts with one "/", no scheme, host, query or fragment. Trailing slashes dropped. */
export function normalizePath(raw: string) {
  let p = raw.trim();
  try {
    if (/^https?:\/\//i.test(p)) {
      const u = new URL(p);
      const site = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://idaholegal.org");
      if (u.hostname.replace(/^www\./, "") !== site.hostname.replace(/^www\./, "")) return null;
      p = u.pathname;
    }
  } catch {
    return null;
  }
  if (!p.startsWith("/") || p.startsWith("//") || /[?#\s]/.test(p)) return null;
  return p.replace(/\/+$/, "") || "/";
}

const PROTECTED = /^\/(admin|api|_next|signin|dashboard)(\/|$)/;

/**
 * Add or change a redirect without creating chains or loops: anything that
 * pointed at `from` now points straight at the final target.
 */
export async function saveRedirect(db: Pick<typeof prisma, "redirect">, fromRaw: string, toRaw: string) {
  const from = normalizePath(fromRaw);
  const to = normalizePath(toRaw);
  if (!from) return { ok: false as const, field: "fromPath", error: "Enter a path on this site that starts with /, like /old-page." };
  if (!to) return { ok: false as const, field: "toPath", error: "Enter a path on this site that starts with /, like /new-page." };
  if (from === "/" || PROTECTED.test(from)) return { ok: false as const, field: "fromPath", error: "That path can't be redirected." };
  // Follow an existing chain from the target to its end.
  let final = to;
  for (let i = 0; i < 10; i++) {
    const next = await db.redirect.findUnique({ where: { fromPath: final } });
    if (!next) break;
    final = next.toPath;
  }
  if (final === from) return { ok: false as const, field: "toPath", error: "That would send visitors in a loop back to the old path." };
  await db.redirect.upsert({ where: { fromPath: from }, create: { fromPath: from, toPath: final }, update: { toPath: final } });
  await db.redirect.updateMany({ where: { toPath: from }, data: { toPath: final } });
  return { ok: true as const, from, to: final };
}
