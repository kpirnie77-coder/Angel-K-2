import type { Metadata } from "next";
import { siteUrl } from "@/lib/utils";

export const SITE_NAME = "IdahoLegal.org";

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
    alternates: { canonical: url },
    robots: index ? { index: true, follow: true } : { index: false, follow: true },
    openGraph: { title, description: desc, url, siteName: SITE_NAME, type: ogType, locale: "en_US" },
    twitter: { card: "summary_large_image", title, description: desc },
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
      description: "A statewide directory of Idaho attorneys, law firms and legal service providers.",
      areaServed: { "@type": "State", name: "Idaho" },
    },
  ];
}
