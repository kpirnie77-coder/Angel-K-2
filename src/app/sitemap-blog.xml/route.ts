import { blogEntries, urlset } from "@/lib/sitemap";

export const revalidate = 3600;
export async function GET() {
  return urlset(await blogEntries());
}
