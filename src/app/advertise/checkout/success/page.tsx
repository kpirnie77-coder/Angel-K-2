import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { stripe, stripeConfigured } from "@/lib/stripe";
import { describeScope, scopePath } from "@/lib/featured";
import type { SlotScopeType } from "@prisma/client";
import { TrackOnce } from "@/components/analytics/analytics";

export const metadata: Metadata = { title: "Thank you", robots: { index: false, follow: false } };

export default async function CheckoutSuccess({ searchParams }: { searchParams: Promise<{ session_id?: string }> }) {
  const { session_id } = await searchParams;
  let where: { label: string; path: string } | null = null;
  let purchase: { id: string; value: number } | null = null;
  if (session_id && stripeConfigured()) {
    try {
      const s = await stripe().checkout.sessions.retrieve(session_id);
      if (s.status === "complete" && s.metadata?.scopeType) {
        const scope = { scopeType: s.metadata.scopeType as SlotScopeType, scopeId: s.metadata.scopeId ?? "idaho" };
        where = { label: await describeScope(scope), path: scopePath(scope) };
        purchase = { id: s.id, value: (s.amount_total ?? 5000) / 100 };
      }
    } catch {
      where = null;
    }
  }
  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="text-3xl font-bold">Thank you. Your featured listing is being activated</h1>
      <p role="status" className="mt-4 text-lg">
        Payment received. Activation usually takes less than a minute{where ? <>, and your listing will appear in the Featured box on <Link href={where.path} className="link">{where.label}</Link></> : ""}. We&apos;ve emailed you a receipt.
      </p>
      <p className="mt-4 text-lg">You can update your card or cancel any time from your dashboard.</p>
      {purchase ? <TrackOnce name="featured_purchase" params={{ transaction_id: purchase.id, value: purchase.value, currency: "USD" }} dedupeKey={purchase.id} /> : null}
      <ButtonLink href="/dashboard" className="mt-6">
        Go to your dashboard
      </ButtonLink>
    </div>
  );
}
