import { createHash, createHmac } from "node:crypto";

/**
 * Cloudflare R2 through its S3-compatible API, signed with AWS Signature V4
 * (no SDK). Objects are served publicly from NEXT_PUBLIC_IMAGE_HOST (an R2
 * custom domain with Image Resizing), which lib/image-loader.ts resizes to
 * 96/192/384 px.
 *
 * Env: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, NEXT_PUBLIC_IMAGE_HOST.
 */
export const r2Configured = () => Boolean(process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY && process.env.R2_BUCKET && process.env.NEXT_PUBLIC_IMAGE_HOST);

const sha256 = (v: string | Uint8Array) => createHash("sha256").update(v).digest("hex");
const hmac = (key: string | Buffer, v: string) => createHmac("sha256", key).update(v).digest();
// RFC 3986 encoding per path segment, as SigV4 requires.
const encodePath = (p: string) => p.split("/").map((s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)).join("/");

export type SignInput = {
  method: string;
  url: string;
  headers: Record<string, string>;
  payloadHash: string;
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
  service: string;
  date: Date;
};

/** Returns the headers to send, including Authorization. Every header passed in is signed. */
export function signV4(i: SignInput) {
  const u = new URL(i.url);
  const amzDate = i.date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const day = amzDate.slice(0, 8);
  const headers: Record<string, string> = { ...i.headers, host: u.host, "x-amz-date": amzDate, "x-amz-content-sha256": i.payloadHash };
  const names = Object.keys(headers).map((k) => k.toLowerCase()).sort();
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v).trim().replace(/\s+/g, " ")]));
  const query = [...u.searchParams.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&");
  const canonical = [i.method, encodePath(decodeURIComponent(u.pathname)), query, names.map((n) => `${n}:${lower[n]}\n`).join(""), names.join(";"), i.payloadHash].join("\n");
  const scope = `${day}/${i.region}/${i.service}/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256(canonical)].join("\n");
  const key = hmac(hmac(hmac(hmac(`AWS4${i.secretAccessKey}`, day), i.region), i.service), "aws4_request");
  const signature = createHmac("sha256", key).update(toSign).digest("hex");
  return { ...headers, authorization: `AWS4-HMAC-SHA256 Credential=${i.accessKeyId}/${scope}, SignedHeaders=${names.join(";")}, Signature=${signature}` };
}

/** Upload a file to R2 and return its public URL. */
export async function putObject(key: string, body: Uint8Array, contentType: string, f: typeof fetch = fetch, now = new Date()) {
  if (!r2Configured()) throw new Error("Cloudflare R2 isn't configured (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, NEXT_PUBLIC_IMAGE_HOST).");
  const url = `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${process.env.R2_BUCKET}/${key}`;
  const headers = signV4({
    method: "PUT",
    url,
    headers: { "content-type": contentType, "cache-control": "public, max-age=31536000, immutable" },
    payloadHash: sha256(body),
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    region: "auto",
    service: "s3",
    date: now,
  });
  const res = await f(url, { method: "PUT", headers, body: Buffer.from(body) });
  if (!res.ok) throw new Error(`R2 upload failed: HTTP ${res.status} ${(await res.text().catch(() => "")).slice(0, 200)}`);
  return `${process.env.NEXT_PUBLIC_IMAGE_HOST!.replace(/\/$/, "")}/${key}`;
}

export const contentHash = (b: Uint8Array) => sha256(b).slice(0, 16);
