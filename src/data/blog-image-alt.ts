/**
 * Alt text for blog featured images, keyed by the image path entered in
 * Admin → Blog → Featured image. An image not listed here is treated as
 * decorative (empty alt), since the headline sits right above it.
 */
export const BLOG_IMAGE_ALT: Record<string, string> = {
  "/blog/idaho-child-support-calculator-2027.jpg":
    "A smiling parent in a gray sweater sits at a sunlit wooden kitchen table with a laptop and a cup of coffee, one arm around a young son who draws with crayons, as snow-covered Idaho foothills glow in the morning light through the window",
  "/blog/idaho-new-laws-january-2027.jpg":
    "A worried woman in a burgundy sweater reads a letter at her kitchen table late at night, beside a prescription bottle, a stack of mail and a coffee mug, as a wall clock nears midnight and fireworks burst over the lit Idaho State Capitol through the snowy window, with the words The law changes at midnight. Would you know if you broke it?",
  "/blog/idaho-immigration-law-wilder-raid-2027.jpg":
    "A farmworker in a straw hat and his young daughter with a backpack stand hand in hand on a gravel farm road at sunset, watching a police vehicle with flashing lights approach past crop fields and a grain elevator in the Idaho hills",
  "/blog/idaho-prediction-markets-cftc-sports-betting-lawsuit.jpg":
    "A smartphone showing a rising price chart with green Yes and red No buttons lies on the polished marble floor of a columned government hallway, where tall wooden doors open onto a brightly lit football stadium at night",
  "/blog/idaho-flock-cameras-license-plate-readers-2027.jpg":
    "A gray-bearded man in a tan work jacket holds a worn leather book to his chest and looks up at a solar-powered license plate reader camera on a black pole against a dusk-blue sky",
  "/blog/idaho-free-legal-aid-court-fee-waivers-2026.jpg":
    "A mother in a denim jacket holds a manila folder and her young daughter's hand, with her son beside her, outside the open wooden doors of a stone Idaho courthouse at sunset, with snow-dusted mountains and a small-town main street behind them",
  "/blog/idaho-winter-heating-utility-shutoff-rights.jpg":
    "A worried mother in a knit hat holds her young daughter under a patchwork quilt behind a frost-covered window with peeling paint, while warm lights glow in snow-covered Idaho houses and mountains outside at dusk",
  "/blog/idaho-tiny-home-boundary-subdivision-road-rulings-2026.jpg":
    "A wooden tiny home on a wheeled trailer beside a plowed rural road in snow, with an orange-ribboned survey stake and string marking a property line and snow-covered mountain peaks at sunset",
  "/blog/idaho-medical-debt-patient-act-2026.jpg":
    "Gold scales of justice balancing a stethoscope against a stack of medical bills, beside a wooden gavel on a marble table, with snow-capped Idaho mountains, a river and pine forest through the window",
  "/blog/2026-idaho-state-bar-award-recipients.jpg":
    "A crystal award, a judge's gavel, brass scales of justice and a leather law book on a polished table beside white syringa blossoms and autumn leaves, with the Idaho State Capitol and the Boise foothills at sunset through the window",
  "/blog/idaho-supreme-court-property-line-lake-dock-ruling-2026.jpg":
    "A judge's gavel resting on a rolled property survey map near a split-rail fence and a brass survey marker, with a wooden dock on a North Idaho mountain lake at sunset",
  "/blog/idaho-guardianship-law-2027-sb-1240.jpg": "An older woman signs papers at a wooden table with her daughter, granddaughter and adult grandson beside her, snowy Idaho mountains outside the window",
  "/blog/idaho-house-bill-843-homestead-exemption.jpg": "Boise homes with the Idaho State Capitol in the background, for an article on House Bill 843 and the homestead exemption",
};

export function blogImageAlt(url: string | null | undefined): string {
  return url ? (BLOG_IMAGE_ALT[url] ?? "") : "";
}
