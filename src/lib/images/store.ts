import { prisma } from "@/lib/db";
import { inspectImage } from "./inspect";
import { putObject, r2Configured } from "./r2";

/** Path prefix for images kept in the database (see StoredImage and app/media). */
export const MEDIA_PREFIX = "/media/";

/**
 * Save an image and return the URL to show it at. Uses Cloudflare R2 when it's configured;
 * otherwise the file goes into the StoredImage table and is served from /media/<key>
 * with a year-long cache, so logos work without any extra Cloudflare product.
 */
export async function storeImage(key: string, body: Uint8Array, contentType: string): Promise<string> {
  if (r2Configured()) return putObject(key, body, contentType);
  const info = inspectImage(body);
  const data = { bytes: Buffer.from(body), contentType, width: info?.width ?? 0, height: info?.height ?? 0 };
  await prisma.storedImage.upsert({ where: { key }, create: { key, ...data }, update: data });
  return `${MEDIA_PREFIX}${key}`;
}
