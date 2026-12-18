import Link from "next/link";
import { SITE_DISCLAIMER } from "@/data/disclaimers";
import { CookieSettingsButton } from "@/components/analytics/consent-banner";
import { trackingConfigured } from "@/lib/consent";
import { newsletterEnabled } from "@/lib/newsletter";

const GROUPS = [
  { title: "Directory", links: [["/lawyers", "Lawyers by location"], ["/#practice-areas", "Practice areas"], ["/law-firms", "Law firms"], ["/legal-services", "Legal services"], ["/search", "Search"]] },
  { title: "For providers", links: [["/advertise", "Featured listings"], ["/advertising-disclosure", "Advertising disclosure"], ["/dashboard", "Provider dashboard"]] },
  { title: "About", links: [["/about", "About us"], ["/editorial-policy", "Editorial policy"], ["/blog#newsletter", "Email newsletter"], ["/contact", "Contact"], ["/sitemap", "Site map"]] },
  { title: "Legal", links: [["/terms", "Terms of use"], ["/privacy", "Privacy policy"], ["/disclaimer", "Disclaimer"], ["/dmca", "DMCA and copyright"], ["/affiliate-disclaimer", "Affiliate disclaimer"], ["/accessibility", "Accessibility"]] },
] as const;

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-border bg-surface">
      <div className="mx-auto max-w-6xl px-4 py-10">
        <Link href="/" className="mb-8 inline-flex rounded-md bg-white px-3 py-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- small static brand file, already sized */}
          <img src="/brand/logo.webp" alt="IdahoLegal.org, Idaho Legal Web Directory, home" width={497} height={144} loading="lazy" className="h-14 w-auto" />
        </Link>
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {GROUPS.map((g) => (
            <nav key={g.title} aria-label={g.title}>
              <h2 className="mb-2 text-base font-bold">{g.title}</h2>
              <ul className="space-y-1">
                {g.links.filter(([href]) => href !== "/blog#newsletter" || newsletterEnabled()).map(([href, label]) => (
                  <li key={href}>
                    <Link href={href} className="link">
                      {label}
                    </Link>
                  </li>
                ))}
                {g.title === "Legal" && trackingConfigured() ? (
                  <li>
                    <CookieSettingsButton />
                  </li>
                ) : null}
              </ul>
            </nav>
          ))}
        </div>
        <p className="mt-8 max-w-3xl text-sm text-muted-foreground">{SITE_DISCLAIMER}</p>
        <p className="mt-2 text-sm text-muted-foreground">© {new Date().getFullYear()} IdahoLegal.org</p>
      </div>
    </footer>
  );
}
