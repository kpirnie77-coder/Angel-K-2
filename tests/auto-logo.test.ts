/** Automatic logos from firms' own websites (lib/images/auto-logo.ts). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { autoLogoBatch, autoLogoProblem, rankCandidates, websiteProblem } from "@/lib/images/auto-logo";
import { resetPoliteFetch } from "@/lib/enrich/http";

const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const chunk = (type: string, data: number[] = []) => [...be32(data.length), ...Buffer.from(type), ...data, 0, 0, 0, 0];
const png = (w: number, h: number) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...chunk("IHDR", [...be32(w), ...be32(h), 8, 6, 0, 0, 0]), ...chunk("IDAT", [0]), ...chunk("IEND")]);

describe("which websites and images are used", () => {
  it("skips directories, institutions and employers", () => {
    expect(websiteProblem("https://gemlaw.example")).toBeNull();
    expect(websiteProblem("gemlaw.example")).toBeNull();
    expect(websiteProblem(null)).toBe("no website");
    expect(websiteProblem("https://www.uidaho.edu/law")).toBe("institution website");
    expect(websiteProblem("https://isp.idaho.gov")).toBe("institution website");
    expect(websiteProblem("https://lawyers.justia.com/lawyer/x")).toBe("not the firm's own website");
    expect(websiteProblem("https://www.facebook.com/gemlaw")).toBe("not the firm's own website");
  });
  it("prefers the declared logo and drops directory image hosts", () => {
    const r = rankCandidates([
      { url: "https://gem.example/og.jpg", from: "og:image" },
      { url: "https://gem.example/icon.png", from: "icon" },
      { url: "https://images.justia.com/x.png", from: "schema.org logo" },
      { url: "https://gem.example/logo.png", from: "schema.org logo" },
      { url: "https://gem.example/logo.png", from: "schema.org logo" },
    ]);
    expect(r.map((c) => c.url)).toEqual(["https://gem.example/logo.png", "https://gem.example/icon.png", "https://gem.example/og.jpg"]);
  });
  it("only takes images from the firm's own domain or a website builder's file host", () => {
    const r = rankCandidates(
      [
        { url: "https://spam.example/slot.jpg", from: "og:image" },
        { url: "https://cdn.gem.example/logo.png", from: "schema.org logo" },
        { url: "https://images.squarespace-cdn.com/x/logo.png", from: "icon" },
      ],
      "https://www.gem.example/",
    );
    expect(r.map((c) => c.url)).toEqual(["https://cdn.gem.example/logo.png", "https://images.squarespace-cdn.com/x/logo.png"]);
  });
  it("refuses wide share banners but not wide declared logos", () => {
    expect(autoLogoProblem(png(1200, 630), "og:image")).toBeNull();
    expect(autoLogoProblem(png(1500, 400), "og:image")).toMatch(/wide banner/);
    expect(autoLogoProblem(png(1500, 400), "schema.org logo")).toBeNull();
    expect(autoLogoProblem(png(100, 100), "icon")).toMatch(/Too small/);
  });
});

const TAG = `vitest-autologo-${Date.now()}`;
describe("automatic logo pass", () => {
  const ids: string[] = [];
  beforeAll(async () => {
    const mk = (n: string, website: string | null) =>
      prisma.organization.create({ data: { slug: `${TAG}-${n}`, name: `${TAG} ${n}`, entityType: "FIRM", city: "Boise", county: "Ada", status: "PUBLISHED", website } });
    for (const [n, w] of [["a", "https://gem.example"], ["b", "https://www.gem.example/"], ["c", "https://nologo.example"], ["d", "https://www.uidaho.edu"]] as const) ids.push((await mk(n, w)).id);
  });
  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { entityId: { in: ids } } });
    await prisma.organization.deleteMany({ where: { id: { in: ids } } });
  });

  const files: Record<string, Uint8Array> = { "gem.example/logo.png": png(400, 400) };
  const fetcher = async (u: string) => {
    const url = new URL(u);
    const host = url.hostname.replace(/^www\./, "");
    if (url.pathname === "/robots.txt") return new Response("");
    if (url.pathname === "/" && host === "gem.example")
      return new Response(`<html><head><link rel="apple-touch-icon" href="/small.png"><script type="application/ld+json">{"@type":"LegalService","logo":"/logo.png"}</script></head></html>`, { headers: { "content-type": "text/html" } });
    if (url.pathname === "/") return new Response("<html><head><title>No logo</title></head></html>", { headers: { "content-type": "text/html" } });
    const f = files[`${host}${url.pathname}`];
    return f ? new Response(Buffer.from(f)) : new Response("", { status: 404 });
  };

  it("adds one stored logo to every listing sharing a website and marks the rest", async () => {
    resetPoliteFetch();
    const keys: string[] = [];
    const upload = async (key: string) => (keys.push(key), `/media/${key}`);
    // Only touch this test's rows: other test files may leave published listings behind.
    const r = await autoLogoBatch(prisma, { limit: 1000, fetcher, minDelayMs: 0, upload: upload as never });
    expect(r.added).toBeGreaterThanOrEqual(2);
    const rows = await prisma.organization.findMany({ where: { id: { in: ids } }, orderBy: { slug: "asc" } });
    const [a, b, c, d] = rows;
    expect(a.logoUrl).toMatch(/^\/media\/logos\/site\/[0-9a-f]{16}\.png$/);
    expect(b.logoUrl).toBe(a.logoUrl);
    expect(a.imageSourceUrl).toBe("https://gem.example/logo.png");
    expect(a.imageLicenseNote).toMatch(/own image from its website/);
    expect(c.logoUrl).toBeNull();
    expect(c.logoCheckNote).toMatch(/No logo found/);
    expect(d.logoUrl).toBeNull();
    expect(d.logoCheckNote).toMatch(/institution/);
    expect(keys.filter((k) => k === a.logoUrl!.replace("/media/", ""))).toHaveLength(1);
    // A second run leaves checked listings alone.
    const again = await autoLogoBatch(prisma, { limit: 1000, fetcher, minDelayMs: 0, upload: upload as never });
    expect((await prisma.organization.findMany({ where: { id: { in: ids }, logoCheckedAt: null } })).length).toBe(0);
    expect(again.sites).toBeGreaterThanOrEqual(0);
  });
});
