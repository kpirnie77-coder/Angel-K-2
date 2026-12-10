/** Admin KPIs from Google: JWT assertion, token exchange, GA4 and Search Console parsing, failure notes. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { createVerify, generateKeyPairSync } from "node:crypto";
import { figure, organicSessions, pagesInSearch, resetGoogleToken, serviceAccount, signAssertion } from "@/lib/google-reporting";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const sa = { client_email: "reporter@test.iam.gserviceaccount.com", private_key: privateKey.export({ type: "pkcs8", format: "pem" }).toString() };

afterEach(() => {
  vi.unstubAllEnvs();
  resetGoogleToken();
});

describe("google reporting", () => {
  it("parses raw or base64 key files", () => {
    expect(serviceAccount(JSON.stringify(sa))?.client_email).toBe(sa.client_email);
    expect(serviceAccount(Buffer.from(JSON.stringify(sa)).toString("base64"))?.client_email).toBe(sa.client_email);
    expect(serviceAccount("not json")).toBeNull();
  });

  it("signs a verifiable RS256 assertion with read-only scopes", () => {
    const jwt = signAssertion(sa, new Date("2027-01-01T00:00:00Z"));
    const [h, c, sig] = jwt.split(".");
    expect(createVerify("RSA-SHA256").update(`${h}.${c}`).verify(publicKey, Buffer.from(sig, "base64url"))).toBe(true);
    const claims = JSON.parse(Buffer.from(c, "base64url").toString());
    expect(claims).toMatchObject({ iss: sa.client_email, aud: "https://oauth2.googleapis.com/token", exp: claims.iat + 3600 });
    expect(claims.scope).toContain("analytics.readonly");
    expect(claims.scope).toContain("webmasters.readonly");
  });

  it("reads organic sessions and counts pages across result pages", async () => {
    vi.stubEnv("GOOGLE_SERVICE_ACCOUNT_JSON", JSON.stringify(sa));
    vi.stubEnv("GA4_PROPERTY_ID", "123");
    vi.stubEnv("SEARCH_CONSOLE_SITE", "sc-domain:idaholegal.org");
    const seen: string[] = [];
    const f = (async (url: string, init?: RequestInit) => {
      seen.push(String(url));
      if (String(url).includes("oauth2")) return Response.json({ access_token: "tok", expires_in: 3600 });
      expect((init?.headers as Record<string, string>).authorization).toBe("Bearer tok");
      if (String(url).includes("analyticsdata")) {
        expect(JSON.parse(String(init?.body)).dimensionFilter.filter.stringFilter.value).toBe("Organic Search");
        return Response.json({ rows: [{ metricValues: [{ value: "4321" }] }] });
      }
      const { startRow } = JSON.parse(String(init?.body));
      const n = startRow === 0 ? 25_000 : 10;
      return Response.json({ rows: Array.from({ length: n }, (_, i) => ({ keys: [`https://idaholegal.org/p/${startRow + i}`] })) });
    }) as typeof fetch;
    expect(await organicSessions(f)).toBe(4321);
    expect(seen[1]).toContain("/properties/123:runReport");
    expect(await pagesInSearch(f)).toBe(25_010);
    expect(seen.filter((u) => u.includes("oauth2"))).toHaveLength(1); // token reused
    expect(seen.at(-1)).toContain(encodeURIComponent("sc-domain:idaholegal.org"));
  });

  it("turns failures into readable notes", async () => {
    expect(await figure(false, async () => 1, "Set it up.", "x")).toEqual({ value: null, note: "Not connected. Set it up." });
    const r = await figure(true, async () => { throw new Error("User does not have sufficient permissions"); }, "", "x");
    expect(r.value).toBeNull();
    expect(r.note).toMatch(/sufficient permissions/);
  });
});
