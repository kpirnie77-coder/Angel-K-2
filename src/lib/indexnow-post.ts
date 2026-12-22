type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

/**
 * IndexNow endpoints, tried in order. Any participating engine shares submissions with the others,
 * so a fallback reaches the same engines. On Dec 22, 2026 api.indexnow.org and www.bing.com both
 * answered the Worker 429 TooManyRequests and yandex.com answered 520, so the smaller engines follow.
 */
export const INDEXNOW_ENDPOINTS = [
  "https://api.indexnow.org/indexnow",
  "https://www.bing.com/indexnow",
  "https://yandex.com/indexnow",
  "https://search.seznam.cz/indexnow",
  "https://searchadvisor.naver.com/indexnow",
  "https://indexnow.yep.com/indexnow",
];

export type IndexNowPayload = { host: string; key: string; keyLocation: string; urlList: string[] };
export type IndexNowResult = { ok: boolean; endpoint?: string; problems: string[] };

/**
 * POSTs one IndexNow submission. Moves to the next endpoint on 429, a 5xx or a network error; stops on
 * any other refusal (400, 403, 422), because the next engine would refuse the same key or URLs.
 */
export async function postIndexNow(payload: IndexNowPayload, fetcher: Fetcher = fetch, timeoutMs = 20_000): Promise<IndexNowResult> {
  const problems: string[] = [];
  for (const endpoint of INDEXNOW_ENDPOINTS) {
    let r: Response;
    try {
      r = await fetcher(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json; charset=utf-8" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (e) {
      problems.push(`${endpoint}: ${(e as Error).message}`);
      continue;
    }
    if (r.ok || r.status === 202) return { ok: true, endpoint, problems };
    const body = (await r.text().catch(() => "")).slice(0, 200);
    problems.push(`${endpoint}: ${r.status} ${body}`.trim());
    if (r.status !== 429 && r.status < 500) break;
  }
  return { ok: false, problems };
}
