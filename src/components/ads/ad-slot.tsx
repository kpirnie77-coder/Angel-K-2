"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Display ads (spec §8). Space is reserved at the final size before anything
 * loads (no layout shift); the ad is requested only after the page has
 * finished loading and the slot is near the viewport. Renders nothing unless
 * NEXT_PUBLIC_ADS_ENABLED is "true", an AdSense client id is set, and this
 * variant has a slot id. Pages decide eligibility (see lib/ads.ts).
 */
export type AdVariant = "leaderboard" | "in-article" | "sidebar" | "footer";

const SLOT_ENV: Record<AdVariant, string | undefined> = {
  leaderboard: process.env.NEXT_PUBLIC_AD_SLOT_LEADERBOARD,
  "in-article": process.env.NEXT_PUBLIC_AD_SLOT_IN_ARTICLE,
  sidebar: process.env.NEXT_PUBLIC_AD_SLOT_SIDEBAR,
  footer: process.env.NEXT_PUBLIC_AD_SLOT_FOOTER ?? process.env.NEXT_PUBLIC_AD_SLOT_LEADERBOARD,
};

/** Reserved box per variant: 320×100 → 728×90 (≥768px) → 970×90 (≥1024px); 336×280; 300×600 at ≥1200px only. */
const BOX: Record<AdVariant, string> = {
  leaderboard: "h-[100px] w-[320px] md:h-[90px] md:w-[728px] lg:w-[970px]",
  footer: "h-[100px] w-[320px] md:h-[90px] md:w-[728px] lg:w-[970px]",
  "in-article": "h-[280px] w-full max-w-[336px]",
  sidebar: "h-[600px] w-[300px]",
};

const client = process.env.NEXT_PUBLIC_ADSENSE_CLIENT;
const enabled = process.env.NEXT_PUBLIC_ADS_ENABLED === "true" && Boolean(client);

function loaded() {
  return new Promise<void>((resolve) => {
    if (document.readyState === "complete") return resolve();
    window.addEventListener("load", () => resolve(), { once: true });
  });
}

export function AdSlot({ variant, className }: { variant: AdVariant; className?: string }) {
  const slot = SLOT_ENV[variant];
  const ref = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!enabled || !slot || !ref.current) return;
    let io: IntersectionObserver | null = null;
    let cancelled = false;
    loaded().then(() => {
      if (cancelled || !ref.current) return;
      io = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            io?.disconnect();
            setShow(true);
          }
        },
        { rootMargin: "200px 0px" },
      );
      io.observe(ref.current);
    });
    return () => {
      cancelled = true;
      io?.disconnect();
    };
  }, [slot]);

  useEffect(() => {
    if (!show) return;
    try {
      const w = window as unknown as { adsbygoogle?: unknown[] };
      (w.adsbygoogle = w.adsbygoogle || []).push({});
    } catch {
      /* ad blockers and network errors leave the reserved box empty */
    }
  }, [show]);

  if (!enabled || !slot) return null;
  const outer = variant === "sidebar" ? "hidden min-[1200px]:block sticky top-4" : "flex justify-center";
  return (
    <aside aria-label="Advertisement" className={cn(outer, "my-6", className)}>
      <div>
        <p className="mb-1 text-xs uppercase tracking-wide text-muted-foreground">Advertisement</p>
        <div ref={ref} className={cn("overflow-hidden bg-surface", BOX[variant])}>
          {show ? (
            <>
              <Script id="adsbygoogle-js" src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}`} strategy="lazyOnload" crossOrigin="anonymous" />
              <ins className="adsbygoogle block h-full w-full" data-ad-client={client} data-ad-slot={slot} />
            </>
          ) : null}
        </div>
      </div>
    </aside>
  );
}
