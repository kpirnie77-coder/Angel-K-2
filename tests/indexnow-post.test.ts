import { describe, expect, it } from "vitest";
import { INDEXNOW_ENDPOINTS, postIndexNow } from "@/lib/indexnow-post";

const payload = { host: "idaholegal.org", key: "k", keyLocation: "https://idaholegal.org/k.txt", urlList: ["https://idaholegal.org/"] };
const fake = (statuses: (number | Error)[]) => {
  const seen: string[] = [];
  const fetcher = async (url: string) => {
    seen.push(url);
    const s = statuses[seen.length - 1];
    if (s instanceof Error) throw s;
    return new Response(s === 429 ? '{"errorCode":"TooManyRequests"}' : null, { status: s });
  };
  return { seen, fetcher };
};

describe("postIndexNow", () => {
  it("stops at the first endpoint that accepts", async () => {
    const { seen, fetcher } = fake([202]);
    expect(await postIndexNow(payload, fetcher)).toEqual({ ok: true, endpoint: INDEXNOW_ENDPOINTS[0], problems: [] });
    expect(seen).toEqual([INDEXNOW_ENDPOINTS[0]]);
  });

  it("falls back to the next endpoint on 429, 5xx and network errors", async () => {
    const { seen, fetcher } = fake([429, new Error("timeout"), 200]);
    const r = await postIndexNow(payload, fetcher);
    expect(r.ok).toBe(true);
    expect(r.endpoint).toBe(INDEXNOW_ENDPOINTS[2]);
    expect(seen).toEqual(INDEXNOW_ENDPOINTS.slice(0, 3));
    expect(r.problems[0]).toContain("429");
  });

  it("does not retry elsewhere when the key or URLs are refused", async () => {
    const { seen, fetcher } = fake([403]);
    const r = await postIndexNow(payload, fetcher);
    expect(r.ok).toBe(false);
    expect(seen).toHaveLength(1);
  });
});
