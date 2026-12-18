import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { JsonLd } from "@/components/json-ld";
import { themeInitScript } from "@/components/theme-toggle";
import { OG_IMAGE, siteJsonLd, SITE_NAME } from "@/lib/seo";
import { consentInitScript, trackingConfigured } from "@/lib/consent";
import { SiteAnalytics } from "@/components/analytics/analytics";
import { ConsentBanner } from "@/components/analytics/consent-banner";
import { AutoAds } from "@/components/ads/auto-ads";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://idaholegal.org"),
  title: { default: `${SITE_NAME} — Find Idaho Lawyers, Law Firms & Legal Services`, template: `%s | ${SITE_NAME}` },
  description: "A statewide directory of Idaho attorneys, law firms and legal service providers, organized by city, county and practice area.",
  applicationName: SITE_NAME,
  openGraph: { siteName: SITE_NAME, type: "website", locale: "en_US", images: [OG_IMAGE] },
  twitter: { card: "summary_large_image", images: [OG_IMAGE.url] },
  // Lets AdSense confirm the site belongs to the account, before any ads are switched on.
  ...(process.env.NEXT_PUBLIC_ADSENSE_CLIENT ? { other: { "google-adsense-account": process.env.NEXT_PUBLIC_ADSENSE_CLIENT } } : {}),
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0e131b" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-US" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        {/* Consent Mode defaults must exist before any Google tag loads. */}
        {trackingConfigured() ? <script dangerouslySetInnerHTML={{ __html: consentInitScript }} /> : null}
      </head>
      <body className="flex min-h-screen flex-col">
        <a
          href="#main"
          className="sr-only z-50 rounded-md bg-primary px-4 py-3 font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          Skip to main content
        </a>
        {trackingConfigured() ? <ConsentBanner /> : null}
        <SiteHeader />
        <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
          {children}
        </main>
        <SiteFooter />
        <JsonLd data={siteJsonLd()} />
        <SiteAnalytics vercel={process.env.VERCEL === "1"} />
        <AutoAds />
      </body>
    </html>
  );
}
