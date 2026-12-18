"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { autoAdsAllowed } from "@/lib/ads";

/**
 * AdSense Auto ads: loads Google's ad script so AdSense picks the placements
 * itself. Off unless NEXT_PUBLIC_ADS_ENABLED and NEXT_PUBLIC_ADS_AUTO are
 * "true" and an AdSense client id is set. Never loads on the pages the spec
 * keeps ad-free (checkout, accounts, claims, legal and policy pages), nor on
 * a page that renders a [data-no-auto-ads] marker (directory pages with fewer
 * than 3 listings, landing pages). Shares its script id with AdSlot, so the
 * script is only ever added once.
 */
const client = process.env.NEXT_PUBLIC_ADSENSE_CLIENT;
const on = process.env.NEXT_PUBLIC_ADS_ENABLED === "true" && process.env.NEXT_PUBLIC_ADS_AUTO === "true" && Boolean(client);

export function AutoAds() {
  const path = usePathname();
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (!on) return;
    setOk(autoAdsAllowed(path) && !document.querySelector("[data-no-auto-ads]"));
  }, [path]);
  if (!on || !ok) return null;
  return (
    <Script
      id="adsbygoogle-js"
      src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}`}
      strategy="afterInteractive"
      crossOrigin="anonymous"
    />
  );
}
