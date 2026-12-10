"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { CONSENT_KEY, CONSENT_REGIONS, GEO_COOKIE, consentState, type ConsentChoice } from "@/lib/consent";

const OPEN_EVENT = "open-cookie-settings";

function readGeo() {
  return document.cookie.match(new RegExp(`(?:^|; )${GEO_COOKIE}=([A-Z]{2})`))?.[1] ?? null;
}

/**
 * Cookie choices. Shown on first visit in the EEA, UK and Switzerland (from the
 * geo cookie the middleware sets), and to anyone from "Cookie settings" in the
 * footer. It sits at the top of the page in the normal flow, so it never covers
 * focused content, and it isn't a modal: the page stays usable.
 */
export function ConsentBanner() {
  const [open, setOpen] = useState(false);
  const [choose, setChoose] = useState(false);
  const [saved, setSaved] = useState<ConsentChoice | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let stored: ConsentChoice | null = null;
    try {
      stored = JSON.parse(localStorage.getItem(CONSENT_KEY) ?? "null");
    } catch {}
    setSaved(stored);
    const geo = readGeo();
    if (!stored && geo && CONSENT_REGIONS.includes(geo)) setOpen(true);
    const onOpen = () => {
      opener.current = document.activeElement as HTMLElement | null;
      setOpen(true);
      setChoose(true);
      requestAnimationFrame(() => heading.current?.focus());
    };
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  const save = (c: ConsentChoice) => {
    try {
      localStorage.setItem(CONSENT_KEY, JSON.stringify(c));
    } catch {}
    (window as unknown as { gtag?: (...a: unknown[]) => void }).gtag?.("consent", "update", consentState(c));
    setSaved(c);
    setOpen(false);
    setChoose(false);
    opener.current?.focus();
  };

  if (!open) return null;
  return (
    <section aria-labelledby="cookie-h" className="border-b-2 border-border bg-surface">
      <div className="mx-auto max-w-6xl px-4 py-4">
        <h2 id="cookie-h" ref={heading} tabIndex={-1} className="text-lg font-bold">
          Cookie choices
        </h2>
        <p className="mt-1 max-w-3xl">
          We use cookies for analytics and, on some pages, for ads from Google. You can accept them, reject them, or choose. The directory works the same either way. <Link href="/privacy" className="link">Privacy policy</Link>
        </p>
        {choose ? (
          <form
            className="mt-3 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              save({ analytics: fd.get("analytics") === "on", ads: fd.get("ads") === "on" });
            }}
          >
            <fieldset>
              <legend className="font-semibold">Allow these cookies</legend>
              <div className="mt-2 flex items-start gap-3">
                <input id="ck-analytics" name="analytics" type="checkbox" defaultChecked={saved?.analytics ?? false} className="mt-1 h-6 w-6 shrink-0" />
                <label htmlFor="ck-analytics">Analytics: counts visits so we can see which pages help people (Google Analytics).</label>
              </div>
              <div className="mt-2 flex items-start gap-3">
                <input id="ck-ads" name="ads" type="checkbox" defaultChecked={saved?.ads ?? false} className="mt-1 h-6 w-6 shrink-0" />
                <label htmlFor="ck-ads">Advertising: lets Google personalize and measure ads.</label>
              </div>
            </fieldset>
            <Button type="submit">Save my choices</Button>
          </form>
        ) : null}
        <div className="mt-3 flex flex-wrap gap-3">
          <Button type="button" onClick={() => save({ analytics: true, ads: true })}>
            Accept all
          </Button>
          <Button type="button" onClick={() => save({ analytics: false, ads: false })}>
            Reject all
          </Button>
          {!choose ? (
            <Button type="button" variant="outline" onClick={() => setChoose(true)}>
              Choose
            </Button>
          ) : null}
        </div>
      </div>
    </section>
  );
}

export function CookieSettingsButton() {
  return (
    <button type="button" className="link text-left" onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}>
      Cookie settings
    </button>
  );
}
