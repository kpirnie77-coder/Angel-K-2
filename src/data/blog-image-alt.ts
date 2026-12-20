/**
 * Alt text for blog featured images, keyed by the image path entered in
 * Admin → Blog → Featured image. An image not listed here is treated as
 * decorative (empty alt), since the headline sits right above it.
 */
export const BLOG_IMAGE_ALT: Record<string, string> = {
  "/blog/idaho-supreme-court-property-line-lake-dock-ruling-2026.jpg":
    "A judge's gavel resting on a rolled property survey map near a split-rail fence and a brass survey marker, with a wooden dock on a North Idaho mountain lake at sunset",
  "/blog/idaho-guardianship-law-2027-sb-1240.jpg": "An older woman signs papers at a wooden table with her daughter, granddaughter and adult grandson beside her, snowy Idaho mountains outside the window",
  "/blog/idaho-house-bill-843-homestead-exemption.jpg": "Boise homes with the Idaho State Capitol in the background, for an article on House Bill 843 and the homestead exemption",
};

export function blogImageAlt(url: string | null | undefined): string {
  return url ? (BLOG_IMAGE_ALT[url] ?? "") : "";
}
