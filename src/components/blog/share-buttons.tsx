"use client";

import { useState } from "react";
import { Mail } from "lucide-react";
import { BrandIcon } from "@/components/brand-icon";
import { shareLinks } from "@/lib/blog/share";

const item =
  "inline-flex size-11 items-center justify-center rounded-full border border-border text-foreground transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2";

export function ShareButtons({ url, title, summary }: { url: string; title: string; summary?: string | null }) {
  const [note, setNote] = useState("");
  const links = shareLinks({ url, title, summary });
  const external = { target: "_blank", rel: "noopener noreferrer" } as const;

  // Instagram has no web share link: use the phone's share sheet, or copy the link on a computer.
  async function instagram() {
    const phone = window.matchMedia?.("(pointer: coarse)").matches;
    if (phone && "share" in navigator) {
      try {
        await navigator.share({ title, text: summary ?? title, url });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setNote("Link copied. Paste it into your Instagram story, post or bio.");
    } catch {
      setNote(`Copy this link to share on Instagram: ${url}`);
    }
  }

  return (
    <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2" data-share>
      <span className="text-base font-semibold">Share</span>
      <ul className="flex flex-wrap items-center gap-2" aria-label="Share this article">
        <li>
          <a href={links.facebook} {...external} className={`${item} hover:text-[#1877F2]`} aria-label="Share on Facebook (opens in a new window)">
            <BrandIcon name="facebook" />
          </a>
        </li>
        <li>
          <a href={links.x} {...external} className={item} aria-label="Share on X (opens in a new window)">
            <BrandIcon name="x" />
          </a>
        </li>
        <li>
          <a href={links.reddit} {...external} className={`${item} hover:text-[#FF4500]`} aria-label="Share on Reddit (opens in a new window)">
            <BrandIcon name="reddit" />
          </a>
        </li>
        <li>
          <button type="button" onClick={instagram} className={`${item} hover:text-[#E4405F]`} aria-label="Share on Instagram">
            <BrandIcon name="instagram" />
          </button>
        </li>
        <li>
          <a href={links.whatsapp} {...external} className={`${item} hover:text-[#25D366]`} aria-label="Share on WhatsApp (opens in a new window)">
            <BrandIcon name="whatsapp" />
          </a>
        </li>
        <li>
          <a href={links.email} className={item} aria-label="Share by email">
            <Mail size={20} aria-hidden="true" />
          </a>
        </li>
      </ul>
      <p role="status" aria-live="polite" className="w-full text-sm text-muted-foreground empty:hidden">
        {note}
      </p>
    </div>
  );
}
