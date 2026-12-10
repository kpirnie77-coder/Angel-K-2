import { createSign } from "node:crypto";

/**
 * Admin dashboard figures from Google (spec §12), read with a service account:
 * - GA4 Data API: sessions from the "Organic Search" channel, last 28 days.
 * - Search Console: pages that appeared in Google Search in the last 28 days.
 *   Google's API has no "indexed pages" count (the sitemap `indexed` field is
 *   deprecated and always empty), so we report this instead and label it so.
 *
 * Setup: create a service account, add its email as a Viewer on the GA4
 * property and as a (restricted) user on the Search Console property, then set
 * GOOGLE_SERVICE_ACCOUNT_JSON (the key file's JSON, raw or base64),
 * GA4_PROPERTY_ID (numeric) and SEARCH_CONSOLE_SITE (for example
 * "sc-domain:idaholegal.org").
 */
type ServiceAccount = { client_email: string; private_key: string; token_uri?: string };
type Fetcher = typeof fetch;

const SCOPES = "https://www.googleapis.com/auth/analytics.readonly https://www.googleapis.com/auth/webmasters.readonly";
const TOKEN_URI = "https://oauth2.googleapis.com/token";

export function serviceAccount(raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON): ServiceAccount | null {
  if (!raw) return null;
  try {
    const text = raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
    const sa = JSON.parse(text) as ServiceAccount;
    return sa.client_email && sa.private_key ? sa : null;
  } catch {
    return null;
  }
}

export const analyticsConfigured = () => Boolean(serviceAccount() && process.env.GA4_PROPERTY_ID);
export const searchConsoleConfigured = () => Boolean(serviceAccount() && process.env.SEARCH_CONSOLE_SITE);

const b64url = (v: string | Buffer) => Buffer.from(v).toString("base64url");

/** A signed JWT assertion for Google's OAuth token endpoint (RFC 7523). */
export function signAssertion(sa: ServiceAccount, now = new Date()) {
  const iat = Math.floor(now.getTime() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(JSON.stringify({ iss: sa.client_email, scope: SCOPES, aud: sa.token_uri ?? TOKEN_URI, iat, exp: iat + 3600 }));
  const signature = createSign("RSA-SHA256").update(`${header}.${claims}`).sign(sa.private_key);
  return `${header}.${claims}.${b64url(signature)}`;
}

let token: { value: string; expires: number } | null = null;

async function accessToken(f: Fetcher, now = new Date()) {
  if (token && token.expires - 60_000 > now.getTime()) return token.value;
  const sa = serviceAccount();
  if (!sa) throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON is missing or not valid JSON.");
  const res = await f(sa.token_uri ?? TOKEN_URI, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: signAssertion(sa, now) }),
  });
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error_description?: string; error?: string };
  if (!res.ok || !body.access_token) throw new Error(`Google sign-in failed: ${body.error_description ?? body.error ?? res.status}`);
  token = { value: body.access_token, expires: now.getTime() + (body.expires_in ?? 3600) * 1000 };
  return token.value;
}

export function resetGoogleToken() {
  token = null;
}

async function googleJson<T>(f: Fetcher, url: string, body: unknown): Promise<T> {
  const res = await f(url, { method: "POST", headers: { authorization: `Bearer ${await accessToken(f)}`, "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(json.error?.message ?? `Google API error ${res.status}`);
  return json;
}

const ymd = (d: Date) => d.toISOString().slice(0, 10);

/** Organic Search sessions for the 28 days ending yesterday. */
export async function organicSessions(f: Fetcher = fetch) {
  const property = process.env.GA4_PROPERTY_ID;
  const r = await googleJson<{ rows?: { metricValues?: { value?: string }[] }[] }>(f, `https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(property ?? "")}:runReport`, {
    dateRanges: [{ startDate: "28daysAgo", endDate: "yesterday" }],
    metrics: [{ name: "sessions" }],
    dimensionFilter: { filter: { fieldName: "sessionDefaultChannelGroup", stringFilter: { matchType: "EXACT", value: "Organic Search" } } },
  });
  return Number(r.rows?.[0]?.metricValues?.[0]?.value ?? 0);
}

/**
 * Pages with at least one Google Search impression in the last 28 days
 * (Search Console data lags about 2 days). Pages through results, capped at 100,000.
 */
export async function pagesInSearch(f: Fetcher = fetch, now = new Date()) {
  const site = process.env.SEARCH_CONSOLE_SITE ?? "";
  const end = new Date(now.getTime() - 2 * 864e5);
  const start = new Date(end.getTime() - 27 * 864e5);
  const pages = new Set<string>();
  const limit = 25_000;
  for (let startRow = 0; startRow < 100_000; startRow += limit) {
    const r = await googleJson<{ rows?: { keys?: string[] }[] }>(f, `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`, {
      startDate: ymd(start),
      endDate: ymd(end),
      dimensions: ["page"],
      type: "web",
      rowLimit: limit,
      startRow,
    });
    for (const row of r.rows ?? []) if (row.keys?.[0]) pages.add(row.keys[0]);
    if ((r.rows?.length ?? 0) < limit) break;
  }
  return pages.size;
}

export type Figure = { value: number | null; note: string };

/** One figure for the dashboard, never throwing: a failure becomes a readable note. */
export async function figure(configured: boolean, load: () => Promise<number>, setup: string, label: string): Promise<Figure> {
  if (!configured) return { value: null, note: `Not connected. ${setup}` };
  try {
    return { value: await load(), note: label };
  } catch (e) {
    return { value: null, note: `Couldn't load from Google: ${e instanceof Error ? e.message : String(e)}` };
  }
}
