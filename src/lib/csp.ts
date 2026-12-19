/**
 * Content Security Policy, built at build time from the same NEXT_PUBLIC_* settings that switch on
 * Google Analytics and AdSense, so only the hosts of enabled features are allowed.
 *
 * Scripts allow 'unsafe-inline': Next.js streams its page data as inline scripts, and the alternative
 * (a per-request nonce) would force every page to render dynamically and lose static/ISR caching.
 * Everything else is locked down: no plugins, no <base> hijacking, forms post only to us and to the
 * Stripe and Google pages we redirect to, and no other site can frame these pages.
 */
type Env = Record<string, string | undefined>;

const GA = {
  script: ["https://www.googletagmanager.com"],
  connect: ["https://*.google-analytics.com", "https://*.analytics.google.com", "https://*.googletagmanager.com"],
  img: [] as string[], // covered by img-src https:
};
// AdSense serves from a changing set of Google hosts; these are the ones Google documents for CSP.
const ADS = {
  script: ["https://pagead2.googlesyndication.com", "https://*.googlesyndication.com", "https://*.doubleclick.net", "https://*.google.com", "https://*.gstatic.com", "https://*.adtrafficquality.google"],
  connect: ["https://*.googlesyndication.com", "https://*.doubleclick.net", "https://*.google.com", "https://*.adtrafficquality.google"],
  frame: ["https://*.googlesyndication.com", "https://*.doubleclick.net", "https://*.google.com", "https://*.adtrafficquality.google"],
};

export function contentSecurityPolicy(env: Env = process.env): string {
  const ga = Boolean(env.NEXT_PUBLIC_GA_ID);
  const ads = env.NEXT_PUBLIC_ADS_ENABLED === "true" && Boolean(env.NEXT_PUBLIC_ADSENSE_CLIENT);
  const dev = env.NODE_ENV === "development";
  const uniq = (xs: string[]) => [...new Set(xs)].join(" ");

  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", ...(dev ? ["'unsafe-eval'"] : []), ...(ga ? GA.script : []), ...(ads ? ADS.script : [])],
    "style-src": ["'self'", "'unsafe-inline'"],
    // Logos (R2), admin previews of candidate logos from firm websites, and ad creatives.
    "img-src": ["'self'", "data:", "blob:", "https:"],
    "font-src": ["'self'", "data:"],
    "connect-src": ["'self'", ...(dev ? ["ws:"] : []), ...(ga ? GA.connect : []), ...(ads ? ADS.connect : [])],
    // YouTube's privacy-enhanced player, for videos embedded in articles.
    "frame-src": ["https://www.youtube-nocookie.com", ...(ads ? ADS.frame : [])],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    // Checkout and the billing portal answer a form post with a redirect to Stripe; Google sign-in to Google.
    "form-action": ["'self'", "https://checkout.stripe.com", "https://billing.stripe.com", "https://accounts.google.com"],
    "frame-ancestors": ["'self'"],
    "manifest-src": ["'self'"],
    "worker-src": ["'self'", "blob:"],
  };
  const policy = Object.entries(directives).map(([k, v]) => `${k} ${uniq(v)}`);
  if (!dev) policy.push("upgrade-insecure-requests");
  return policy.join("; ");
}
