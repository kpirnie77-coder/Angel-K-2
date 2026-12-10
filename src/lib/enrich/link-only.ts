/**
 * Link-only directories (adapter priority #6): we store a link and nothing else.
 * Only URLs on the directory's own domain are accepted.
 */
export const LINK_ONLY_SOURCES = [
  { name: "Avvo", domains: ["avvo.com"] },
  { name: "Justia", domains: ["justia.com"] },
  { name: "Martindale-Hubbell", domains: ["martindale.com"] },
  { name: "FindLaw", domains: ["findlaw.com"] },
  { name: "Lawyer Legion", domains: ["lawyerlegion.com"] },
  { name: "Better Business Bureau", domains: ["bbb.org"] },
] as const;

export function validateProfileUrl(sourceName: string, url: string): string | null {
  const src = LINK_ONLY_SOURCES.find((s) => s.name === sourceName);
  if (!src) return "Choose a directory from the list.";
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return "Enter the full address, starting with https://";
  }
  if (u.protocol !== "https:") return "Use an https:// address.";
  const host = u.hostname.toLowerCase();
  if (!src.domains.some((d) => host === d || host.endsWith(`.${d}`))) return `That isn't ${/^[AEIOU]/i.test(src.name) ? "an" : "a"} ${src.name} address (${src.domains.join(" or ")}).`;
  return null;
}
