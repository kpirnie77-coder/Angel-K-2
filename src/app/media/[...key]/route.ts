import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

const KEY = /^logos\/[a-z0-9/_-]+\.(png|jpg|gif|webp)$/i;

/** Serves logo files kept in the database (lib/images/store.ts). Keys contain a content hash, so files never change. */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const key = (await params).key.join("/");
  if (!KEY.test(key)) return new Response("Not found", { status: 404 });
  const img = await prisma.storedImage.findUnique({ where: { key }, select: { bytes: true, contentType: true } });
  if (!img) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  return new Response(new Uint8Array(img.bytes), {
    headers: {
      "content-type": img.contentType,
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
      "cross-origin-resource-policy": "same-site",
    },
  });
}
