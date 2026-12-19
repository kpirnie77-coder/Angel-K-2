/**
 * Question-and-answer pairs from an article's visible "## Frequently asked questions"
 * section: each "### Question" heading and the text under it. Used for FAQPage
 * JSON-LD, which is only allowed for questions shown on the page.
 */
export type FaqItem = { question: string; answer: string };

const plain = (s: string) =>
  s
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`]+/g, "")
    .replace(/^\s*[-*]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();

export function faqFromMarkdown(md: string): FaqItem[] {
  const lines = md.split("\n");
  const start = lines.findIndex((l) => /^##\s+(frequently asked questions|faqs?)\b/i.test(l.trim()));
  if (start < 0) return [];
  const items: FaqItem[] = [];
  let q: string | null = null;
  let a: string[] = [];
  const flush = () => {
    if (q) {
      const answer = plain(a.join("\n"));
      if (answer) items.push({ question: plain(q), answer });
    }
    q = null;
    a = [];
  };
  for (const line of lines.slice(start + 1)) {
    if (/^##\s/.test(line)) break;
    const h = line.match(/^###\s+(.+)$/);
    if (h) {
      flush();
      q = h[1];
    } else if (q) a.push(line);
  }
  flush();
  return items;
}

export function faqPageJsonLd(items: FaqItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((i) => ({ "@type": "Question", name: i.question, acceptedAnswer: { "@type": "Answer", text: i.answer } })),
  };
}
