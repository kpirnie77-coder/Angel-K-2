import { StaticPage } from "@/components/static-page";
import { pageMetadata } from "@/lib/seo";
import Link from "next/link";

export const metadata = pageMetadata({ title: "About IdahoLegal.org", description: "IdahoLegal.org is an independent, statewide directory of Idaho attorneys, law firms and legal service providers. Learn how listings are sourced and how the site is funded.", path: "/about" });

export default function Page() {
  return (
    <StaticPage title="About IdahoLegal.org" path="/about">
      <p>IdahoLegal.org is an independent directory of attorneys, law firms and legal service providers in Idaho, organized by region, county, city and practice area.</p>
      <h2>Where listings come from</h2>
      <p>We build listings from public records and official sources, such as the Idaho State Bar&apos;s public attorney roster, providers&apos; own websites and official business-data services. Every listing shows the sources we used and the date we last checked them. We never invent listings, ratings, reviews or credentials, and we do not copy content from other directories.</p>
      <h2 id="bot">Our website reader (IdahoLegalBot)</h2>
      <p>To keep listings current, IdahoLegalBot reads the home page of a listed provider&apos;s own website at most once every 90 days. It identifies itself as <code>IdahoLegalBot</code>, follows each site&apos;s robots.txt, pauses between requests, and records only facts such as practice areas and office hours, with a link to the page it read. To opt out, disallow <code>IdahoLegalBot</code> in your robots.txt or ask us to remove your listing.</p>
      <h2>What we are not</h2>
      <p>We are not a law firm, we do not give legal advice and we are not a lawyer referral service. Regular listings are sorted alphabetically. See our <Link href="/disclaimer">disclaimer</Link>.</p>
      <h2>How the site is paid for</h2>
      <p>Providers can buy a clearly labeled featured placement, and some pages show advertising. Neither changes the order of regular listings. Read our <Link href="/advertising-disclosure">advertising disclosure</Link> and <Link href="/editorial-policy">editorial policy</Link>.</p>
      <h2>Corrections and removal</h2>
      <p>Every listing has links to claim it, correct it or remove it. Removal requests are honored without argument.</p>
    </StaticPage>
  );
}
