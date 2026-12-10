import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";

/**
 * 1. Admin-managed redirects (Admin → Redirects), from a map refreshed at most
 *    once a minute per instance.
 * 2. A `geo` cookie with the visitor's country (from Vercel's header) so the
 *    cookie banner knows whether to ask first. Nothing else uses it.
 */
type Map = Record<string, [string, number]>;
let cache: { at: number; map: Map } | null = null;

async function redirects(): Promise<Map> {
  if (cache && Date.now() - cache.at < 60_000) return cache.map;
  try {
    const rows = await prisma.redirect.findMany({ select: { fromPath: true, toPath: true, statusCode: true } });
    cache = { at: Date.now(), map: Object.fromEntries(rows.map((r) => [r.fromPath, [r.toPath, r.statusCode]])) };
  } catch {
    // keep serving with the last map we had
  }
  return cache?.map ?? {};
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const hit = (await redirects())[pathname.replace(/\/+$/, "") || "/"];
  if (hit) {
    const url = new URL(hit[0], req.nextUrl.origin);
    if (url.pathname !== pathname) return NextResponse.redirect(url, hit[1] === 302 ? 302 : 301);
  }
  const res = NextResponse.next();
  const country = req.headers.get("x-vercel-ip-country");
  if (country && /^[A-Z]{2}$/.test(country) && req.cookies.get("geo")?.value !== country) {
    res.cookies.set("geo", country, { path: "/", sameSite: "lax", secure: true, maxAge: 60 * 60 * 24 });
  }
  return res;
}

export const config = {
  runtime: "nodejs",
  matcher: ["/((?!_next/|api/|admin|favicon|.*\\.(?:xml|txt|png|jpg|jpeg|svg|ico|webp|avif|css|js)$).*)"],
};
