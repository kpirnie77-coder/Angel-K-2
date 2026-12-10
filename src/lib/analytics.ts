"use client";

import { track as vercelTrack } from "@vercel/analytics";

type Gtag = (...args: unknown[]) => void;

/** GA4 event (if gtag is on the page) plus a Vercel Analytics custom event. Never throws. */
export function track(name: "lead_submit" | "call_click" | "featured_purchase" | "begin_checkout" | (string & {}), params: Record<string, string | number | undefined> = {}) {
  try {
    (window as unknown as { gtag?: Gtag }).gtag?.("event", name, params);
    const flat = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined)) as Record<string, string | number>;
    vercelTrack(name, flat);
  } catch {
    /* analytics must never break the page */
  }
}
