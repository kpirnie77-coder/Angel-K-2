import { INTERNAL_LINKS, SOURCES, SOURCE_DOMAINS, WORDS } from "@/data/blog-sources";

/**
 * Editorial checks for blog drafts (spec §9). Pure functions: the generator
 * uses them to send the model back to fix its draft, and the admin review page
 * re-runs them on every save. Approval is blocked while any error remains.
 */

export type BlogSource = { title: string; url: string; publisher?: string };
export type DraftInput = { title: string; dek?: string | null; categorySlug: string | null; bodyMdx: string; sources: BlogSource[] };
export type Check = { level: "error" | "warning"; code: string; message: string };
export type CheckContext = {
  /** Directory paths the article may link to: indexable hubs, plus published listings (/listing/…). */
  internalPaths: Set<string>;
  /** Citation keys found in the fetched sources (see citationKeys). */
  verifiedCitations: Set<string>;
  /** URLs actually opened during research. Omitted for hand-written posts. */
  fetchedUrls?: Set<string>;
};

/** The video id of a YouTube watch, Shorts or youtu.be link, or null. Such links on a line of their own are shown as an embedded video. */
export function youtubeId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return null;
    const host = u.hostname.toLowerCase().replace(/^(www\.|m\.)/, "");
    let id: string | null = null;
    if (host === "youtu.be") id = u.pathname.slice(1);
    else if (host === "youtube.com") id = u.pathname.startsWith("/shorts/") ? u.pathname.slice(8) : u.pathname === "/watch" ? u.searchParams.get("v") : null;
    return id && /^[A-Za-z0-9_-]{11}$/.test(id.replace(/\/$/, "")) ? id.replace(/\/$/, "") : null;
  } catch {
    return null;
  }
}

export function wordCount(md: string) {
  const text = md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`|-]/g, " ");
  return text.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
}

export function isAllowedDomain(url: string) {
  let host: string;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    host = u.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return false;
  }
  return SOURCE_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`));
}

/** Comparable form of a URL: no scheme, www, fragment, trailing slash or tracking parameters. */
export function normalizeUrl(url: string) {
  try {
    const u = new URL(url);
    u.hash = "";
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid)/i.test(k)) u.searchParams.delete(k);
    return `${u.hostname.toLowerCase().replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "")}${u.search}`;
  } catch {
    return url.trim();
  }
}

export function extractLinks(md: string) {
  const links: { text: string; href: string }[] = [];
  for (const m of md.matchAll(/(?<!!)\[([^\]]+)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) links.push({ text: m[1], href: m[2] });
  return links;
}

/**
 * Citation-like references: bill numbers, Idaho Code sections, case names and
 * docket numbers. Each returns a normalized key so the same reference written
 * two ways ("House Bill 12", "H.B. 12") compares equal.
 */
export function citationKeys(text: string): { key: string; label: string }[] {
  const out = new Map<string, string>();
  const add = (key: string, label: string) => {
    if (!out.has(key)) out.set(key, label.trim());
  };
  for (const m of text.matchAll(/\b(House|Senate)\s+(?:Joint\s+Memorial|Concurrent\s+Resolution|Joint\s+Resolution|Bill)\s+(?:No\.\s*)?0*(\d{1,4})\b/gi)) add(`bill:${m[1][0].toUpperCase()}${m[2]}`, m[0]);
  for (const m of text.matchAll(/\b([HS])\.?\s?B\.?\s?(?:No\.\s*)?0*(\d{1,4})\b/g)) add(`bill:${m[1]}${m[2]}`, m[0]);
  for (const m of text.matchAll(/\b([HS])0*(\d{1,4})\b(?=[\s,.;:)])/g)) if (m[0].length >= 4) add(`bill:${m[1]}${m[2]}`, m[0]);
  for (const m of text.matchAll(/(?:Idaho\s+Code|I\.C\.)\s*(?:§{1,2}|[Ss]ections?)?\s*(\d{1,2}-\d{3,5}[A-Z]?)/g)) add(`code:${m[1]}`, m[0]);
  for (const m of text.matchAll(/§{1,2}\s*(\d{1,2}-\d{3,5}[A-Z]?)/g)) add(`code:${m[1]}`, m[0]);
  // The Legislature's own style: "Section 18-8004, Idaho Code".
  for (const m of text.matchAll(/\b[Ss]ections?\s+(\d{1,2}-\d{3,5}[A-Z]?),?\s+Idaho\s+Code/g)) add(`code:${m[1]}`, m[0]);
  for (const m of text.matchAll(/\b(?:Docket|Dkt\.?)\s*(?:No\.?|Number)?\s*(\d{4,6})(?:-\d{4})?\b/gi)) add(`docket:${m[1]}`, m[0]);
  for (const m of text.matchAll(/\b([A-Z][A-Za-z.'&-]+)\s+v\.\s+([A-Z][A-Za-z.'&-]+)/g)) add(`case:${m[1].toLowerCase()} v. ${m[2].toLowerCase()}`, m[0]);
  return [...out].map(([key, label]) => ({ key, label }));
}

const has = (md: string, re: RegExp) => md.split("\n").some((l) => /^#{2,3}\s/.test(l) && re.test(l));

export function validateDraft(d: DraftInput, ctx: CheckContext): Check[] {
  const checks: Check[] = [];
  const err = (code: string, message: string) => checks.push({ level: "error", code, message });
  const warn = (code: string, message: string) => checks.push({ level: "warning", code, message });
  const body = d.bodyMdx ?? "";

  if (!d.title.trim()) err("title", "Add a title.");
  if (!d.categorySlug) err("category", "Choose a category.");

  const words = wordCount(body);
  if (words < WORDS.min || words > WORDS.reviewMax) err("length", `The article is ${words} words; it must be ${WORDS.min}–${WORDS.reviewMax}.`);

  // Plain Markdown only: the site renders Markdown and never runs MDX code.
  if (/^\s*(import|export)\s/m.test(body)) err("mdx-code", "Remove import/export lines; articles are plain Markdown.");
  if (/<\/?[A-Za-z][^>]*>/.test(body)) err("html", "Remove HTML or JSX tags; use Markdown instead.");
  if (/[{}]/.test(body)) err("braces", "Remove curly braces; they break the MDX export.");
  if (/^#\s/m.test(body)) err("h1", "Don't use a level-1 heading (#) in the body; the title is the page's only H1. Start sections with ##.");

  if (!has(body, /who|affect/i)) err("section-who", 'Add a section on who this affects (a "##" heading).');
  if (!has(body, /step|what (you|to) (can )?do|practical/i)) err("section-steps", 'Add a section with practical steps (a "##" heading).');
  if (!has(body, /attorney|lawyer/i)) err("section-attorney", 'Add a section on when to talk to an attorney (a "##" heading).');
  if (!has(body, /chang|new|what happened|background|what the law says/i)) warn("section-changed", "Consider a section explaining what changed or what the law says.");
  if (has(body, /^#{2,3}\s*sources\b/i) || /^#{2,3}\s*sources\b/im.test(body)) err("sources-in-body", "Remove the Sources section from the body; it's built from the sources list.");

  // Sources
  const seen = new Set<string>();
  if (d.sources.length < SOURCES.min || d.sources.length > SOURCES.max) err("source-count", `List ${SOURCES.min}–${SOURCES.max} sources (now ${d.sources.length}).`);
  for (const s of d.sources) {
    const key = normalizeUrl(s.url);
    if (seen.has(key)) err("source-duplicate", `Listed twice: ${s.url}`);
    seen.add(key);
    if (!s.title.trim()) err("source-title", `Give a title for ${s.url}.`);
    if (!isAllowedDomain(s.url)) err("source-domain", `Not an approved source (https and an allowed domain only): ${s.url}`);
    else if (ctx.fetchedUrls && !ctx.fetchedUrls.has(key)) err("source-unread", `This source wasn't opened during research, so it can't be cited: ${s.url}`);
  }

  // Links
  const internal = new Set<string>();
  for (const l of extractLinks(body)) {
    if (l.href.startsWith("/")) {
      const path = l.href.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
      if (!ctx.internalPaths.has(path)) err("link-internal", `"${l.text}" links to ${l.href}, which isn't a directory page we can link to.`);
      // A lawyer's or firm's own listing (linked from their name) and the free tools don't count toward the 2–3 hub links.
      else if (!path.startsWith("/listing/") && !path.startsWith("/tools")) internal.add(path);
    } else if (/^https?:\/\//i.test(l.href)) {
      // A YouTube video is embedded, not cited, so it needn't be in the sources list.
      if (youtubeId(l.href)) continue;
      if (!seen.has(normalizeUrl(l.href))) err("link-external", `"${l.text}" links to ${l.href}; link only to sources in the sources list.`);
    } else {
      err("link-other", `"${l.text}" has a link we can't use: ${l.href}`);
    }
  }
  if (internal.size < INTERNAL_LINKS.min || internal.size > INTERNAL_LINKS.max) err("internal-links", `Link to ${INTERNAL_LINKS.min}–${INTERNAL_LINKS.max} different directory pages (now ${internal.size}).`);

  // Never invent citations: each must appear in a fetched source.
  for (const c of citationKeys(`${d.title}\n${d.dek ?? ""}\n${body}`)) {
    if (!ctx.verifiedCitations.has(c.key)) err("citation", `"${c.label}" wasn't found in any source. Check it against a source or remove it.`);
  }

  // Advertising-rule and advice red flags (IRPC 7.1–7.4): warnings for the reviewer.
  if (/\bguarantee[sd]?\b/i.test(body)) warn("guarantee", "Mentions a guarantee. Articles must not promise outcomes.");
  if (/\b(best|top-rated|leading)\s+(lawyer|attorney|firm)s?\b/i.test(body)) warn("comparison", "Uses a comparative claim about lawyers (best, top-rated, leading).");
  if (/\bspeciali[sz](t|ts|es|ing|ed)\b/i.test(body)) warn("specialist", "Says someone specializes; Idaho rules limit claims of specialization.");
  if (/\byou (should|must) (sue|file|plead|sign|accept|reject)\b/i.test(body)) warn("advice", "Reads like specific legal advice (you should/must …).");
  return checks;
}

export const blocking = (checks: Check[]) => checks.filter((c) => c.level === "error");

export function readingTime(md: string) {
  return Math.max(1, Math.round(wordCount(md) / 225));
}
