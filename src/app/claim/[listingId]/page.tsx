import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { ButtonLink } from "@/components/ui/button";
import { prisma } from "@/lib/db";
import { claimListing, requestRemoval } from "@/app/owner-actions";
import { ClaimForm, RemovalForm } from "./forms";

export const metadata: Metadata = { title: "Claim or remove a listing", robots: { index: false, follow: false } };

type Props = { params: Promise<{ listingId: string }>; searchParams: Promise<{ action?: string }> };

export default async function ClaimPage({ params, searchParams }: Props) {
  const { listingId } = await params;
  const remove = (await searchParams).action === "remove";
  const org = await prisma.organization.findUnique({ where: { id: listingId } });
  if (!org) notFound();
  const session = await auth();
  const path = `/claim/${org.id}${remove ? "?action=remove" : ""}`;

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: org.name, href: `/listing/${org.slug}` }, { name: remove ? "Remove" : "Claim", href: path }]} />
      <h1 className="mt-4 text-3xl font-bold">{remove ? `Remove ${org.name}` : `Claim ${org.name}`}</h1>

      {remove ? (
        <div className="mt-4 space-y-3 text-lg">
          <p>If you are this provider and don&apos;t want to be listed, we&apos;ll remove the listing. You don&apos;t need to give a reason.</p>
          <ul className="list-disc space-y-1 pl-6">
            <li>The listing disappears from the site as soon as you submit.</li>
            <li>It&apos;s permanently deleted, with everything we derived from it, after 14 days.</li>
            <li>We keep a minimal record so future imports never add it back.</li>
          </ul>
        </div>
      ) : (
        <div className="mt-4 space-y-3 text-lg">
          <p>Claiming is free. Once your claim is approved you can correct your details and, if you choose, buy a featured placement.</p>
          <p>We verify claims by email. If your sign-in email is on your firm&apos;s website domain, approval is instant; otherwise we review it, usually within two business days.</p>
        </div>
      )}

      <div className="mt-8">
        {!session?.user ? (
          <div className="rounded-lg border border-border bg-surface p-4">
            <p className="font-semibold">First, sign in so we can verify your email address.</p>
            <ButtonLink href={`/signin?callbackUrl=${encodeURIComponent(path)}`} className="mt-3">
              Sign in to continue
            </ButtonLink>
          </div>
        ) : remove ? (
          <RemovalForm action={requestRemoval.bind(null, org.id)} defaultName={session.user.name ?? undefined} />
        ) : org.isClaimed ? (
          <p className="rounded-lg border border-border bg-surface p-4">
            This listing has already been claimed. If that&apos;s a mistake, <Link href={`/contact?listing=${org.slug}`} className="link">contact us</Link>.
          </p>
        ) : (
          <ClaimForm action={claimListing.bind(null, org.id)} />
        )}
      </div>
      {!remove ? (
        <p className="mt-8">
          Not yours, and want it gone instead? <Link href={`/claim/${org.id}?action=remove`} className="link">Remove this listing</Link>.
        </p>
      ) : null}
    </div>
  );
}
