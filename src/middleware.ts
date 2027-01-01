import { NextResponse, type NextRequest } from "next/server";

/**
 * 1. Admin-managed redirects (Admin → Redirects), from a map refreshed at most
 *    once a minute per instance. The map comes from /api/redirect-map because the middleware
 *    runs on the edge runtime (the only kind Cloudflare Workers fully support) and can't use
 *    the database directly.
 * 2. A `geo` cookie with the visitor's country (from Cloudflare's or Vercel's header) so the
 *    cookie banner knows whether to ask first. Nothing else uses it.
 */
type Map = Record<string, [string, number]>;
let cache: { at: number; map: Map } | null = null;

type SelfFetcher = { fetch: (request: Request) => Promise<Response> };

/**
 * On Cloudflare, call the app itself through its service binding (read from the context that
 * @opennextjs/cloudflare puts on globalThis; importing that package here would pull Node modules
 * into the edge bundle). Elsewhere, over the network.
 */
async function selfFetch(url: URL): Promise<Response> {
  const context = (globalThis as Record<symbol, { env?: { WORKER_SELF_REFERENCE?: SelfFetcher } } | undefined>)[
    Symbol.for("__cloudflare-context__")
  ];
  const self = context?.env?.WORKER_SELF_REFERENCE;
  if (self) return self.fetch(new Request(url));
  return fetch(url, { cache: "no-store" });
}

async function redirects(origin: string): Promise<Map> {
  if (cache && Date.now() - cache.at < 60_000) return cache.map;
  try {
    const res = await selfFetch(new URL("/api/redirect-map", origin));
    if (res.ok) cache = { at: Date.now(), map: (await res.json()) as Map };
    else if (cache) cache.at = Date.now();
  } catch {
    // keep serving with the last map we had
    if (cache) cache.at = Date.now();
  }
  return cache?.map ?? {};
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const hit = (await redirects(req.nextUrl.origin))[pathname.replace(/\/+$/, "") || "/"];
  if (hit) {
    const url = new URL(hit[0], req.nextUrl.origin);
    if (url.pathname !== pathname) return NextResponse.redirect(url, hit[1] === 302 ? 302 : 301);
  }
  const res = NextResponse.next();
  const country = req.headers.get("cf-ipcountry") ?? req.headers.get("x-vercel-ip-country");
  if (country && /^[A-Z]{2}$/.test(country) && req.cookies.get("geo")?.value !== country) {
    res.cookies.set("geo", country, { path: "/", sameSite: "lax", secure: true, maxAge: 60 * 60 * 24 });
  }
  return res;
}

export const config = {
  matcher: ["/((?!_next/|api/|admin|favicon|.*\\.(?:xml|txt|json|csv|png|jpg|jpeg|svg|ico|webp|avif|css|js)$).*)"],
};
