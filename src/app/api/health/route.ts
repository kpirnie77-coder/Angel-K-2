import { prisma } from "@/lib/db";
import { checkEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

/**
 * Uptime check. Public, so it reports only states: never setting names, values or error text.
 * 200 when the database answers and no required setting is missing or invalid, else 503.
 */
export async function GET() {
  let db: "ok" | "down" = "ok";
  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 3000)),
    ]);
  } catch {
    db = "down";
  }
  const config = checkEnv().some((p) => p.level === "error") ? "incomplete" : "ok";
  const ok = db === "ok" && config === "ok";
  return Response.json(
    { status: ok ? "ok" : "degraded", database: db, configuration: config, time: new Date().toISOString() },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
