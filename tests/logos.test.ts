/** Logos (spec §6): format/size/animation from bytes, SigV4 for R2, and the approve-then-store flow. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/db";
import { inspectImage, logoProblem } from "@/lib/images/inspect";
import { putObject, signV4 } from "@/lib/images/r2";
import { approveWebsiteLogo, checkLogoCandidates, removeLogo, storeLogo } from "@/lib/images/logo";
import { resetPoliteFetch } from "@/lib/enrich/http";

const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const chunk = (type: string, data: number[] = []) => [...be32(data.length), ...Buffer.from(type), ...data, 0, 0, 0, 0];
const png = (w: number, h: number, animated = false) =>
  new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...chunk("IHDR", [...be32(w), ...be32(h), 8, 6, 0, 0, 0]), ...(animated ? chunk("acTL", [0, 0, 0, 2, 0, 0, 0, 0]) : []), ...chunk("IDAT", [0]), ...chunk("IEND")]);
const jpeg = (w: number, h: number) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, ...Buffer.from("JFIF\0"), 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xc0, 0, 17, 8, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xd9]);
const frame = [0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 0x01, 0];
const gif = (w: number, h: number, frames: number) => new Uint8Array([...Buffer.from("GIF89a"), w & 255, w >> 8, h & 255, h >> 8, 0, 0, 0, ...Array.from({ length: frames }, () => frame).flat(), 0x3b]);
const webpX = (w: number, h: number, animated: boolean) => {
  const b = new Uint8Array(30);
  b.set(Buffer.from("RIFF"), 0);
  b.set(Buffer.from("WEBPVP8X"), 8);
  b[20] = animated ? 0x02 : 0;
  b[24] = (w - 1) & 255; b[25] = ((w - 1) >> 8) & 255;
  b[27] = (h - 1) & 255; b[28] = ((h - 1) >> 8) & 255;
  return b;
};

describe("image inspection", () => {
  it("reads real sizes and animation", () => {
    expect(inspectImage(png(400, 300))).toEqual({ type: "png", width: 400, height: 300, animated: false });
    expect(inspectImage(png(400, 300, true))?.animated).toBe(true);
    expect(inspectImage(jpeg(640, 480))).toEqual({ type: "jpeg", width: 640, height: 480, animated: false });
    expect(inspectImage(gif(300, 300, 1))?.animated).toBe(false);
    expect(inspectImage(gif(300, 300, 3))?.animated).toBe(true);
    expect(inspectImage(webpX(512, 256, false))).toEqual({ type: "webp", width: 512, height: 256, animated: false });
    expect(inspectImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
  });
  it("explains why a file can't be a logo", () => {
    expect(logoProblem(png(400, 400))).toBeNull();
    expect(logoProblem(png(180, 180))).toMatch(/Too small \(180×180\)/);
    expect(logoProblem(gif(300, 300, 2))).toMatch(/Animated/);
    expect(logoProblem(webpX(800, 800, true))).toMatch(/Animated/);
    expect(logoProblem(Buffer.from("<svg/>"))).toMatch(/SVG/);
  });
});

describe("R2 signing", () => {
  it("matches AWS's published SigV4 example (S3 GET Object)", () => {
    const h = signV4({ method: "GET", url: "https://examplebucket.s3.amazonaws.com/test.txt", headers: { range: "bytes=0-9" }, payloadHash: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", accessKeyId: "AKIAIOSFODNN7EXAMPLE", secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY", region: "us-east-1", service: "s3", date: new Date("2013-05-24T00:00:00Z") });
    expect(h.authorization).toBe("AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41");
  });
  it("uploads to the bucket and returns the public URL", async () => {
    for (const [k, v] of Object.entries({ R2_ACCOUNT_ID: "acct", R2_ACCESS_KEY_ID: "id", R2_SECRET_ACCESS_KEY: "secret", R2_BUCKET: "media", NEXT_PUBLIC_IMAGE_HOST: "https://img.idaholegal.org" })) vi.stubEnv(k, v);
    let seen: { url: string; init?: RequestInit } | null = null;
    const url = await putObject("logos/x/abc.png", png(300, 300), "image/png", (async (u: string, init?: RequestInit) => ((seen = { url: u, init }), new Response(""))) as typeof fetch);
    expect(url).toBe("https://img.idaholegal.org/logos/x/abc.png");
    expect(seen!.url).toBe("https://acct.r2.cloudflarestorage.com/media/logos/x/abc.png");
    const headers = seen!.init!.headers as Record<string, string>;
    expect(headers.authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=id\/\d{8}\/auto\/s3\/aws4_request, SignedHeaders=cache-control;content-type;host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/);
    vi.unstubAllEnvs();
  });
});

const TAG = `vitest-logo-${Date.now()}`;
describe("logo approval", () => {
  let orgId = "";
  beforeAll(async () => {
    const org = await prisma.organization.create({ data: { slug: `${TAG}-org`, name: `${TAG} Law`, entityType: "FIRM", city: "Boise", county: "Ada", status: "PUBLISHED", website: "https://firm.example" } });
    orgId = org.id;
    await prisma.sourceRecord.create({ data: { organizationId: orgId, sourceName: "Firm website", sourceType: "FIRM_WEBSITE", sourceUrl: "https://firm.example/", retrievedAt: new Date(), payload: { logoCandidates: [{ url: "https://firm.example/hero.jpg", from: "og:image" }, { url: "https://firm.example/logo.png", from: "schema.org logo" }, { url: "https://firm.example/icon.png", from: "apple-touch-icon" }, { url: "https://firm.example/blocked.png", from: "icon" }] } } });
  });
  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { entityId: orgId } });
    await prisma.organization.deleteMany({ where: { id: orgId } });
  });

  const files: Record<string, Uint8Array> = { "/logo.png": png(400, 400), "/icon.png": png(180, 180), "/hero.jpg": jpeg(1200, 630) };
  const fetcher = async (u: string) => {
    const path = new URL(u).pathname;
    if (path === "/robots.txt") return new Response("User-agent: *\nDisallow: /blocked.png\n");
    return files[path] ? new Response(Buffer.from(files[path])) : new Response("", { status: 404 });
  };

  it("checks candidates politely and only allows passing ones", async () => {
    resetPoliteFetch();
    const r = await checkLogoCandidates(prisma, orgId, { fetcher, minDelayMs: 0 });
    expect(r.checks.map((c) => [c.from, c.ok, c.problem?.split(/[;(]/)[0].trim() ?? null])).toEqual([
      ["schema.org logo", true, null],
      ["apple-touch-icon", false, "Too small"],
      ["icon", false, "Couldn't download it"],
      ["og:image", true, null],
    ]);
    expect(r.checks[2].problem).toMatch(/robots\.txt/);
    const notChecked = await approveWebsiteLogo(prisma, orgId, "https://firm.example/icon.png", "admin", { fetcher });
    expect(notChecked.ok).toBe(false);
  });

  it("stores an approved logo with its source and can remove it", async () => {
    const keys: string[] = [];
    const upload = async (key: string) => (keys.push(key), `https://img.example/${key}`);
    const r = await approveWebsiteLogo(prisma, orgId, "https://firm.example/logo.png", "admin", { fetcher, upload: upload as never });
    expect(r.ok).toBe(true);
    expect(keys[0]).toMatch(new RegExp(`^logos/${orgId}/[0-9a-f]{16}\\.png$`));
    const org = await prisma.organization.findUniqueOrThrow({ where: { id: orgId } });
    expect(org.logoUrl).toBe(`https://img.example/${keys[0]}`);
    expect(org.imageSourceUrl).toBe("https://firm.example/logo.png");
    expect(org.imageLicenseNote).toMatch(/own logo/);
    expect((await storeLogo(prisma, orgId, gif(300, 300, 2), { sourceUrl: null, licenseNote: "x", actorId: "admin" }, upload as never)).ok).toBe(false);
    await removeLogo(prisma, orgId, "admin");
    expect((await prisma.organization.findUniqueOrThrow({ where: { id: orgId } })).logoUrl).toBeNull();
  });
});
