import { ImageResponse } from "next/og";
import { prisma } from "@/lib/db";
import { BLOG_CATEGORIES } from "@/data/taxonomy";
import { livePostWhere } from "@/lib/blog/live";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "IdahoLegal.org article";

/** Generated social image for each article and category: title, category and site name. */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const cat = BLOG_CATEGORIES.find((c) => c.slug === slug);
  const post = cat ? null : await prisma.blogPost.findFirst({ where: { slug, ...livePostWhere() }, select: { title: true, category: { select: { name: true } } } });
  const title = cat?.name ?? post?.title ?? "Idaho legal news and guides";
  const label = cat ? "Idaho legal blog" : post?.category?.name ?? "Idaho legal blog";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "#0f1f4d", color: "#ffffff", fontFamily: "sans-serif" }}>
        <div style={{ fontSize: 32, color: "#c9d8ff" }}>{label}</div>
        <div style={{ fontSize: title.length > 70 ? 56 : 68, fontWeight: 700, lineHeight: 1.15 }}>{title}</div>
        <div style={{ fontSize: 34, fontWeight: 700 }}>IdahoLegal.org</div>
      </div>
    ),
    size,
  );
}
