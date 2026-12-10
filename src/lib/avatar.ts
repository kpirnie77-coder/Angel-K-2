/**
 * Deterministic placeholder avatar (initials on a brand-tinted background).
 * Colors are fixed lightness so white text always clears WCAG AA (≥ 4.5:1).
 */
export function initials(name: string) {
  const words = name.replace(/\b(LLP|PLLC|LLC|PA|PC|Chtd\.?|Inc\.?|Law|Office|Offices|of|the|and|&)\b/gi, "").trim().split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? "?") + (words[1]?.[0] ?? "")).toUpperCase();
}

export function avatarHue(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 360;
  return h;
}
