import { domainOf } from "@/lib/normalize";

/**
 * Duplicate scoring (spec §6). Candidates are blocked on the same phone OR the
 * same city, then scored:
 *   exact phone 0.5 + name trigram similarity × 0.3 + same postal code 0.1 + same website domain 0.1
 * ≥ 0.85 is treated as the same entity; 0.65–0.85 goes to the admin review queue.
 */
export const AUTO_MERGE = 0.85;
export const REVIEW = 0.65;

const SUFFIXES = /\b(pllc|llp|llc|lc|pa|pc|p ?a|p ?c|chtd|chartered|inc|ltd|law offices?|law firm|law group|attorneys?( at law)?|atty|lawyers?|esq)\b/g;

export function comparableName(name: string) {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(SUFFIXES, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Trigram set built the way pg_trgm does it: each word padded with two leading and one trailing space. */
function trigrams(s: string) {
  const set = new Set<string>();
  for (const w of s.split(" ").filter(Boolean)) {
    const p = `  ${w} `;
    for (let i = 0; i + 3 <= p.length; i++) set.add(p.slice(i, i + 3));
  }
  return set;
}

export function trigramSimilarity(a: string, b: string) {
  const A = trigrams(comparableName(a));
  const B = trigrams(comparableName(b));
  if (!A.size || !B.size) return 0;
  let shared = 0;
  for (const t of A) if (B.has(t)) shared++;
  return shared / (A.size + B.size - shared);
}

export type DedupeSubject = { name: string; phone?: string | null; postalCode?: string | null; website?: string | null };
export type DedupeScore = { score: number; reasons: string[]; nameSimilarity: number };

/**
 * Auto-merge needs more than the score: the same city (branch offices share phones and
 * websites but are separate listings) and names that are close on their own (so an
 * attorney row is not folded into their firm's row). Anything else at ≥ REVIEW is queued.
 */
export function canAutoMerge(s: DedupeScore, sameCity: boolean) {
  return s.score >= AUTO_MERGE && sameCity && s.nameSimilarity >= 0.7;
}

/** "Idaho Legal Aid Services - Boise" vs "… - Twin Falls": named branch offices, not duplicates. */
export function namedBranches(a: { name: string; city: string }, b: { name: string; city: string }) {
  const has = (x: { name: string; city: string }) => comparableName(x.name).includes(comparableName(x.city));
  return a.city !== b.city && has(a) && has(b);
}

export function dedupeScore(a: DedupeSubject, b: DedupeSubject): DedupeScore {
  const reasons: string[] = [];
  let score = 0;
  if (a.phone && a.phone === b.phone) {
    score += 0.5;
    reasons.push("same phone");
  }
  const sim = trigramSimilarity(a.name, b.name);
  score += 0.3 * sim;
  reasons.push(`name similarity ${Math.round(sim * 100)}%`);
  const pa = a.postalCode?.slice(0, 5);
  if (pa && pa === b.postalCode?.slice(0, 5)) {
    score += 0.1;
    reasons.push("same ZIP code");
  }
  const da = domainOf(a.website);
  if (da && da === domainOf(b.website)) {
    score += 0.1;
    reasons.push("same website");
  }
  return { score: Math.round(score * 1000) / 1000, reasons, nameSimilarity: sim };
}
