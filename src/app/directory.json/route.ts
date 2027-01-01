import { directoryRows } from "@/lib/directory-export";
import { siteUrl } from "@/lib/utils";
import { LISTING_DISCLAIMER } from "@/data/disclaimers";

export const revalidate = 3600;

/** Every indexable listing as JSON (see lib/directory-export.ts for what's included and why). */
export async function GET() {
  const rows = await directoryRows();
  const body = {
    name: "IdahoLegal.org directory",
    description: "Idaho attorneys, law firms and legal service providers listed on IdahoLegal.org. Contact details, sources and disclaimers are on each listing page.",
    url: siteUrl("/directory.json"),
    csv: siteUrl("/directory.csv"),
    disclaimer: LISTING_DISCLAIMER,
    generated: new Date().toISOString(),
    count: rows.length,
    listings: rows,
  };
  return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=3600", "X-Robots-Tag": "noindex" } });
}
