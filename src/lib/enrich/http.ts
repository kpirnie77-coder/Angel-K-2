import { USER_AGENT, isAllowed, parseRobots } from "./robots";

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

const MAX_BYTES = 1_500_000;
const robotsCache = new Map<string, Promise<ReturnType<typeof parseRobots> | "blocked">>();
const lastHit = new Map<string, number>();

/**
 * Polite fetch for third-party websites: identifies itself, obeys robots.txt (a missing
 * robots.txt allows; a 401/403 on it disallows the whole site), waits between requests to one
 * host (at least 1 s, or the site's Crawl-delay), times out, and refuses huge bodies.
 * With `binary`, the body comes back as `bytes` (for images).
 */
export async function politeFetch(url: string, opts: { fetcher?: Fetcher; minDelayMs?: number; accept?: string; binary?: boolean } = {}) {
  const f = opts.fetcher ?? fetch;
  const u = new URL(url);
  if (u.protocol !== "https:" && u.protocol !== "http:") return { ok: false as const, reason: "unsupported URL" };
  const origin = u.origin;
  if (!robotsCache.has(origin)) {
    robotsCache.set(
      origin,
      (async () => {
        try {
          const r = await f(`${origin}/robots.txt`, { headers: { "user-agent": USER_AGENT }, redirect: "follow", signal: AbortSignal.timeout(10_000) });
          if (r.status === 401 || r.status === 403) return "blocked" as const;
          if (!r.ok) return parseRobots("");
          return parseRobots(await r.text());
        } catch {
          return "blocked" as const; // can't read robots.txt → don't crawl
        }
      })(),
    );
  }
  const robots = await robotsCache.get(origin)!;
  if (robots === "blocked" || !isAllowed(robots, u.pathname + u.search)) return { ok: false as const, reason: "disallowed by robots.txt" };

  const wait = Math.max(opts.minDelayMs ?? 1000, (robots.crawlDelay ?? 0) * 1000) - (Date.now() - (lastHit.get(u.host) ?? 0));
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastHit.set(u.host, Date.now());

  try {
    const res = await f(url, { headers: { "user-agent": USER_AGENT, accept: opts.accept ?? "text/html,application/xhtml+xml" }, redirect: "follow", signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return { ok: false as const, reason: `HTTP ${res.status}` };
    const len = Number(res.headers.get("content-length") ?? 0);
    if (len > MAX_BYTES) return { ok: false as const, reason: "page too large" };
    const contentType = res.headers.get("content-type") ?? "";
    if (opts.binary) {
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.length > MAX_BYTES) return { ok: false as const, reason: "file too large" };
      return { ok: true as const, finalUrl: res.url || url, text: "", bytes, contentType };
    }
    const text = (await res.text()).slice(0, MAX_BYTES);
    return { ok: true as const, finalUrl: res.url || url, text, bytes: undefined, contentType };
  } catch (e) {
    return { ok: false as const, reason: (e as Error).name === "TimeoutError" ? "timed out" : (e as Error).message };
  }
}

/** Test hook. */
export function resetPoliteFetch() {
  robotsCache.clear();
  lastHit.clear();
}
