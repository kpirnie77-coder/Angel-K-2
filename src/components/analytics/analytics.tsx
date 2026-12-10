"use client";

import Script from "next/script";
import { useEffect } from "react";
import { Analytics as VercelAnalytics } from "@vercel/analytics/next";
import { track } from "@/lib/analytics";

/**
 * Site-wide analytics: GA4 (only with NEXT_PUBLIC_GA_ID, after the page is
 * interactive and under Consent Mode), Vercel Analytics (cookieless), and one
 * delegated click listener for [data-gtag] elements and phone links.
 */
/** `vercel`: render Vercel Analytics only when hosted on Vercel, which serves its script. */
export function SiteAnalytics({ vercel = false }: { vercel?: boolean }) {
  const ga = process.env.NEXT_PUBLIC_GA_ID;
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.("[data-gtag], a[href^='tel:']");
      if (!el) return;
      const name = el.getAttribute("data-gtag") ?? "call_click";
      track(name, { link_url: el.getAttribute("href") ?? undefined, page_path: location.pathname, listing_id: el.getAttribute("data-listing") ?? undefined });
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);
  return (
    <>
      {ga ? (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${ga}`} strategy="afterInteractive" />
          <Script id="ga-config" strategy="afterInteractive">{`gtag('js', new Date()); gtag('config', '${ga}');`}</Script>
        </>
      ) : null}
      {vercel ? <VercelAnalytics /> : null}
    </>
  );
}

/** Fires a single event when mounted (e.g. featured_purchase on the checkout success page). */
export function TrackOnce({ name, params, dedupeKey }: { name: string; params?: Record<string, string | number>; dedupeKey?: string }) {
  useEffect(() => {
    const key = dedupeKey ? `tracked:${dedupeKey}` : null;
    if (key && sessionStorage.getItem(key)) return;
    track(name, params);
    if (key) sessionStorage.setItem(key, "1");
  }, [name, params, dedupeKey]);
  return null;
}
