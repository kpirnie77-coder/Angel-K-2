/**
 * ads.txt (IAB): authorizes Google to sell this site's ad space. Built from
 * NEXT_PUBLIC_ADSENSE_CLIENT ("ca-pub-…"); extra lines (e.g. Ad Manager
 * resellers) come from ADS_TXT_EXTRA, separated by "|".
 */
export const dynamic = "force-static";
export const revalidate = 3600;

export function GET() {
  const pub = process.env.NEXT_PUBLIC_ADSENSE_CLIENT?.replace(/^ca-/, "");
  const extra = (process.env.ADS_TXT_EXTRA ?? "").split("|").map((l) => l.trim()).filter(Boolean);
  const lines = [...(pub ? [`google.com, ${pub}, DIRECT, f08c47fec0942fa0`] : []), ...extra];
  const body = lines.length ? lines.join("\n") + "\n" : "# No authorized sellers yet.\n";
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
