import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * The Admin → Redirects table as { fromPath: [toPath, statusCode] }, read by the middleware
 * (which runs on the edge runtime and can't use the database itself). The redirects are public
 * behaviour anyway, so this needs no secret.
 */
export async function GET() {
  const rows = await prisma.redirect.findMany({ select: { fromPath: true, toPath: true, statusCode: true } });
  const map = Object.fromEntries(rows.map((r) => [r.fromPath, [r.toPath, r.statusCode]]));
  return NextResponse.json(map, { headers: { "cache-control": "no-store" } });
}
