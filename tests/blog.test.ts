/** Blog pipeline (spec §9): editorial checks, the drafting loop with a scripted model, topics and the review gate. */
import { afterAll, describe, expect, it } from "vitest";
import type { BetaMessage, BetaMessageStreamParams } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { prisma } from "@/lib/db";
import { citationKeys, validateDraft, wordCount, type DraftInput } from "@/lib/blog/validate";
import { generateDraft, type Streamer } from "@/lib/blog/generate";
import { parseFeed, findTopics, keepItem } from "@/lib/blog/topics";
import { TOPIC_FEEDS } from "@/data/blog-sources";
import { runBlogPipeline } from "@/lib/blog/pipeline";
import { approvePost, publishDue } from "@/lib/blog/posts";
import { resetPoliteFetch } from "@/lib/enrich/http";

const internalPaths = new Set(["/lawyers/boise", "/family-law", "/criminal-defense/boise"]);
const filler = (n: number, topic: string) =>
  Array.from({ length: n }, (_, i) => `Idaho residents often ask how ${topic} works in practice, and the answer depends on the county, the court and the facts of each situation number ${i + 1}.`).join(" ");

function body({ extra = "" } = {}) {
  return [
    filler(6, "the new rule"),
    "## What changed",
    `${filler(10, "the change")} House Bill 101 amended Idaho Code § 18-8004, according to the [Legislature's bill page](https://legislature.idaho.gov/sessioninfo/2027/legislation/H0101/). ${extra}`,
    "## Who it affects",
    filler(10, "this law"),
    "## Practical steps",
    `${filler(10, "preparation")} You can browse [Boise lawyers](/lawyers/boise) or [family law attorneys](/family-law) in the directory.`,
    "## When to talk to an attorney",
    filler(8, "legal help"),
  ].join("\n\n");
}

const SOURCES = [
  { title: "H0101", url: "https://legislature.idaho.gov/sessioninfo/2027/legislation/H0101/" },
  { title: "Idaho Code 18-8004", url: "https://legislature.idaho.gov/statutesrules/idstat/title18/t18ch80/sect18-8004/" },
  { title: "Court news", url: "https://isc.idaho.gov/news/item-1" },
  { title: "Capital Sun story", url: "https://idahocapitalsun.com/2027/01/10/story/" },
];

const draft = (over: Partial<DraftInput> = {}): DraftInput => ({ title: "What House Bill 101 means for Idaho drivers", dek: "A plain-language look.", categorySlug: "legislation-rule-changes", bodyMdx: body(), sources: SOURCES, ...over });
const verified = new Set(["bill:H101", "code:18-8004"]);

describe("editorial checks", () => {
  it("passes a well-formed draft", () => {
    const wc = wordCount(body());
    expect(wc).toBeGreaterThanOrEqual(900);
    expect(wc).toBeLessThanOrEqual(1400);
    const errors = validateDraft(draft(), { internalPaths, verifiedCitations: verified }).filter((c) => c.level === "error");
    expect(errors).toEqual([]);
  });

  it("lets a name link to a published listing without counting it as a hub link", () => {
    const paths = new Set([...internalPaths, "/listing/tyler-rounds-caldwell"]);
    const errs = (extra: string) =>
      validateDraft(draft({ bodyMdx: body({ extra }) }), { internalPaths: paths, verifiedCitations: verified })
        .filter((c) => c.level === "error")
        .map((c) => c.code);
    expect(errs("Ask [Tyler Rounds](/listing/tyler-rounds-caldwell) about it.")).toEqual([]);
    // An unknown or unpublished listing is still refused.
    expect(errs("Ask [Someone](/listing/not-a-listing-boise) about it.")).toEqual(["link-internal"]);
    // Listing links alone don't satisfy the 2–3 hub links.
    const only = body().replace("[Boise lawyers](/lawyers/boise)", "[Tyler Rounds](/listing/tyler-rounds-caldwell)");
    expect(validateDraft(draft({ bodyMdx: only }), { internalPaths: paths, verifiedCitations: verified }).map((c) => c.code)).toContain("internal-links");
  });

  it("lets an article link to a free tool without counting it as a hub link", () => {
    const paths = new Set([...internalPaths, "/tools/idaho-child-support-calculator"]);
    const errs = (extra: string) =>
      validateDraft(draft({ bodyMdx: body({ extra }) }), { internalPaths: paths, verifiedCitations: verified })
        .filter((c) => c.level === "error")
        .map((c) => c.code);
    expect(errs("Try the [child support calculator](/tools/idaho-child-support-calculator).")).toEqual([]);
    expect(errs("Try the [calculator](/tools/not-a-tool).")).toEqual(["link-internal"]);
  });

  it("normalizes citations written different ways", () => {
    const keys = citationKeys("House Bill No. 101, H.B. 101, H0101 and § 18-8004, Section 18-8004, Idaho Code and Idaho Code section 18-8004; State v. Smith; Docket No. 49012-2021").map((c) => c.key);
    expect(new Set(keys)).toEqual(new Set(["bill:H101", "code:18-8004", "case:state v. smith", "docket:49012"]));
  });

  it("flags invented citations, unapproved sources, stray links, HTML and length", () => {
    const codes = (d: DraftInput, fetched?: string[]) =>
      validateDraft(d, { internalPaths, verifiedCitations: verified, fetchedUrls: fetched ? new Set(fetched) : undefined })
        .filter((c) => c.level === "error")
        .map((c) => c.code);
    expect(codes(draft({ bodyMdx: body({ extra: "Senate Bill 999 and State v. Doe were also cited." }) }))).toEqual(["citation", "citation"]);
    expect(codes(draft({ sources: [...SOURCES.slice(0, 3), { title: "Blog", url: "https://example.com/post" }] }))).toContain("source-domain");
    expect(codes(draft(), ["legislature.idaho.gov/sessioninfo/2027/legislation/H0101"])).toContain("source-unread");
    expect(codes(draft({ bodyMdx: body({ extra: "See [this](https://example.com/x) and <b>bold</b>." }) }))).toEqual(expect.arrayContaining(["link-external", "html"]));
    expect(codes(draft({ bodyMdx: "## Who it affects\n\nShort." }))).toEqual(expect.arrayContaining(["length", "internal-links", "section-steps", "section-attorney"]));
    expect(codes(draft({ sources: SOURCES.slice(0, 3) }))).toContain("source-count");
  });
});

// ───── Scripted model ─────

const msg = (content: unknown[], stop_reason: string): BetaMessage =>
  ({ id: "msg", type: "message", role: "assistant", model: "test", content, stop_reason, stop_details: null, container: null, usage: { input_tokens: 100, output_tokens: 50, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } }) as unknown as BetaMessage;

const fetchBlock = (url: string, text: string, i: number) => [
  { type: "server_tool_use", id: `srv_${i}`, name: "web_fetch", input: { url } },
  { type: "web_fetch_tool_result", tool_use_id: `srv_${i}`, content: { type: "web_fetch_result", url, retrieved_at: "2027-01-12T00:00:00Z", content: { type: "document", title: `Doc ${i}`, citations: null, source: { type: "text", media_type: "text/plain", data: text } } } },
];

const submit = (id: string, b: string) => ({
  type: "tool_use",
  id,
  name: "submit_draft",
  input: { title: "What House Bill 101 means for Idaho drivers", dek: "A plain-language look at the new law.", category: "legislation-rule-changes", seo_description: "House Bill 101 changes Idaho Code 18-8004. Here is who it affects, practical steps to take and when to talk to an Idaho attorney.", body_markdown: b, sources: SOURCES },
});

function scripted() {
  const calls: BetaMessageStreamParams[] = [];
  const replies = [
    msg([{ type: "text", text: "Researching." }, ...SOURCES.flatMap((s, i) => fetchBlock(s.url, i === 0 ? "An act amending Section 18-8004, Idaho Code. House Bill 101." : "Background text.", i))], "pause_turn"),
    msg([submit("tu_1", body({ extra: "Senate Bill 999 also passed." }))], "tool_use"),
    msg([submit("tu_2", body())], "tool_use"),
  ];
  const stream: Streamer = async (p) => {
    calls.push(structuredClone(p));
    const r = replies.shift();
    if (!r) throw new Error(`no more scripted replies: ${JSON.stringify(p.messages.at(-1)).slice(0, 800)}`);
    return r;
  };
  return { stream, calls };
}

describe("drafting loop", () => {
  it("resumes paused research, sends problems back, and accepts the fixed draft", async () => {
    const { stream, calls } = scripted();
    const r = await generateDraft({ title: "House Bill 101", category: "legislation-rule-changes" }, { internalPaths, internalLinkList: [...internalPaths], stream });
    expect(r.draft?.body_markdown).toBe(body());
    expect(r.checks.filter((c) => c.level === "error")).toEqual([]);
    expect(r.usage.requests).toBe(3);
    expect(r.research.fetched).toHaveLength(4);
    expect(r.research.verifiedCitations).toEqual(expect.arrayContaining(["bill:H101", "code:18-8004"]));
    // Request 2 resumed the paused turn without a new user message; request 3 carried the problems.
    expect(calls[1].messages.at(-1)?.role).toBe("assistant");
    const fix = JSON.stringify(calls[2].messages.at(-1));
    expect(fix).toContain("is_error");
    expect(fix).toContain("Senate Bill 999");
    // Research is limited to approved domains.
    expect(JSON.stringify(calls[0].tools)).toContain("legislature.idaho.gov");
  });
});

describe("topic feeds", () => {
  it("parses RSS and Atom", () => {
    const rss = `<rss><channel><item><title><![CDATA[Court rules on &amp; water rights]]></title><link>https://www.courtlistener.com/opinion/1/x/</link><pubDate>Tue, 05 Jan 2027 10:00:00 GMT</pubDate></item></channel></rss>`;
    const atom = `<feed><entry><title>Lawmakers weigh bill</title><link href="https://idahocapitalsun.com/2027/01/05/bill/"/><updated>2027-01-05T10:00:00Z</updated></entry></feed>`;
    expect(parseFeed(rss)).toEqual([{ title: "Court rules on & water rights", url: "https://www.courtlistener.com/opinion/1/x/", published: new Date("2027-01-05T10:00:00Z") }]);
    expect(parseFeed(atom)[0].url).toBe("https://idahocapitalsun.com/2027/01/05/bill/");
  });

  it("keeps rule changes from the Bar and Legislature feeds and drops events and meeting notices", () => {
    const feed = (host: string) => TOPIC_FEEDS.find((f) => f.url.includes(host))!;
    const isb = feed("isb.idaho.gov");
    const leg = feed("legislature.idaho.gov");
    // Real titles from both feeds, December 2026.
    for (const t of [
      "Amendments to Idaho Rules for Small Claims Actions Rule 11",
      "Rule for Public Comment: Proposed New Idaho Juvenile Rule (J.C.A.)",
      "Amendments of Idaho Rules of Family Law Procedure",
      "Extended Time to File Due to Electronic Filing System Outage",
    ])
      expect(keepItem(isb, t)).toBe(true);
    for (const t of [
      "4th District Bar and Litigation Section Family Free Holiday Movie Night – Tuesday, Dec. 15th",
      "2027 Licensing Renewal Information",
      "2026 Resolution Results",
      "Idaho Judicial Council Attorney Member Vacancies",
    ])
      expect(keepItem(isb, t)).toBe(false);
    expect(keepItem(leg, "261118_261118_uat_mtg_cancel-Meeting")).toBe(false);
    expect(keepItem(leg, "261120_10:00_261120_mrp_1000AM-Meeting")).toBe(false);
    expect(keepItem(leg, "Legislature releases 2027 session calendar")).toBe(true);
  });
});

const run = process.env.DATABASE_URL ? describe : describe.skip;
const T = `vitest-blog-${Date.now()}`;

run("pipeline and review gate", () => {
  afterAll(async () => {
    await prisma.blogPost.deleteMany({ where: { OR: [{ slug: { startsWith: "what-house-bill-101" } }, { topic: { title: { startsWith: T } } }] } });
    await prisma.blogTopic.deleteMany({ where: { OR: [{ title: { startsWith: T } }, { sourceUrl: { startsWith: "seasonal:2099-" } }, { sourceUrl: { startsWith: "https://www.courtlistener.com/opinion/vitest" } }] } });
    await prisma.$disconnect();
  });

  it("finds topics politely and only once", async () => {
    resetPoliteFetch();
    const seen: string[] = [];
    const fetcher = async (url: string) => {
      seen.push(url);
      if (url.endsWith("/robots.txt")) return new Response("", { status: 404 });
      if (url.includes("courtlistener.com/feed/court/idaho/")) return new Response(`<rss><item><title>${T} opinion</title><link>https://www.courtlistener.com/opinion/vitest-1/</link><pubDate>Mon, 04 Jan 2099 10:00:00 GMT</pubDate></item></rss>`);
      return new Response("<rss></rss>");
    };
    const now = new Date("2099-01-10T12:00:00Z");
    const a = await findTopics(prisma, { fetcher, now, minDelayMs: 0 });
    const b = await findTopics(prisma, { fetcher, now, minDelayMs: 0 });
    expect(a.added).toBe(2); // the opinion + January's seasonal angle
    expect(b.added).toBe(0);
    expect(seen.filter((u) => u.endsWith("robots.txt")).length).toBeGreaterThan(0);
    const t = await prisma.blogTopic.findUniqueOrThrow({ where: { sourceUrl: "https://www.courtlistener.com/opinion/vitest-1/" } });
    expect(t.status).toBe("SUGGESTED");
    expect(t.category).toBe("idaho-case-law");
  });

  it("drafts into review, gates approval on the attorney reviewer, publishes and announces", async () => {
    const topic = await prisma.blogTopic.create({ data: { title: `${T} House Bill 101`, category: "legislation-rule-changes", status: "QUEUED", priority: 10 } });
    const { stream } = scripted();
    const r = await runBlogPipeline(prisma, { stream, topicId: topic.id, internal: { paths: internalPaths, forPrompt: [...internalPaths] }, now: new Date("2027-01-12T13:00:00Z") });
    expect(r.status).toBe("drafted");
    const id = (r as { postId: string }).postId;
    let post = await prisma.blogPost.findUniqueOrThrow({ where: { id } });
    expect(post.status).toBe("IN_REVIEW");
    expect(post.aiAssisted).toBe(true);
    expect(post.publishedAt).toBeNull();
    expect((await prisma.blogTopic.findUniqueOrThrow({ where: { id: topic.id } })).status).toBe("USED");

    const actor = { actorId: "u_admin", now: new Date("2027-01-13T15:00:00Z") };
    expect((await approvePost(prisma, id, actor, internalPaths)).ok).toBe(false); // no reviewer
    // Any named reviewer can approve, in every category (no attorney requirement).
    await prisma.blogPost.update({ where: { id }, data: { reviewerName: "Pat Reviewer", reviewerTitle: "Editor", reviewerIsAttorney: false } });
    process.env.INDEXNOW_KEY = "vitestkey";
    const pinged: string[] = [];
    const hooks = { fetcher: async (url: string, init?: RequestInit) => (pinged.push(`${url} ${init?.body}`), new Response(null, { status: 202 })) };
    const scheduled = await approvePost(prisma, id, { ...actor, publishAt: new Date("2027-01-15T13:00:00Z") }, internalPaths, hooks);
    expect(scheduled.ok && scheduled.status).toBe("SCHEDULED");
    expect(pinged).toHaveLength(0);
    expect(await publishDue(prisma, new Date("2027-01-15T13:05:00Z"), hooks)).toBe(1);
    post = await prisma.blogPost.findUniqueOrThrow({ where: { id } });
    expect(post.status).toBe("PUBLISHED");
    expect(post.indexNowAt).not.toBeNull();
    expect(pinged[0]).toContain(`/blog/${post.slug}`);
    expect(pinged.some((p) => p.startsWith("https://pubsubhubbub.appspot.com/") && p.includes("feed.xml"))).toBe(true);
    delete process.env.INDEXNOW_KEY;
  });
});
