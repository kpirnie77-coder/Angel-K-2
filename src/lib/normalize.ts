import { parsePhoneNumberFromString } from "libphonenumber-js";
import { TAXONOMY, type TaxonomyEntry } from "@/data/taxonomy";

/** Phone → E.164 (+12085550100). Returns null when it is not a valid US number. */
export function toE164(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const p = parsePhoneNumberFromString(raw, "US");
  return p && p.isValid() ? p.number : null;
}

/** E.164 → (208) 555-0100 */
export function formatPhone(e164: string | null | undefined): string | null {
  if (!e164) return null;
  const d = e164.replace(/\D/g, "").replace(/^1/, "");
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : e164;
}

const SUFFIXES: Record<string, string> = {
  llp: "LLP", pllc: "PLLC", llc: "LLC", pa: "PA", "p.a.": "P.A.", pc: "PC", "p.c.": "P.C.",
  "p.l.l.c.": "P.L.L.C.", "l.l.p.": "L.L.P.", chtd: "Chtd.", "chtd.": "Chtd.", chartered: "Chartered",
  inc: "Inc.", "inc.": "Inc.", ltd: "Ltd.", "ltd.": "Ltd.", "&": "&", cpa: "CPA", jd: "JD",
};
const LOWER = new Set(["and", "of", "the", "at", "for", "in", "on", "a", "an", "to"]);

/** Title-case a business or person name, preserving firm suffixes (LLP, PLLC, PA, PC, Chtd.). */
export function titleCaseName(raw: string): string {
  const words = raw.trim().replace(/\s+/g, " ").split(" ");
  return words
    .map((w, i) => {
      const lower = w.toLowerCase().replace(/,$/, "");
      const comma = w.endsWith(",") ? "," : "";
      if (SUFFIXES[lower]) return SUFFIXES[lower] + comma;
      if (i > 0 && LOWER.has(lower)) return lower + comma;
      // Keep intentional mixed case such as "McCall", "DeLeon", "O'Neil".
      if (/[a-z]/.test(w) && /[A-Z]/.test(w.slice(1))) return w;
      return lower.replace(/(^|[-'’])(\p{L})/gu, (_, sep, ch) => sep + ch.toUpperCase()) + comma;
    })
    .join(" ");
}

const TRACKING = /^(utm_|gclid$|fbclid$|msclkid$|mc_|_hs|ref$)/i;

/** Strip tracking params, force https where given, drop fragments. Redirect resolution happens in the enrichment adapter (Phase 3). */
export function cleanWebsite(raw: string | null | undefined): string | null {
  if (!raw?.trim()) return null;
  let s = raw.trim();
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
    u.hash = "";
    u.hostname = u.hostname.toLowerCase();
    const out = u.toString();
    return u.pathname === "/" && !u.search ? out.replace(/\/$/, "") : out;
  } catch {
    return null;
  }
}

export function domainOf(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

export function slugify(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function nameCityKey(name: string, city: string) {
  const n = slugify(name).replace(/-(llp|pllc|llc|pa|pc|chtd|inc|ltd|chartered)$/, "");
  return `${n}|${slugify(city)}`;
}

/**
 * Map free-text practice areas to the controlled taxonomy (Appendix B).
 * Input may be a list or a delimited string. Returns matched entries in input order, de-duplicated.
 */
export function mapPracticeAreas(input: string | string[]): { matched: TaxonomyEntry[]; unmatched: string[] } {
  const parts = (Array.isArray(input) ? input : input.split(/[;|,\n]/))
    .map((p) => p.trim())
    .filter(Boolean);
  const matched: TaxonomyEntry[] = [];
  const unmatched: string[] = [];
  for (const part of parts) {
    const key = part.toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, " ").replace(/ lawyers?$| attorneys?$/, "").trim();
    const hit =
      TAXONOMY.find((t) => t.slug === slugify(key) || t.name.toLowerCase() === key) ??
      TAXONOMY.find((t) => t.synonyms.includes(key));
    if (hit) {
      if (!matched.includes(hit)) matched.push(hit);
    } else unmatched.push(part);
  }
  return { matched, unmatched };
}
