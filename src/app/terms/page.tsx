import Link from "next/link";
import { StaticPage } from "@/components/static-page";
import { SITE_DISCLAIMER } from "@/data/disclaimers";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({ title: "Terms of Use", description: "Terms for using IdahoLegal.org, including listing claims, featured-listing subscriptions, acceptable use and limits of liability.", path: "/terms" });

export default function Page() {
  return (
    <StaticPage title="Terms of use" path="/terms" updated="December 18, 2026">
      <p>By using IdahoLegal.org you agree to these terms.</p>
      <h2>Not legal advice</h2>
      <p>{SITE_DISCLAIMER}</p>
      <h2>Listings and claims</h2>
      <p>If you claim a listing, you confirm that you are authorized to act for that lawyer or business. Content you submit must be accurate and must comply with the Idaho Rules of Professional Conduct, including Rules 7.1 to 7.4. We may edit or remove content that does not.</p>
      <h2>Featured listing subscriptions</h2>
      <p>Featured listings cost $50 per month, billed in advance by Stripe until you cancel. You can cancel at any time in your dashboard; placement continues until the end of the paid period. Featured placement does not guarantee leads, exclusivity or any outcome. If your placement is unavailable for more than 48 hours in a billing period, we automatically refund the share of that period it was unavailable.</p>
      <h2>Acceptable use</h2>
      <p>Do not scrape the site in bulk, submit false information, impersonate anyone or use the site to send unsolicited marketing.</p>
      <h2>Copyright</h2>
      <p>Site design, articles and compilations are owned by IdahoLegal.org. If you submit content, you confirm you have the right to use it and let us show it on the site. To report content that infringes your copyright, follow our <Link href="/dmca">DMCA and copyright policy</Link>.</p>
      <h2>Limits of liability</h2>
      <p>The site is provided as is. To the extent the law allows, we are not liable for decisions made based on directory information or for the services of any listed provider.</p>
      <h2>Governing law</h2>
      <p>These terms are governed by the laws of the State of Idaho.</p>
    </StaticPage>
  );
}
