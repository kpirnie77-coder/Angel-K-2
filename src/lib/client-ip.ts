import { createHash } from "node:crypto";
import { headers } from "next/headers";

/** Salted hash of the visitor's IP, for rate limits only. The raw address is never stored. */
export async function requestIpHash() {
  const h = await headers();
  const ip = h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? "unknown";
  return createHash("sha256").update(`${process.env.AUTH_SECRET ?? ""}:${ip}`).digest("hex");
}
