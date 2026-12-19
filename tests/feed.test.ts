import { describe, expect, it } from "vitest";
import { rssXml, WEBSUB_HUBS } from "@/lib/blog/feed";

describe("blog RSS feed", () => {
  it("lists posts and declares self and hub links", () => {
    const xml = rssXml([{ slug: "a-b", title: "Tom & Jerry <law>", dek: "Short", authorName: "Staff", publishedAt: new Date("2026-12-19T19:38:30Z"), updatedAt: new Date("2026-12-19T19:38:30Z"), category: { name: "Legislation" } }]);
    expect(xml).toContain("<title>Tom &amp; Jerry &lt;law&gt;</title>");
    expect(xml).toContain("/blog/a-b</link>");
    expect(xml).toContain('rel="self"');
    for (const hub of WEBSUB_HUBS) expect(xml).toContain(`<atom:link rel="hub" href="${hub}"/>`);
    expect(xml).toContain("<pubDate>Sat, 19 Dec 2026 19:38:30 GMT</pubDate>");
  });
});
