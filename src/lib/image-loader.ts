/**
 * next/image custom loader. Originals live in Cloudflare R2 behind
 * NEXT_PUBLIC_IMAGE_HOST with Cloudflare Image Resizing enabled, so we request
 * /cdn-cgi/image/width=…,format=auto/<path>. Without a host configured
 * (local dev) the source URL is returned as-is.
 */
export default function cloudflareLoader({ src, width, quality }: { src: string; width: number; quality?: number }) {
  const host = process.env.NEXT_PUBLIC_IMAGE_HOST;
  // Files kept in the database (/media/…) are served as they are.
  if (!host || src.startsWith("data:") || src.startsWith("/media/")) return src;
  const path = src.startsWith(host) ? src.slice(host.length) : src;
  if (/^https?:/.test(path)) return src; // remote original not on our host
  return `${host}/cdn-cgi/image/width=${width},quality=${quality ?? 75},format=auto${path.startsWith("/") ? "" : "/"}${path}`;
}
