import Link from "next/link";
import { StaticPage } from "@/components/static-page";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({ title: "Affiliate Disclaimer", description: "How IdahoLegal.org makes money, whether we earn commissions from links, and why we never take referral fees from lawyers or let payment change listing order.", path: "/affiliate-disclaimer" });

export default function Page() {
  const contact = process.env.CONTACT_EMAIL ?? "info@idaholegal.org";
  return (
    <StaticPage title="Affiliate disclaimer" path="/affiliate-disclaimer" updated="December 18, 2026">
      <p>We want you to know exactly how IdahoLegal.org is paid, so you can judge what you see here.</p>
      <h2>Affiliate links</h2>
      <p>IdahoLegal.org does not currently use affiliate links. We do not earn a commission when you click a link to a provider, a product or another website, or when you buy something there.</p>
      <p>If we add affiliate links in the future, for example to a book, software or service mentioned in an article, we will label each one clearly where it appears, mark it as sponsored for search engines and update this page first. Any recommendation would be one we would make without the commission.</p>
      <h2>How the site is paid for</h2>
      <ul>
        <li><strong>Featured listings:</strong> lawyers and legal service providers can pay $50 a month to appear in a box marked &ldquo;Featured&rdquo;. Our <Link href="/advertising-disclosure">advertising disclosure</Link> explains how these are labeled and limited.</li>
        <li><strong>Display ads:</strong> some pages show ads served by Google, labeled &ldquo;Advertisement&rdquo;. Our <Link href="/privacy">privacy policy</Link> explains the cookies they use and how to opt out.</li>
      </ul>
      <h2>No referral fees</h2>
      <p>IdahoLegal.org is a directory, not a lawyer referral service. We do not recommend particular lawyers, we do not take a fee or a share of fees when you hire someone you found here, and regular listings are sorted alphabetically. Nobody can pay to move up.</p>
      <h2>Questions</h2>
      <p>Email <a href={`mailto:${contact}`}>{contact}</a> or use our <Link href="/contact">contact page</Link>.</p>
    </StaticPage>
  );
}
