import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { runBlogPipeline } from "@/lib/blog/pipeline";

// Research and drafting can take several minutes.
export const maxDuration = 800;

/**
 * Tuesday and Friday 6:00 a.m. Mountain (vercel.json "0 13 * * 2,5"): publish
 * scheduled posts, then research and draft one article into the review queue.
 */
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const result = await runBlogPipeline(prisma);
    if (result.published) revalidatePath("/blog", "layout");
    return NextResponse.json(result);
  } catch (e) {
    console.error(`[blog-pipeline] ${(e as Error).message}`);
    return NextResponse.json({ status: "failed", error: (e as Error).message }, { status: 500 });
  }
}
