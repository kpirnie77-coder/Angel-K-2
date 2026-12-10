import { prisma } from "@/lib/db";
import { unsubscribe } from "@/lib/newsletter";

/**
 * RFC 8058 one-click unsubscribe: mail apps POST here (List-Unsubscribe-Post). No page, no sign-in.
 * GET is deliberately not an unsubscribe (link scanners would trigger it); the visible link in the
 * email goes to a page with a button instead.
 */
export async function POST(req: Request) {
  const token = new URL(req.url).searchParams.get("token") ?? "";
  const ok = await unsubscribe(prisma, token);
  return new Response(ok ? "Unsubscribed." : "This unsubscribe link isn't valid.", { status: ok ? 200 : 400, headers: { "content-type": "text/plain; charset=utf-8" } });
}
