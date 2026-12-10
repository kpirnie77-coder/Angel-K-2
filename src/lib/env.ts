/**
 * Configuration checks shared by Admin → Settings, the startup check (instrumentation.ts),
 * /api/health and `npm run preflight`. Results carry setting NAMES only, never values.
 */
import { serviceAccount } from "@/lib/google-reporting";

export type Integration = { name: string; keys: string[]; does: string; optional?: boolean };

/** Each integration: is its configuration present, and what does it turn on? */
export const INTEGRATIONS: Integration[] = [
  { name: "Database", keys: ["DATABASE_URL"], does: "Everything." },
  { name: "Site address", keys: ["NEXT_PUBLIC_SITE_URL"], does: "Canonical links, sitemaps, emails and Stripe return pages." },
  { name: "Sign-in", keys: ["AUTH_SECRET"], does: "Accounts and the admin area." },
  { name: "Admins", keys: ["ADMIN_EMAILS"], does: "Who becomes an admin on first sign-in, and who gets billing alerts." },
  { name: "Google sign-in", keys: ["AUTH_GOOGLE_ID", "AUTH_GOOGLE_SECRET"], does: "A “Sign in with Google” button.", optional: true },
  { name: "Email (Resend)", keys: ["RESEND_API_KEY"], does: "Sign-in links, lead forwarding and notifications." },
  { name: "Stripe payments", keys: ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "STRIPE_PRICE_FEATURED_MONTHLY"], does: "Featured listing purchases." },
  { name: "Scheduled jobs", keys: ["CRON_SECRET"], does: "Billing reconciliation, removal purges, website reads and the blog." },
  { name: "Blog drafting (Claude)", keys: ["ANTHROPIC_API_KEY"], does: "Automatic research and drafts for review.", optional: true },
  { name: "Google Places", keys: ["GOOGLE_PLACES_API_KEY"], does: "“Match on Google” for listings.", optional: true },
  { name: "Yelp", keys: ["YELP_API_KEY"], does: "“Match on Yelp” for listings.", optional: true },
  { name: "Google Analytics", keys: ["NEXT_PUBLIC_GA_ID"], does: "Visitor statistics and conversion events.", optional: true },
  { name: "Google reporting (GA4 Data API)", keys: ["GOOGLE_SERVICE_ACCOUNT_JSON", "GA4_PROPERTY_ID"], does: "Organic sessions on the dashboard. Add the service account as a Viewer on the GA4 property.", optional: true },
  { name: "Google Search Console", keys: ["GOOGLE_SERVICE_ACCOUNT_JSON", "SEARCH_CONSOLE_SITE"], does: "Pages shown in Google Search on the dashboard. Add the service account as a user on the property.", optional: true },
  { name: "Google ads (AdSense)", keys: ["NEXT_PUBLIC_ADSENSE_CLIENT"], does: "Display ads and ads.txt.", optional: true },
  { name: "IndexNow", keys: ["INDEXNOW_KEY"], does: "Tells Bing and others about new articles.", optional: true },
  { name: "Newsletter webhook", keys: ["NEWSLETTER_WEBHOOK_URL"], does: "Sends each new article to your email provider.", optional: true },
  { name: "Newsletter (built in)", keys: ["MAILING_ADDRESS"], does: "Double opt-in signup and one email per new article (with NEWSLETTER_ENABLED=true). The postal address appears in every newsletter, as US law requires.", optional: true },
  { name: "Image storage (Cloudflare R2)", keys: ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET", "NEXT_PUBLIC_IMAGE_HOST"], does: "Saves approved logos and serves them resized.", optional: true },
];

/** Settings without which the site can't run safely at all: production refuses to start without them. */
export const CRITICAL_KEYS = ["DATABASE_URL", "NEXT_PUBLIC_SITE_URL", "AUTH_SECRET"] as const;

export type Problem = { key: string; level: "error" | "warning"; message: string };
type Env = Record<string, string | undefined>;

const isUrl = (v: string, https: boolean) => {
  try {
    const u = new URL(v);
    return https ? u.protocol === "https:" : u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
};
const EMAIL = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;

/** Format checks for values that are set. Missing optional settings are not problems. */
export function checkEnv(env: Env = process.env, production = env.NODE_ENV === "production"): Problem[] {
  const out: Problem[] = [];
  const err = (key: string, message: string) => out.push({ key, level: "error", message });
  const warn = (key: string, message: string) => out.push({ key, level: "warning", message });
  const v = (k: string) => env[k]?.trim() || "";

  for (const i of INTEGRATIONS) {
    const missing = i.keys.filter((k) => !v(k));
    if (i.optional ? missing.length > 0 && missing.length < i.keys.length : missing.length > 0) {
      for (const k of missing) (i.optional ? warn : err)(k, `${i.name}: ${k} is not set.`);
    }
  }

  if (v("DATABASE_URL") && !/^postgres(ql)?:\/\//.test(v("DATABASE_URL"))) err("DATABASE_URL", "DATABASE_URL must start with postgresql://.");
  const site = v("NEXT_PUBLIC_SITE_URL");
  if (site) {
    const local = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(site);
    if (!isUrl(site, production && !local)) err("NEXT_PUBLIC_SITE_URL", production ? "NEXT_PUBLIC_SITE_URL must be an https:// address." : "NEXT_PUBLIC_SITE_URL must be a full URL.");
    else if (site.endsWith("/")) err("NEXT_PUBLIC_SITE_URL", "NEXT_PUBLIC_SITE_URL must not end with a slash.");
    else if (production && local) warn("NEXT_PUBLIC_SITE_URL", "NEXT_PUBLIC_SITE_URL points at localhost: fine for a local check, wrong for the live site.");
  }
  if (v("AUTH_SECRET") && v("AUTH_SECRET").length < 32) err("AUTH_SECRET", "AUTH_SECRET must be at least 32 characters (run: npx auth secret).");
  if (v("CRON_SECRET") && v("CRON_SECRET").length < 16) err("CRON_SECRET", "CRON_SECRET must be at least 16 characters.");
  const admins = v("ADMIN_EMAILS").split(",").map((s) => s.trim()).filter(Boolean);
  if (admins.some((a) => !EMAIL.test(a))) err("ADMIN_EMAILS", "ADMIN_EMAILS must be a comma-separated list of email addresses.");
  const from = v("EMAIL_FROM");
  if (from && !EMAIL.test(from.replace(/^.*<([^>]+)>\s*$/, "$1"))) err("EMAIL_FROM", "EMAIL_FROM must be an address, e.g. IdahoLegal.org <hello@idaholegal.org>.");
  if (!v("CONTACT_EMAIL")) warn("CONTACT_EMAIL", "CONTACT_EMAIL is not set: contact-form messages are kept in Admin → Leads & messages but nobody is emailed.");
  else if (!EMAIL.test(v("CONTACT_EMAIL"))) err("CONTACT_EMAIL", "CONTACT_EMAIL must be an email address.");

  const sk = v("STRIPE_SECRET_KEY");
  if (sk && !/^(sk|rk)_(test|live)_/.test(sk)) err("STRIPE_SECRET_KEY", "STRIPE_SECRET_KEY must start with sk_live_, sk_test_ or rk_.");
  if (sk && production && /_test_/.test(sk)) warn("STRIPE_SECRET_KEY", "Stripe is in test mode: purchases are not real.");
  if (v("STRIPE_WEBHOOK_SECRET") && !v("STRIPE_WEBHOOK_SECRET").startsWith("whsec_")) err("STRIPE_WEBHOOK_SECRET", "STRIPE_WEBHOOK_SECRET must start with whsec_.");
  for (const k of ["STRIPE_PRICE_FEATURED_MONTHLY", "STRIPE_PRICE_FEATURED_ANNUAL"]) {
    if (v(k) && !v(k).startsWith("price_")) err(k, `${k} must be a Stripe price id (price_…).`);
  }
  if (v("FEATURE_ANNUAL_PRICE") === "true" && !v("STRIPE_PRICE_FEATURED_ANNUAL")) err("STRIPE_PRICE_FEATURED_ANNUAL", "The annual plan is switched on but STRIPE_PRICE_FEATURED_ANNUAL is not set.");

  if (v("GOOGLE_SERVICE_ACCOUNT_JSON") && !serviceAccount(v("GOOGLE_SERVICE_ACCOUNT_JSON"))) err("GOOGLE_SERVICE_ACCOUNT_JSON", "GOOGLE_SERVICE_ACCOUNT_JSON isn't a service-account key (JSON or base64 JSON with client_email and private_key).");
  if (v("GA4_PROPERTY_ID") && !/^\d+$/.test(v("GA4_PROPERTY_ID"))) err("GA4_PROPERTY_ID", "GA4_PROPERTY_ID is the numeric property id, not the G- measurement id.");
  if (v("NEXT_PUBLIC_GA_ID") && !/^G-[A-Z0-9]+$/.test(v("NEXT_PUBLIC_GA_ID"))) err("NEXT_PUBLIC_GA_ID", "NEXT_PUBLIC_GA_ID must look like G-XXXXXXX.");
  if (v("NEXT_PUBLIC_ADSENSE_CLIENT") && !/^ca-pub-\d+$/.test(v("NEXT_PUBLIC_ADSENSE_CLIENT"))) err("NEXT_PUBLIC_ADSENSE_CLIENT", "NEXT_PUBLIC_ADSENSE_CLIENT must look like ca-pub-1234567890.");
  if (v("NEXT_PUBLIC_ADS_ENABLED") === "true" && !v("NEXT_PUBLIC_ADSENSE_CLIENT")) err("NEXT_PUBLIC_ADSENSE_CLIENT", "Ads are switched on but NEXT_PUBLIC_ADSENSE_CLIENT is not set.");
  const img = v("NEXT_PUBLIC_IMAGE_HOST");
  if (img && (!isUrl(img, production) || img.endsWith("/"))) err("NEXT_PUBLIC_IMAGE_HOST", "NEXT_PUBLIC_IMAGE_HOST must be a full https:// address without a trailing slash.");
  if (v("NEWSLETTER_WEBHOOK_URL") && !isUrl(v("NEWSLETTER_WEBHOOK_URL"), production)) err("NEWSLETTER_WEBHOOK_URL", "NEWSLETTER_WEBHOOK_URL must be an https:// address.");
  if (v("NEWSLETTER_WEBHOOK_URL") && !v("NEWSLETTER_WEBHOOK_SECRET")) warn("NEWSLETTER_WEBHOOK_SECRET", "The newsletter webhook has no signing secret.");
  if (v("LANDING_PHONE") && v("LANDING_PHONE").replace(/\D/g, "").length < 10) err("LANDING_PHONE", "LANDING_PHONE must be a full phone number.");
  if (v("NEWSLETTER_ENABLED") === "true") {
    if (!v("MAILING_ADDRESS")) err("MAILING_ADDRESS", "The newsletter is switched on but MAILING_ADDRESS (a postal address for every newsletter) is not set, so signup stays hidden.");
    if (!v("RESEND_API_KEY")) err("RESEND_API_KEY", "The newsletter is switched on but email isn't set up (RESEND_API_KEY).");
    if (v("NEWSLETTER_WEBHOOK_URL")) warn("NEWSLETTER_WEBHOOK_URL", "Both the built-in newsletter and the newsletter webhook are on: subscribers of both lists get each article.");
  }
  if (v("SHOW_THIRD_PARTY_RATINGS") === "true") warn("SHOW_THIRD_PARTY_RATINGS", "Third-party ratings are on. Google ratings show with the official Google Maps logo; Yelp ratings stay hidden until its official assets are added (YELP_ASSETS_READY in ratings-elsewhere.tsx).");
  return out;
}

/** Throws in production when a critical setting is missing or malformed. Other problems are logged. */
export function assertProductionEnv(env: Env = process.env) {
  const problems = checkEnv(env, true);
  const fatal = problems.filter((p) => p.level === "error" && (CRITICAL_KEYS as readonly string[]).includes(p.key));
  for (const p of problems) (p.level === "error" ? console.error : console.warn)(`[config] ${p.message}`);
  if (fatal.length) throw new Error(`Refusing to start: ${fatal.map((p) => p.key).join(", ")} missing or invalid. Run npm run preflight.`);
}
