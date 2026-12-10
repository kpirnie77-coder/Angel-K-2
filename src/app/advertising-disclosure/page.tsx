import { StaticPage } from "@/components/static-page";
import { FEATURED_DISCLOSURE } from "@/data/disclaimers";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({ title: "Advertising Disclosure", description: "How featured listings and display ads work on IdahoLegal.org: what is paid, how it is labeled, and why organic listing order is never for sale.", path: "/advertising-disclosure" });

export default function Page() {
  return (
    <StaticPage title="Advertising disclosure" path="/advertising-disclosure" updated="December 10, 2026">
      <h2>Featured listings are paid</h2>
      <p>{FEATURED_DISCLOSURE}</p>
      <ul>
        <li>Featured listings appear in a separate box marked &ldquo;Featured&rdquo;, above the regular listings, on the pages the provider paid for.</li>
        <li>Each page has at most three featured positions. They rotate so each gets fair exposure.</li>
        <li>Links in featured listings are marked as sponsored for search engines.</li>
        <li>Each featured listing names the responsible lawyer or firm and its office address, as Idaho Rule of Professional Conduct 7.2 requires.</li>
      </ul>
      <h2>Regular listings are not for sale</h2>
      <p>Regular listings are sorted alphabetically. Nobody can pay to move up, and featured providers get no other ranking advantage.</p>
      <h2>Display advertising</h2>
      <p>Some pages show ads served by Google. Ads are labeled &ldquo;Advertisement&rdquo; and are kept off checkout, account and claim pages and off pages with very few listings. See our privacy policy for how ad cookies work and how to opt out.</p>
    </StaticPage>
  );
}
