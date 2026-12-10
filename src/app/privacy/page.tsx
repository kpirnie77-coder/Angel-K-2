import { StaticPage } from "@/components/static-page";
import { pageMetadata } from "@/lib/seo";
import { CookieSettingsButton } from "@/components/analytics/consent-banner";
import { trackingConfigured } from "@/lib/consent";
import Link from "next/link";
import { PrivacyRequestForm, PrivacyVerifyPanel } from "./privacy-forms";

export const metadata = pageMetadata({ title: "Privacy Policy", description: "What IdahoLegal.org collects, how cookies and Google advertising work on this site, your choices, and how to have your information removed within 30 days.", path: "/privacy" });

export default async function Page({ searchParams }: { searchParams: Promise<{ request?: string; token?: string }> }) {
  const sp = await searchParams;
  const contact = process.env.CONTACT_EMAIL ?? "hello@idaholegal.org";
  return (
    <StaticPage title="Privacy policy" path="/privacy" updated="December 10, 2026">
      <PrivacyVerifyPanel request={sp.request} token={sp.token} />
      <h2>What we collect</h2>
      <ul>
        <li><strong>Directory data</strong> about businesses and attorneys, from public records and official sources, as described in our editorial policy.</li>
        <li><strong>Account data</strong> if you sign in: your email address and, if you use Google sign-in, your name.</li>
        <li><strong>Messages</strong> you send to a provider or to us through this site, and your consent choice.</li>
        <li><strong>Reviews</strong> you write: the name you choose to show, your rating and review, and your email address, which we use only to confirm the review and never publish. Reviews never confirmed are deleted after 7 days; for rejected reviews we delete the email address after 30 days.</li>
        <li><strong>Newsletter</strong> (if you sign up): your email address, when and on which page you signed up, and when you confirmed. Addresses never confirmed are deleted after 7 days; unsubscribing deletes your address.</li>
        <li><strong>Privacy requests</strong> you send: the request and your email address until it&apos;s completed, then only a one-way scrambled form of the address and a note of what we did.</li>
        <li><strong>Abuse protection:</strong> to limit spam we keep a one-way scrambled (hashed) form of your IP address with messages and reviews, never the address itself.</li>
        <li><strong>Payment data</strong> for featured listings is handled by Stripe. We never see or store full card numbers.</li>
        <li><strong>Usage data</strong> such as pages viewed, collected with cookies and similar technologies, described below.</li>
      </ul>
      <h2>Cookies, analytics and advertising</h2>
      <p>We use Google Analytics and Vercel Analytics to understand how the site is used. Some pages show ads served by Google. Google and its partners use cookies, including the DoubleClick cookie, to serve ads based on your visits to this and other websites.</p>
      <p>You can turn off personalized advertising in <a href="https://adssettings.google.com" rel="noopener">Google&apos;s Ads Settings<span className="sr-only"> (external site)</span></a>, and learn more at <a href="https://policies.google.com/technologies/ads" rel="noopener">How Google uses cookies in advertising<span className="sr-only"> (external site)</span></a>. Visitors in the European Economic Area and the United Kingdom are asked for consent before any advertising or analytics cookies are set.</p>
      <p>We also set a <strong>geo</strong> cookie holding only your two-letter country code, for one day, so we know whether to ask for consent. If you make a cookie choice, it is saved in your browser&apos;s local storage (not sent to us) until you change it. If your browser sends a Global Privacy Control signal, we turn off ad personalization.</p>
      {trackingConfigured() ? (
        <p>
          You can change your choice at any time: <CookieSettingsButton />.
        </p>
      ) : null}
      <p>Third-party vendors on this site: Google (Analytics, Ad Manager or AdSense), Vercel (hosting and analytics), Stripe (payments), Resend (email) and Cloudflare (network and images).</p>
      <h2>How we use information</h2>
      <p>To run the directory, deliver messages you ask us to send, manage provider accounts and billing, prevent abuse and improve the site. We do not sell personal information, and we never buy email lists.</p>
      <h2 id="newsletter">Email newsletter</h2>
      <p>The newsletter sends one email for each new article. You join only by entering your address on the blog and confirming from the email we send; we never add addresses from anywhere else and never buy lists. Every newsletter has a one-click unsubscribe link, and unsubscribing deletes your address from the list. We send it through Resend.</p>
      <h2 id="remove">Remove my information</h2>
      <p>If you are listed and want your listing removed, use the &ldquo;Remove this listing&rdquo; link on your listing. It is hidden from the site immediately and permanently deleted, with the data we derived from it, after 14 days.</p>
      <p>To have us delete the other information we hold about you (messages, reviews, your account or newsletter subscription), or to get a copy of it, use this form. We email you a link to confirm the request is yours, then complete it <strong>within 30 days</strong> of when you sent it and tell you what we did. You can also email <a href={`mailto:${contact}`}>{contact}</a>. We keep a minimal record so future imports do not add you back.</p>
      <PrivacyRequestForm />
      <h2>Contact</h2>
      <p>Questions about privacy: <a href={`mailto:${contact}`}>{contact}</a> or our <Link href="/contact">contact page</Link>.</p>
    </StaticPage>
  );
}
