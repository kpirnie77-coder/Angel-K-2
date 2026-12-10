"use client";

import { useSearchParams } from "next/navigation";

const MESSAGES: Record<string, string> = {
  confirmed: "Thanks, your email is confirmed. We'll read your review and publish it if it meets our review policy, usually within two business days.",
  expired: "That confirmation link has expired. Please write the review again.",
};

/** Status from the review-confirmation redirect, read on the client so the listing page stays static. */
export function ReviewQueryStatus() {
  const msg = MESSAGES[useSearchParams().get("review") ?? ""];
  if (!msg) return null;
  return (
    <p role="status" className="mt-3 rounded-lg border-2 border-success p-3 font-semibold">
      {msg}
    </p>
  );
}
