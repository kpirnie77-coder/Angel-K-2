import type { Metadata } from "next";
import { siteUrl } from "@/lib/utils";
import { SOCIAL_PROFILES } from "@/data/social";

export const SITE_NAME = "IdahoLegal.org";

/** Share image used when a page has none of its own (1200 × 630, the full logo on white). */
export const OG_IMAGE = { url: "/brand/og-image.jpg", width: 1200, height: 630, alt: "IdahoLegal.org, Idaho Legal Web Directory" };

/** Clamp descriptions to the 150–160 char window without cutting words. */
export function clampDescription(s: string, max = 158) {
  const clean = s.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return clean.slice(0, clean.lastIndexOf(" ", max - 1)).replace(/[,;:]$/, "") + "…";
}

export function pageMetadata({ title, description, path, index = true, ogType = "website", absoluteTitle = false }: { title: string; description: string; path: string; index?: boolean; ogType?: "website" | "article" | "profile"; absoluteTitle?: boolean }): Metadata {
  const url = siteUrl(path);
  const desc = clampDescription(description);
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description: desc,
    alternates: { canonical: url, types: { "application/rss+xml": [{ url: siteUrl("/feed.xml"), title: "IdahoLegal.org blog" }] } },
    robots: index ? { index: true, follow: true } : { index: false, follow: true },
    openGraph: { title, description: desc, url, siteName: SITE_NAME, type: ogType, locale: "en_US", images: [OG_IMAGE] },
    twitter: { card: "summary_large_image", title, description: desc, images: [OG_IMAGE.url] },
  };
}

export function breadcrumbJsonLd(items: { name: string; href: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: siteUrl(it.href) })),
  };
}

export function siteJsonLd() {
  return [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: SITE_NAME,
      url: siteUrl("/"),
      potentialAction: { "@type": "SearchAction", target: { "@type": "EntryPoint", urlTemplate: `${siteUrl("/search")}?q={search_term_string}` }, "query-input": "required name=search_term_string" },
    },
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: SITE_NAME,
      url: siteUrl("/"),
      logo: siteUrl("/brand/logo-square.png"),
      description: "A statewide directory of Idaho attorneys, law firms and legal service providers.",
      areaServed: { "@type": "State", name: "Idaho" },
      sameAs: SOCIAL_PROFILES.map((p) => p.url),
    },
  ];
}
