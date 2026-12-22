import type { BrandName } from "@/components/brand-icon";

/** IdahoLegal.org's own social media accounts, shown in the site footer and listed in the Organization JSON-LD (sameAs). */
export const SOCIAL_PROFILES: readonly { name: string; icon: BrandName; url: string; hoverClass: string }[] = [
  { name: "YouTube", icon: "youtube", url: "https://www.youtube.com/@idaholegalorg", hoverClass: "hover:text-[#FF0000]" },
  { name: "Facebook", icon: "facebook", url: "https://www.facebook.com/idaholegalorg", hoverClass: "hover:text-[#1877F2]" },
  { name: "X", icon: "x", url: "https://x.com/IdahoLegalorg", hoverClass: "hover:border-foreground" },
];
