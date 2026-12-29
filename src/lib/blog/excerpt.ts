/**
 * A short plain-text teaser from an article's Markdown: its first sentence or
 * two, for cards that link to the article (the home page's Featured articles).
 */

/** Words ending in a period that don't end a sentence ("Tucker v. State", "Docket No. 52355"). */
const ABBREVIATIONS = new Set(["v", "vs", "no", "nos", "st", "mr", "mrs", "ms", "dr", "jr", "sr", "inc", "co", "corp", "ltd", "u.s", "e.g", "i.e", "etc", "gen", "lt", "col", "sgt", "rep", "sen", "gov", "hon", "j", "ct", "app", "supp", "ann", "ch", "art", "sec", "seq", "approx", "dept", "est", "fig", "jan", "feb", "mar", "apr", "jun", "jul", "aug", "sep", "sept", "oct", "nov", "dec"]);

/** The first prose paragraph of a Markdown body, with links, emphasis and code reduced to their text. */
export function firstParagraph(md: string): string {
  return proseParagraphs(md, 1)[0] ?? "";
}

/** The first `count` prose paragraphs of a Markdown body, as plain text. */
export function proseParagraphs(md: string, count: number): string[] {
  const found: string[] = [];
  const blocks = md.replace(/\r\n?/g, "\n").split(/\n\s*\n/);
  for (const raw of blocks) {
    const block = raw.trim();
    if (!block) continue;
    // Skip headings, tables, lists, quotes, code, images, HTML, embeds and rules.
    if (/^(#{1,6}\s|\||[-*+]\s|\d+[.)]\s|>|```|~~~|!\[|<|\{|---|\*\*\*|___)/.test(block)) continue;
    if (/^https?:\/\/\S+$/.test(block)) continue;
    const text = block
      .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/\[([^\]]+)\]\[[^\]]*\]/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/(\*\*|__)(.+?)\1/g, "$2")
      .replace(/(\*|_)(\S(?:.*?\S)?)\1/g, "$2")
      .replace(/\\([\\`*_{}[\]()#+\-.!])/g, "$1")
      .replace(/\s+/g, " ")
      .trim();
    if (text.length >= 40) found.push(text);
    if (found.length >= count) break;
  }
  return found;
}

/** Split prose into sentences, keeping legal abbreviations and initials inside their sentence. */
export function sentences(text: string): string[] {
  const out: string[] = [];
  let start = 0;
  const re = /[.!?]["'”’)\]]*(?=\s+["'“‘(]?[A-Z0-9])/g;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const end = m.index + m[0].length;
    if (text[m.index] === ".") {
      const word = text.slice(start, m.index).split(/\s+/).pop()?.replace(/^["'“‘(]+/, "").toLowerCase() ?? "";
      // "v." "No." "U.S." "J." and single initials ("G. Richard Moeller") don't end a sentence.
      if (ABBREVIATIONS.has(word) || /^[a-z]$/.test(word) || /^([a-z]\.)+[a-z]$/.test(word)) continue;
    }
    out.push(text.slice(start, end).trim());
    start = end;
  }
  const rest = text.slice(start).trim();
  if (rest) out.push(rest);
  return out;
}

/**
 * The first sentence, plus the second when both fit in `max` characters.
 * A first sentence longer than `max` is cut at a word boundary with an ellipsis.
 */
export function articleExcerpt(bodyMd: string, fallback?: string | null, max = 300): string {
  // The second sentence may open the next paragraph when the first paragraph is a single sentence.
  const [first, second] = proseParagraphs(bodyMd, 2).flatMap(sentences);
  let out = first ?? "";
  if (out && second && out.length + 1 + second.length <= max) out = `${out} ${second}`;
  if (!out) out = (fallback ?? "").trim();
  if (out.length > max) {
    const cut = out.slice(0, max - 1);
    out = `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max * 0.6)).replace(/[\s,;:.\-–—]+$/, "")}…`;
  }
  return out;
}
