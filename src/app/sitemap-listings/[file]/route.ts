import { listingChunk, urlset } from "@/lib/sitemap";

export const revalidate = 3600;
export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const m = /^(\d+)\.xml$/.exec((await params).file);
  if (!m || Number(m[1]) < 1) return new Response("Not found", { status: 404 });
  const entries = await listingChunk(Number(m[1]));
  if (!entries.length && Number(m[1]) > 1) return new Response("Not found", { status: 404 });
  return urlset(entries);
}
