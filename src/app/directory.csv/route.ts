import { directoryCsv, directoryRows } from "@/lib/directory-export";

export const revalidate = 3600;

/** Every indexable listing as CSV (see lib/directory-export.ts for what's included and why). */
export async function GET() {
  return new Response(directoryCsv(await directoryRows()), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'inline; filename="idaholegal-directory.csv"', "Cache-Control": "public, max-age=3600", "X-Robots-Tag": "noindex" },
  });
}
