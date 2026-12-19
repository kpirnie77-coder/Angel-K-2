# Deploying IdahoLegal.org

Step by step, in order. Each step says what to create, which settings it gives you, and how to check
it. Settings go in **Vercel → Project → Settings → Environment Variables** (Production), never in git.
`.env.example` lists every setting with a comment.

To host on **Cloudflare Workers** instead of Vercel, follow [DEPLOY-CLOUDFLARE.md](./DEPLOY-CLOUDFLARE.md)
for hosting, database connection and scheduled jobs, and this page for everything else.

Run `npm run preflight` at any point: it lists what is missing or malformed (names only, never values).

## 0. Before you start

- The repository passes CI (GitHub → Actions → CI: typecheck, lint, tests, migration drift, build).
- You have the seed CSV (`data/seed/listings.csv`, not in git) on your computer.
- Accounts: Vercel, Neon (or Supabase), Stripe, Resend, Cloudflare (DNS + R2), Google Cloud, Google
  Analytics, Google Search Console. Optional: Anthropic (blog drafts), Google Places, Yelp, AdSense.

## 1. Database (Neon)

1. Create a project in a US West region (close to Vercel's `iad1`/`sfo1`; pick the same region for both).
2. Copy two connection strings from **Connection Details**:
   - **Pooled** (host contains `-pooler`): add `?sslmode=require&pgbouncer=true&connection_limit=1`.
     This is the Vercel `DATABASE_URL`.
   - **Direct** (no `-pooler`): `?sslmode=require`. Use it only from your computer for migrations.
3. From your computer, with the direct string:

   ```bash
   DATABASE_URL="<direct string>" npx prisma migrate deploy
   DATABASE_URL="<direct string>" npm run db:seed     # regions, categories, and the CSV if present
   ```

   The import prints counts: 613 published, 25 non-legal unpublished, 1 draft from the current CSV.

## 2. Vercel project

1. **Add New → Project**, import the GitHub repository. Framework: Next.js. Build command and output
   are read from `package.json` (`prisma generate && next build`).
2. Region: **Settings → Functions → Function Region**, the same region as the database.
3. Set these, then redeploy:

   | Setting | Value |
   |---|---|
   | `DATABASE_URL` | the pooled string from step 1 |
   | `NEXT_PUBLIC_SITE_URL` | `https://idaholegal.org` (no trailing slash) |
   | `AUTH_SECRET` | output of `npx auth secret` (32+ characters) |
   | `AUTH_TRUST_HOST` | `true` |
   | `ADMIN_EMAILS` | your address (comma-separated for more) |
   | `CRON_SECRET` | a random string of 32+ characters (`openssl rand -hex 32`) |
   | `CONTACT_EMAIL` | where contact-form messages go |

   `NEXT_PUBLIC_*` settings are built into the pages: change one, then **redeploy**.
4. The server refuses to start if `DATABASE_URL`, `NEXT_PUBLIC_SITE_URL` or `AUTH_SECRET` is missing
   or malformed (the reason is in **Logs**). Other problems are logged and listed in Admin → Settings.

## 3. Domain and DNS (Cloudflare)

1. In Vercel → **Settings → Domains**, add `idaholegal.org` and `www.idaholegal.org`, and set `www` to
   **redirect (308/301) to** `idaholegal.org`.
2. In Cloudflare DNS, add the records Vercel shows (apex `A 76.76.21.21`, `www CNAME cname.vercel-dns.com`)
   with the proxy **off** (grey cloud), so Vercel can issue certificates and serve its CDN.
3. Cloudflare → SSL/TLS: **Full (strict)**, and **Always Use HTTPS** on. The app also sends HSTS.
4. Check: `curl -sI https://www.idaholegal.org/lawyers/boise` answers 301/308 to the apex.

## 4. Email (Resend)

1. Add the domain `idaholegal.org` in Resend and add its DNS records (SPF, DKIM) in Cloudflare.
   Add a DMARC record too: `_dmarc TXT "v=DMARC1; p=quarantine; rua=mailto:<you>"`.
2. Create an API key with **sending** access only.
3. Set `RESEND_API_KEY` and `EMAIL_FROM` (`IdahoLegal.org <noreply@idaholegal.org>`).
4. Check: sign in at `/signin` with an address in `ADMIN_EMAILS`; you land in `/admin` as an admin.

## 5. Google sign-in (optional)

Google Cloud → **APIs & Services → Credentials → OAuth client ID** (Web application):
authorized redirect URI `https://idaholegal.org/api/auth/callback/google`. Set `AUTH_GOOGLE_ID`,
`AUTH_GOOGLE_SECRET`. The consent screen needs only the default `email` and `profile` scopes.

## 6. Stripe

Do this in **test mode** first, then repeat in live mode.

1. With the secret key in your shell: `STRIPE_SECRET_KEY=sk_test_… npm run stripe:setup`. It prints the
   price ids. Set `STRIPE_SECRET_KEY` and `STRIPE_PRICE_FEATURED_MONTHLY` (and the annual price with
   `FEATURE_ANNUAL_PRICE=true` if you offer it).
2. **Developers → Webhooks → Add endpoint**: `https://idaholegal.org/api/stripe/webhook`, events
   `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`,
   `invoice.payment_failed`. Set its signing secret as `STRIPE_WEBHOOK_SECRET`.
3. **Settings → Billing → Customer portal**: turn on cancel subscription and update payment method;
   set the return URL to `https://idaholegal.org/dashboard`.
4. **Settings → Billing → Subscriptions and emails**: turn on Stripe's receipts and failed-payment emails.
5. Check: `npm run preflight -- --env-file .env.production.local --live` (after
   `vercel env pull .env.production.local --environment=production`) confirms the $50 price and the
   webhook events. Then the acceptance test: claim a listing, buy featured with card `4242 4242 4242 4242`,
   see it in the **Featured** box on its city page, cancel in the portal, and see it go.

## 7. Scheduled jobs

`vercel.json` defines them. Vercel sends `Authorization: Bearer $CRON_SECRET` automatically.

| Job | Schedule (UTC) | Does |
|---|---|---|
| `/api/cron/stripe-reconcile` | 10:17 daily | Past-due downgrades, slot release, refunds |
| `/api/cron/purge-removals` | 09:43 daily | Deletes removed listings after 14 days, stale reviews, unconfirmed newsletter sign-ups and unconfirmed privacy requests |
| `/api/cron/enrich-websites` | 08:29 daily | Reads firm websites (robots.txt respected) |
| `/api/cron/blog-pipeline` | 13:00 Tue, Fri | Publishes scheduled posts, drafts one for review |
| `/api/cron/newsletter` | :23 every hour | Continues newsletter sends for large lists |

The blog and enrichment jobs run up to 800 and 300 seconds, which needs Vercel **Pro** (Fluid compute).
Check: Vercel → **Cron Jobs** → **Run** on each; the response is JSON with counts.

## 8. Images (Cloudflare R2, optional until you approve logos)

1. R2 → create bucket `idaholegal-images`. **Settings → Custom Domains**: `images.idaholegal.org`
   (this one stays proxied, orange cloud).
2. Zone `idaholegal.org` → **Images → Transformations**: enable for the zone, so
   `/cdn-cgi/image/width=…/` resizing works.
3. R2 → **Manage API tokens**: Object Read & Write, this bucket only. Set `R2_ACCOUNT_ID`,
   `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `NEXT_PUBLIC_IMAGE_HOST=https://images.idaholegal.org`.
4. Check: Admin → Listings → a listing → **Logo** → upload a PNG; it shows on the listing page.

## 9. Google Analytics and Search Console

1. GA4: create a property and web stream; set `NEXT_PUBLIC_GA_ID` (`G-…`). Mark `lead_submit`,
   `call_click` and `featured_purchase` as key events once they appear.
2. Search Console: add the **Domain** property `idaholegal.org` (DNS TXT in Cloudflare). Submit
   `https://idaholegal.org/sitemap.xml`.
3. Dashboard figures: Google Cloud → create a service account (no roles), enable the **Google Analytics
   Data API** and **Search Console API**, create a JSON key. Add the service account's email as a
   **Viewer** on the GA4 property and as a **Restricted user** in Search Console. Set
   `GOOGLE_SERVICE_ACCOUNT_JSON` (the JSON, or base64 of it), `GA4_PROPERTY_ID` (the number) and
   `SEARCH_CONSOLE_SITE` (`sc-domain:idaholegal.org`).

## 10. Optional integrations

- **Blog drafts**: `ANTHROPIC_API_KEY`. Drafts always wait for approval in Admin → Blog.
- **Google Places / Yelp matching**: `GOOGLE_PLACES_API_KEY` (restrict it to the Places API and to
  Vercel's server), `YELP_API_KEY`. Ratings stay hidden until you set
  `SHOW_THIRD_PARTY_RATINGS=true`. Google's and Yelp's official brand files are in place (`public/brand/`), so both
  can go on together.
- **IndexNow**: `INDEXNOW_KEY` (any 8–128 hex characters), set in wrangler.jsonc vars. Put the same key in `public/<key>.txt` (the root key file engines check). `/api/indexnow` also serves it. A daily job (`/api/cron/indexnow`, run with purge-removals) sends sitemap URLs changed in the last 26 hours; `?all=1` sends every URL.
- **Ads**: see "Before turning on ads" below.
- **Email newsletter** (built in, on at launch): set these two in Vercel (Production), then redeploy:
  `NEWSLETTER_ENABLED=true` and `MAILING_ADDRESS=Strategic Angel, 1795 W Broadway, Box 366, Idaho Falls, Idaho 83402` (the owner's postal address; US law requires one in every
  newsletter). The signup
  appears on the blog and at the end of every article. People confirm by email before they're added; each
  published article is emailed to confirmed subscribers with a one-click unsubscribe (Gmail and Yahoo require
  it for bulk senders). Keep a DMARC record on the domain (step 4). Use either this or `NEWSLETTER_WEBHOOK_URL`,
  not both. Admin → Blog shows subscriber counts and each send.
- **Privacy requests** need nothing extra: the form on `/privacy` emails the person to confirm, then emails
  `ADMIN_EMAILS` and `CONTACT_EMAIL`. Work them in **Admin → Privacy requests**; each is due 30 days after it
  arrived, and the dashboard flags any that are late.

## 11. Go-live checks

1. `npm run preflight -- --env-file .env.production.local --live` reports **Ready**.
2. `https://idaholegal.org/api/health` answers `200` with `"status":"ok"`. Point an uptime monitor at
   it (it shows only states, never setting names or values).
3. Open the home page, a city page, a listing and a post with the browser console open: no errors and
   no "Content Security Policy" messages.
4. Run PageSpeed Insights on the same four pages (mobile).
5. Admin → Settings shows no problems.

### About the page-speed numbers

The spec's budget is LCP < 2.0 s on 4G mobile. Measured with Lighthouse applying real 4G throttling
(`--throttling-method=devtools`), the four key pages show LCP of 0.73–0.85 s. Lighthouse's default
*simulated* estimate (also what PageSpeed Insights' lab section shows) is 2.0–2.3 s, because it
counts the framework's JavaScript against the hero text even though the text paints before the scripts
run. Judge the budget by the **field data** (Core Web Vitals in Search Console and PageSpeed Insights'
"Discover what your real users are experiencing"), which appears after about 28 days of traffic.

## Before turning on ads

1. AdSense: `NEXT_PUBLIC_ADSENSE_CLIENT` lives in `.env.production` (public, baked in at build). It adds
   the `google-adsense-account` verification meta tag and `/ads.txt`. Add the site in AdSense and request
   review. After approval set `NEXT_PUBLIC_ADS_ENABLED="true"` in `.env.production` and push. With
   `NEXT_PUBLIC_ADS_AUTO="true"` AdSense Auto ads chooses placements on ad-eligible pages (turn Auto ads
   on for the site in AdSense); the four `NEXT_PUBLIC_AD_SLOT_*` ids add the fixed slots as well.
2. Visitors in the EEA, UK and Switzerland need a Google-certified consent platform: turn on
   **Privacy & messaging → European regulations** in AdSense, and remove our banner for those regions.
3. The Content Security Policy adds Google's documented ad hosts when ads are on. After launch, check the
   console on a city page for blocked ad requests; Google occasionally adds hosts.

## Rolling back

- Code: Vercel → **Deployments** → previous deployment → **Promote to Production**.
- Database: migrations only add; restore with Neon's point-in-time **Restore** (branch from a time
  before the change) if data must go back.
- Imports: Admin → Imports → a job → **Roll back**.
