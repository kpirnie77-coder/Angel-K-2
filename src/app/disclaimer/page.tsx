import { StaticPage } from "@/components/static-page";
import { SITE_DISCLAIMER, LISTING_DISCLAIMER } from "@/data/disclaimers";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({ title: "Disclaimer", description: "IdahoLegal.org is a directory, not a law firm or lawyer referral service, and does not provide legal advice. Listings are not endorsements.", path: "/disclaimer" });

export default function Page() {
  return (
    <StaticPage title="Disclaimer" path="/disclaimer" updated="December 10, 2026">
      <p><strong>{SITE_DISCLAIMER}</strong></p>
      <h2>Listings</h2>
      <p>{LISTING_DISCLAIMER}</p>
      <h2>Attorney advertising</h2>
      <p>Featured listings and any provider-supplied text are attorney advertising under the Idaho Rules of Professional Conduct. We do not describe any lawyer as a &ldquo;specialist&rdquo; or &ldquo;expert&rdquo;, and nothing on this site promises or predicts a result in any matter.</p>
      <h2>Articles</h2>
      <p>Blog articles give general information about Idaho law. They are not legal advice and may not reflect the latest changes in the law. Talk with a lawyer licensed in Idaho about your situation.</p>
      <h2>Accuracy</h2>
      <p>We work to keep information current, but providers move, change phone numbers and change what they do. Please confirm details directly with the provider, and use the &ldquo;Report incorrect information&rdquo; link on any listing to tell us about an error.</p>
    </StaticPage>
  );
}
