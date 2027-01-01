import { llmsFullTxt } from "@/lib/llms";

export const revalidate = 3600;

/** Full text of the site's guides and articles for AI agents (see /llms.txt). */
export async function GET() {
  return new Response(await llmsFullTxt(), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
