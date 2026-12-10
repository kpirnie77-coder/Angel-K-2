import { practiceAreaHubs, urlset } from "@/lib/sitemap";

export const revalidate = 3600;
export async function GET() {
  return urlset(await practiceAreaHubs());
}
