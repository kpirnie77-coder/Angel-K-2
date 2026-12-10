import { StaticPage } from "@/components/static-page";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({ title: "Contact IdahoLegal.org", description: "Contact IdahoLegal.org to correct a listing, ask about featured listings, report an accessibility barrier or make a privacy request.", path: "/contact" });

type Props = { searchParams: Promise<{ listing?: string }> };

export default async function Page({ searchParams }: Props) {
  const { listing } = await searchParams;
  const contact = process.env.CONTACT_EMAIL ?? "hello@idaholegal.org";
  const subject = listing ? `Correction for listing: ${listing}` : "Question for IdahoLegal.org";
  return (
    <StaticPage title="Contact us" path="/contact">
      <p><strong>We can&apos;t give legal advice</strong> or tell you which lawyer to hire. For legal help, contact a lawyer in the directory or the Idaho State Bar Lawyer Referral Service.</p>
      <p>
        For corrections, featured listings, accessibility problems or privacy requests, email{" "}
        <a href={`mailto:${contact}?subject=${encodeURIComponent(subject)}`}>{contact}</a>
        {listing ? " (the listing name is filled in for you)" : ""}.
      </p>
      {/* TODO(PHASE-5): on-site contact form with spam protection, stored and routed by topic. */}
      <p>To remove your own listing, use the &ldquo;Remove this listing&rdquo; link on the listing page.</p>
    </StaticPage>
  );
}
