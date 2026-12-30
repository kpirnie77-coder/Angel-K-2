# IdahoLegal.org — project guide

Production legal directory for Idaho. The full product spec is at the bottom of this file and is
the source of truth. Read "Decisions" first: they settle questions the spec leaves open.

## Decisions (from the owner, December 2026)

1. **Dynamic directory**: all listings, hubs and counts come from Postgres at request time (ISR where noted).
2. **Admin dashboard must be clean and easy to use**: one sidebar, plain-language labels, every
   action confirmed with a visible status message.
3. **Accessibility is a hard requirement**: WCAG 2.2 AA, with particular care for blind and
   low-vision users (screen readers, zoom, contrast, keyboard). Run `scripts/a11y-audit.cjs` before
   merging UI changes; it must report zero violations in both themes.
4. **Appendices A, B and D did not exist**, so they were drafted. See `docs/APPENDICES.md`; data lives in `src/data/`.
5. **Hide all ratings** until the official Google Places and Yelp imports are built
   (`SHOW_THIRD_PARTY_RATINGS=false`). CSV rating columns are ignored.
6. **Non-legal rows stay unpublished**: the 25 non-legal rows in the seed CSV import with status
   `UNPUBLISHED` (via `is_legal=false` or no matching legal category).
7. **Never fabricate data**: no example or demo listings are committed. Seed listings come only
   from the owner's CSV (`data/seed/listings.csv`, git-ignored).
8. Build proceeds phase by phase; each phase is committed separately.

## Build status

- **Phase 1 (done):** schema and migrations, Appendix A/B/D, CSV import, hubs, listing pages, search,
  sitemaps, JSON-LD, disclaimers, Auth.js, admin (dashboard, listings, imports, audit).
- **Phase 2 (done):** Stripe setup script, Checkout, Portal, webhooks (idempotent), 3 slots per page with
  checkout holds, round-robin rotation, waitlist, 7-day past-due grace with daily reconciliation,
  `/advertise`, owner `/dashboard`, claim flow (instant when the email domain matches the firm's website,
  otherwise admin review), removal requests (immediate unpublish, admin restore), admin Claims and
  Subscriptions tabs. Claims were pulled forward from Phase 3 because buying requires an owner.
- **Seed import (done):** the owner's CSV (639 rows, directory-export format, auto-detected) imports as
  613 published, 25 non-legal held `UNPUBLISHED` (reviewed by slug in `src/data/seed-review.ts`),
  1 held as `DRAFT` (Social Security office). Ratings are dropped before storage. Duplicate scoring
  (`lib/dedupe.ts`) queues near-duplicates in **Admin → Duplicates**; merges are reversible (`lib/merge.ts`).
- **Phase 3 (done):** import preview (dry run in a rolled-back transaction) and job rollback; firm-website
  enrichment (robots.txt, 90-day cache, facts only; `lib/enrich/`); Google Places and Yelp matching behind
  API keys (only their ids are stored, ratings fetched live under each provider's terms and shown only when
  `SHOW_THIRD_PARTY_RATINGS=true`); Idaho State Bar checks recorded by editors against the public roster
  (no scraping; 30-day re-check queue in Admin → Bar checks; attorneys public only when active); link-only
  directory profiles; 14-day removal purge with suppression (cancels live Stripe subscriptions first);
  leads (claimed listings only, TCPA consent, rate limit, admin inbox + CSV export, owner inbox); owner edit
  requests with editor approval; bar-number match hint on claims. Crons: `purge-removals`, `enrich-websites`.
- **Phase 4 (done):** blog pipeline (`lib/blog/`). Cron `/api/cron/blog-pipeline` (`0 13 * * 2,5`) publishes
  due scheduled posts, then drafts one article: topic = top QUEUED, else newest SUGGESTED (from public feeds via
  `politeFetch`, plus seasonal angles; `data/blog-sources.ts`). Drafting uses Claude with web search/fetch limited
  to `SOURCE_DOMAINS` and a `submit_draft` tool; `validateDraft` (900–1,400 words, 4–8 fetched whitelisted
  sources, 2–3 internal hub links, required sections, Markdown only, every bill/statute/case/docket found in a
  fetched page) sends problems back up to twice. Drafts land `IN_REVIEW`; reviewers are emailed; Admin → Blog
  approves (re-runs checks, needs a named reviewer, an Idaho attorney for legislation and case law), schedules,
  edits or rejects. Publish → IndexNow ping and newsletter webhook (both optional), sitemap-blog, OG image.
  Posts render as Markdown via react-markdown (MDX-compatible text, never compiled or executed).
- **Waiting on the owner:** Stripe test keys, Resend key, Google OAuth credentials, Google Places and Yelp
  API keys, Anthropic API key, Vercel and Neon/Supabase project. Confirm the Idaho State Bar's terms before any
  automated roster use.
- **Google Indexing API is not used:** Google limits it to job-posting and livestream pages, so blog posts rely
  on sitemap-blog (real lastmod) and IndexNow instead.
- **Phase 5 (done):** ad slots (`components/ads/ad-slot.tsx`, reserved sizes, load after `window.load` + IntersectionObserver,
  `lib/ads.ts`: hubs only, none under 3 listings, never more ads than listings, none on listings, landing pages, `/advertise`,
  checkout, dashboard, claim, legal pages or admin); Consent Mode v2 (`lib/consent.ts`, denied by default in the EEA, UK and CH
  via the `geo` cookie from middleware; own accessible banner plus "Cookie settings" in the footer and on `/privacy`; GPC turns off
  ad personalization); `/ads.txt`; GA4 events `lead_submit`, `call_click`, `begin_checkout`, `featured_purchase` (`lib/analytics.ts`,
  `data-gtag` attributes); Vercel Analytics only on Vercel; landing blocks for `/personal-injury/boise` and `/dui-defense/idaho-falls`
  (`data/landing-pages.ts`, one CTA); 404, error and global-error pages; Admin → Redirects (`saveRedirect` collapses chains,
  refuses loops) served as 301s by Node-runtime middleware with a 60-second cache; Admin → Settings (integration status without
  values, switches, roles); first-party reviews behind `FIRST_PARTY_REVIEWS` (`lib/reviews.ts`: email confirmation, moderation with
  published reasons, never edited, one owner response, no averages or AggregateRating, stale ones purged daily); contact form with
  an admin inbox (Admin → Leads & messages). Lighthouse (mobile) on `/`, `/lawyers/boise`, a listing and a post: performance 95–98,
  accessibility, best practices and SEO 100, CLS 0.
- **Consent banner is self-built.** Google requires a Google-certified CMP to serve ads in the EEA, UK and Switzerland. Before
  turning ads on there, enable Google's own Privacy & messaging CMP (or another certified one) and remove our banner for those regions.
- **Phase 6 (done; not in the spec, defined from its open requirements):**
  - Refunds (spec §7, `lib/refunds.ts`, `BillingRefund` ledger): DOWNTIME, when a paying subscription has no position for more than
    48 hours in a period (measured exactly from slot history, settled on renewal or by the daily `stripe-reconcile` job, refunding
    that share of what was paid); NO_POSITION, a full refund, cancellation and waiting-list entry when checkout completes with
    every position taken; EARLY_END, the unused share when an admin ends a subscription. One row per subscription, kind and period,
    with a Stripe idempotency key, so nothing is refunded twice. A period with a late payment goes to Admin → Subscriptions for a
    decision. Failed refunds are retried daily until 14 days after their period ends.
  - Dashboard KPIs (`lib/google-reporting.ts`): service-account JWT, GA4 organic sessions and Search Console pages with impressions
    (Google's API has no exact indexed-page count, so the label says what it is). Good answers are cached for 6 hours, errors never.
  - Logos (`lib/images/`): format, size and animation read from the file bytes (PNG/APNG, JPEG, GIF, WebP; SVG refused). Website
    candidates are fetched with `politeFetch` (`binary`), and an editor approves one or uploads a logo the firm sent. Approved files
    go to R2 (SigV4, checked against AWS's published example) with `imageSourceUrl` and `imageLicenseNote`, and appear in JSON-LD.
    **Owner decision (2026-12-23):** listings show each firm's own logo pulled automatically from its own website
    (`lib/images/auto-logo.ts`: schema.org logo > apple-touch-icon > icon > og:image, same byte checks, og:image wider than
    2.2:1 refused; directory/review/social hosts, .edu/.gov and in-house employer sites skipped; one look per listing via
    `logoCheckedAt`). Every auto logo is listed in Admin → Imports → Logos for an editor to remove; removed ones are never
    re-added. Owners upload a logo or headshot from `/dashboard` (PNG/JPEG/WebP, 1.5 MB, 200 px), shown at once. Never copy
    images from Justia, Avvo, Google or other directories. Without R2, files live in the `StoredImage` table and are served
    from `/media/<key>` (`lib/images/store.ts`, immutable cache).
  - Emails (`lib/email-layout.ts`): one accessible HTML layout for every message (passes axe, reflows at 320 px). It's a string
    template rather than React Email, because `react-dom/server` can't be imported from App Router server code.
  - `components/flash.tsx`: post-redirect messages take focus, because Next drops the URL fragment on server-action redirects.
- **Phase 7 (done; launch readiness, not in the spec):**
  - Page speed: the stylesheet is inlined (`experimental.inlineCss`), saving the one render-blocking request. With real 4G
    throttling (`lighthouse --throttling-method=devtools`) LCP is 0.73–0.85 s on `/`, `/lawyers/boise`, a listing and a post.
    Lighthouse's default simulated estimate stays 2.0–2.3 s because it charges the framework JavaScript (~103 kB shared) to the
    hero text, which in the trace paints before the scripts run. Field data decides after launch (`docs/DEPLOY.md`).
  - CI (`.github/workflows/ci.yml`): Postgres 16 service, migrate + seed reference data, drift check, typecheck, lint, tests, build.
  - `lib/env.ts`: one list of integrations and format checks shared by Admin → Settings ("Configuration problems"),
    `instrumentation.ts` (production refuses to start without a valid `DATABASE_URL`, `NEXT_PUBLIC_SITE_URL`, `AUTH_SECRET`),
    `/api/health` (200/503 with states only) and `npm run preflight` (`--env-file`, `--live` checks Stripe price, webhook and health).
  - Content Security Policy (`lib/csp.ts`, set in `next.config.ts`): built from the `NEXT_PUBLIC_*` switches, so Google Analytics
    and AdSense hosts appear only when those are on; `form-action` allows the Stripe and Google redirects. Scripts keep
    `'unsafe-inline'` because a nonce would make every page dynamic.
  - `docs/DEPLOY.md`: the runbook (Neon, Vercel, Cloudflare DNS, Resend, Google sign-in, Stripe, crons, R2, GA4/Search Console,
    go-live checks, ads, rollback).
- **Phase 8 (done; audience and privacy compliance, spec §9 and §11):**
  - Newsletter (`lib/newsletter.ts`, behind `NEWSLETTER_ENABLED` + `MAILING_ADDRESS`): signup on `/blog` and after each article
    (footer links to it); double opt-in where the emailed link opens a page with a **Confirm button** (scanners open links, so
    GET never changes anything); one email per newly published article (`announce` → `sendIssue`, Resend batch API, 100 per
    call, idempotency key per batch, progress on `NewsletterIssue`, hourly `/api/cron/newsletter` continues large lists; posts
    older than 3 days are never sent); RFC 8058 `List-Unsubscribe` + `List-Unsubscribe-Post` to `/api/newsletter/unsubscribe`
    (POST only), plus a visible unsubscribe link and the postal address in every send. Unsubscribe tokens are HMACs of the
    subscriber id; unsubscribing deletes the row. No import path exists. Unconfirmed sign-ups are purged after 7 days.
  - Privacy requests (`lib/privacy.ts`, `PrivacyRequest`): form on `/privacy` (delete or copy), confirmed from email with a
    button, then Admin → Privacy requests with a due date 30 days after receipt and a late warning on the dashboard. The
    detail page lists everything held for the address; **Erase** deletes leads, contact messages, reviews, the newsletter
    row, the account and sign-in tokens, and redacts finished removal requests, in one transaction. Accounts that manage
    listings or are staff are refused until a person sorts them out. Closing a request drops the address and keeps only a
    keyed hash and a count-only outcome. Directory listings with the same address are shown, not erased (listing removal).
  - Confirm, unsubscribe and verify panels are rendered from `searchParams` on `/blog` and `/privacy` (no new routes), so
    they work without JavaScript.
- **Owner decisions (2026-12-10):** newsletter on at launch (`NEWSLETTER_ENABLED=true`, `MAILING_ADDRESS` = Strategic Angel,
  1795 W Broadway, Box 366, Idaho Falls, Idaho 83402; set in Vercel, documented in `.env.example` and `docs/DEPLOY.md`).
  Appendix D approved by an Idaho-licensed attorney (recorded in `docs/APPENDICES.md`; `/privacy` and `/terms` still need review).
- **Brand assets and feeds (2026-12-10):** official, unmodified brand files in `public/brand/`: Google Maps logo (Google's
  attribution zip) and Yelp logo (`yelp_logos.zip`) plus Yelp's branded stars (`ReviewRibbon_v2.zip`, 20 px desktop set,
  renamed `stars_<value>@1x/2x.png`; `yelpStars()` in `lib/ratings.ts` picks one). `components/ratings-elsewhere.tsx`
  follows Google's size, clear-space and label rules and Yelp's display requirements (branded stars beside the count,
  logo linking to the business's Yelp page, "Read reviews" link, never blended with other ratings).
  Topic feeds now include the Idaho State Bar (`isb.idaho.gov/feed/`) and Legislature (`legislature.idaho.gov/feed/`), each
  with an `exclude` pattern (`keepItem`) so member events and meeting notices never become topics. The Idaho Supreme
  Court has no feed (its opinions come through CourtListener).
- **Census geography (2026-12-18):** `src/data/census-idaho.ts` (generated by `scripts/import-census.ts` from the 2026
  Gazetteer and Vintage 2025 population estimates on www2.census.gov; the Census API now needs a key, so it isn't used)
  gives every county and city its coordinates and population; the seed writes them to `Region`. City hubs' "Nearby cities"
  are the 8 closest cities within 80 km (`nearest()` in `lib/geo.ts`, across county lines), falling back to same-county cities.
- **Still open (`TODO(POST-LAUNCH)`):** attorney review of `/privacy` and `/terms`.

## Commands

```bash
npm run dev              # local dev server
npm run build            # prisma generate + next build (needs DATABASE_URL)
npm run typecheck && npm run lint && npm test
npx prisma migrate deploy && npm run db:seed   # schema + Appendix A/B data (+ CSV if present)
npm run stripe:setup     # Phase 2: create Stripe product/prices (test mode)
npm run preflight        # launch check: settings, database, (--live) Stripe and /api/health
NODE_PATH=$(npm root -g) node scripts/a11y-audit.cjs http://localhost:3000 [adminSessionToken]
```

## Conventions

- Next.js 15 App Router, RSC by default; client components only for interactivity.
- `params` and `searchParams` are Promises (Next 15). Await them.
- Server actions must call `requireRole()` themselves; layouts alone are not access control.
- Forms: use `Field` from `components/ui/field.tsx` (label, hint and error wired with
  `aria-describedby`). Echo submitted values back on error, because React 19 resets forms after actions.
- Never add a route outside the URL contract in spec §4. Slug changes must create a `Redirect` row.
- Programmatic pages with fewer than 3 published listings: `noindex, follow`, and left out of sitemaps (`INDEX_THRESHOLD`).
- Thin listing pages (only a name, address and practice areas) are `noindex, follow` and left out of listing sitemaps and IndexNow
  until they gain a real detail (`lib/listing-quality.ts`; owner decision 2026-12-30 after AdSense flagged low value content).
  Listing pages also show the county, county seat, judicial district, courthouse and Census population (`components/courts-block.tsx`),
  a note per practice area from its category description, and related blog guides (`components/related-guides.tsx`).
- Mark deferred work `// TODO(POST-LAUNCH): …` (the spec's five phases plus Phases 6–8 are done).
- New settings go in `lib/env.ts` (`INTEGRATIONS` and `checkEnv`) and `.env.example`; new third-party hosts in `lib/csp.ts`.
- Any new table holding a person's email or messages must be added to `findPersonalData`, `describeData` and
  `erasePersonalData` in `lib/privacy.ts`, or privacy requests will miss it.
- Links in emails that change something open a page with a button; GET never confirms, unsubscribes or erases.
- Refunds go through `lib/refunds.ts` (ledger + idempotency key); never call `stripe.refunds.create` directly.
- After a server-action redirect, show the result with `Flash` (with `key={msg}`) so it takes focus.
- Prisma: the `searchVector` column is maintained by a trigger (see the `*_search` migration).
  After changing `schema.prisma`, generate the migration with `prisma migrate diff` and check for drift.
- TypeScript is pinned to 5.x; Next 15 doesn't support TS 6's side-effect import checks.
- Notifications use `notify()` (best-effort). Only sign-in links use `sendEmail()`, which throws.
- Slot queries go through helpers in `lib/featured.ts`; pass `now` through for testable time.
- Imports never merge on a shared phone alone: branch offices share numbers. Auto-merge needs the same
  city and ≥ 70% name similarity; a merged-in row only fills blank fields.
- Third-party fetches go through `politeFetch` (`lib/enrich/http.ts`): robots.txt, identified user agent, per-host delay.
- Never store Google Places content beyond the Place ID, or Yelp data beyond 24 hours; ratings come from `lib/ratings.ts`.
- Wrap wide tables in `relative overflow-x-auto` with `tabIndex={0} role="region" aria-label`.
- Blog: nothing generated is ever published without `approvePost`. `/blog/[slug]` serves both categories and
  posts, so post slugs never reuse a category slug (`uniquePostSlug`). Visible posts use `livePostWhere()`.

---

# MASTER BUILD SPEC

You are a senior full-stack engineer and technical SEO architect. Build a production-grade legal
directory website for the state of Idaho at **idaholegal.org**. Work incrementally, commit in logical
phases, and do not stub out functionality without clearly marking it `// TODO(PHASE-X)`.

## 1. Product definition

A statewide directory of Idaho law firms, solo attorneys, and legal-adjacent service providers. Every
entity is organized two ways: **by location** (region → county → city → neighborhood/zip) and **by
category** (practice area or service type). The site must be fast, crawlable, ad-monetizable, and
self-populating from public and licensed data sources.

Three revenue/content engines:
1. **Featured listings**: self-serve $50/month Stripe subscriptions that pin an entity to the top of its category/location page.
2. **Display advertising**: Google Ad Manager / AdSense units placed in defined slots, optimized for viewability and Core Web Vitals.
3. **Automated editorial**: a twice-weekly, Idaho-specific legal blog (news, legislation, best practices) that drives organic traffic into directory pages.

## 2. Non-negotiable constraints

- **Never fabricate a listing, review, rating, attorney credential, or bar number.** Everything rendered must trace to a stored source record with `source_name`, `source_url`, and `retrieved_at`.
- **Never copy content wholesale from another directory.** Store only factual fields (name, address, phone, website, practice areas, hours) plus a canonical attribution link. Reviews from third parties are shown as aggregated summaries with required attribution and a link to the source, never rehosted as if first-party.
- **Respect robots.txt and Terms of Service.** Prefer official APIs and public records. If a source forbids automated collection, fall back to link-out + claim flow, not scraping.
- **Attorneys are not "endorsed."** Every attorney/firm profile carries a neutral disclaimer and a "This is a directory listing, not a referral or recommendation" statement.
- **Accessibility:** WCAG 2.2 AA.
- **Performance budget:** LCP < 2.0s on 4G mobile, CLS < 0.05, INP < 200ms, JS bundle for a directory page < 180KB gzipped.

## 3. Tech stack

Next.js 15 (App Router, RSC, TypeScript, `output: standalone`) · Tailwind CSS + shadcn/ui-style
components, tokens in `globals.css`, light default + optional dark · PostgreSQL 16 + Prisma with
checked-in migrations · Search: Postgres `tsvector` + `pg_trgm` behind a `SearchProvider` interface
(Typesense/Meilisearch later) · Auth.js (magic link + Google), roles `visitor`, `owner`, `editor`,
`admin` · Stripe Checkout (subscription), Customer Portal, webhooks; no custom card handling ·
Cloudflare R2 + `next/image` custom loader, AVIF/WebP · Resend + React Email · Vercel Cron (+ worker
for long jobs) · GA4 + Vercel Analytics + Search Console API · Vercel hosting, Cloudflare DNS,
`www` → apex 301, force HTTPS.

## 4. Information architecture & URL contract (locked; do not invent parallel routes)

```
/                                   Home: search hero, top cities, top practice areas, featured rail
/search?q=&loc=&cat=                Unified search results
/lawyers                            Statewide attorney index (paginated, filterable)
/law-firms                          Statewide firm index
/legal-services                     Non-attorney services index
/lawyers/[state-region]             Region hub (e.g. /lawyers/northern-idaho)
/lawyers/[county]-county            County hub (e.g. /lawyers/ada-county)
/lawyers/[city]                     City hub (e.g. /lawyers/boise)
/[practice-area]                    Statewide practice-area hub (e.g. /personal-injury)
/[practice-area]/[city]             Practice area × city
/[practice-area]/[county]-county    Practice area × county
/listing/[slug]                     Entity profile (attorney, firm, or service)
/claim/[listingId]                  Claim/verify a listing
/advertise                          Featured listing sales page ($50/mo)
/advertise/checkout/success         Post-checkout
/dashboard                          Owner dashboard (manage listing, billing, leads)
/blog  /blog/[category]  /blog/[slug]
/about /contact /privacy /terms /accessibility /disclaimer /editorial-policy /sitemap
```

Canonicalization: one canonical URL per entity (city-scoped). Firm and attorney pages are distinct
entities with an `affiliation` link. Cross-city duplicates resolve to the primary office city.
**Indexation guardrail:** any programmatic page with fewer than **3** published listings renders
`noindex, follow` and is excluded from sitemaps. Never index empty city pages.

## 5. Data model

Implemented in `prisma/schema.prisma`: Region, Organization, Attorney, Category, OrganizationCategory,
SourceRecord, Review, Lead, FeaturedSlot, Subscription, BlogPost, BlogTopic, IngestJob, AuditLog,
plus supporting tables (User/Account/Session/VerificationToken, StripeEvent, FeaturedWaitlist,
ExternalProfile, Suppression, Redirect, ClaimRequest, RemovalRequest). Required indexes:
`Organization(city, status)`, `(county, status)`, `(featuredTier, featuredUntil)`, `searchVector`
(GIN), `Attorney(barNumber)`, `Review(organizationId, source)`.

## 6. Ingestion & enrichment pipeline

Shared `SourceAdapter` interface (`src/lib/import/types.ts`): `name`, `license`
("public-record" | "official-api" | "licensed-feed" | "link-only"), `fetch`, `normalize`, `rateLimit`.

Adapter priority: (1) Manual/CSV admin import with column mapping, diff preview and commit;
(2) Idaho State Bar roster (isb.idaho.gov) for name, bar number, admission date and status only,
re-verified monthly, every profile linked back; (3) firm websites (practice areas, bios, hours, logo
via og:image / largest image / favicon), respecting robots.txt, 90-day cache, exact source URL stored;
(4) Google Places API (address, coordinates, phone, hours, website, up to 5 photos; Google attribution;
no caching beyond the licensed window; no Google reviews stored, only rating/count with attribution
or the official widget); (5) Yelp Fusion (match, rating, count, one excerpt, mandatory branding and
link-back); (6) BBB / Avvo / Justia / Martindale / Lawyer Legion / FindLaw as **link-only**
("See profile on Avvo"), with no content ingestion; (7) open data: Idaho SOS business entities,
Idaho courts county courthouse directory, ISB Lawyer Referral Service participants.

Normalization: phone → E.164, displayed `(208) 555-0100`; USPS address, geocode, county and region
from Appendix A; names title-cased with suffixes preserved (LLP, PLLC, PA, PC, Chtd.); practice areas
→ Appendix B via synonyms; websites stripped of UTMs, redirects resolved, final URL + logo captured.

Dedupe (before scaling volume): block on normalized phone OR normalized name+city; score = exact
phone 0.5 + name trigram 0.3 + same postal code 0.1 + website domain 0.1; ≥ 0.85 auto-merge into
`DUPLICATE` with `mergedIntoId`; 0.65–0.85 to the admin review queue; merges reversible and audited.

Images: prefer the firm's own logo; reject < 200×200, animated GIFs and watermarked stock; deterministic
initials avatar fallback (never stock courthouse photos on attorney profiles); originals in R2, served
at 96/192/384 with explicit width/height and lazy loading below the fold; store `imageSourceUrl` and
`imageLicenseNote`.

Claim & opt-out (required): every listing shows "Claim this listing" and "Remove this listing".
Claim → email verification → optional bar-number match → owner dashboard. Removal → immediately
`UNPUBLISHED` → 14-day grace → permanent delete including derived data; honored without argument;
suppression table prevents re-import.

## 7. Featured listings (Stripe)

Offer: "Featured Listing — $50/month, cancel anytime." `scripts/setup-stripe.ts` creates product
"Featured Listing — IdahoLegal.org" and monthly price (5000 USD cents); optional $500/year price behind a flag.
Flow: `/advertise` pricing card → claim existing or create listing → `POST /api/checkout`
(subscription mode, customer_email, metadata {organizationId, slotScope} mirrored to
subscription_data, allow_promotion_codes, success/cancel URLs). Webhook `/api/stripe/webhook`
(signature-verified, idempotent by event id): `checkout.session.completed` → attach IDs, FEATURED;
`customer.subscription.updated` → sync status/period end, `past_due` keeps featured 7 days then
downgrades, `canceled`/`unpaid` → NONE; `customer.subscription.deleted` → release slot;
`invoice.payment_failed` → dunning email with Portal link. `POST /api/portal` → Billing Portal.
Slots: **3 per page scope** (state, city, county, practice area, practice area × city). Purchase takes
the next free position; if full, buyer joins a waitlist and is charged only when a slot opens (or buys
statewide). Featured cards render above organic results in a box labeled **"Featured"**, links
`rel="sponsored"`, FTC disclosure, never disguised as organic. Round-robin rotation by impressions.
Prorated refund if a slot is unavailable > 48 h in a period. Pricing page states the recurring charge,
cancel-anytime, and what featured does not include (no lead guarantee, exclusivity or endorsement).

## 8. Display advertising

Ad components with reserved dimensions (zero CLS): `LeaderboardTop` (970×90 / 728×90 / 320×100),
`InArticle` (336×280), `SidebarSticky` (300×600, desktop ≥ 1200px only), `FooterLeaderboard`. No ads
above the H1 on mobile; ads never outnumber content. No ads on checkout, dashboard, claim, privacy/terms
or pages with < 3 listings. Lazy-load after LCP via IntersectionObserver; scripts `afterInteractive`.
`public/ads.txt`. Consent Mode v2 with a CMP (EEA/UK default denied). `/privacy` discloses cookies,
Google, the DoubleClick cookie and links to adssettings.google.com. `AdSlot` renders null unless
`NEXT_PUBLIC_ADS_ENABLED === "true"`. Message-matched Google Ads landing pages for `/advertise`,
`/personal-injury/boise`, `/dui-defense/idaho-falls` with one CTA, header phone number and gtag
events `lead_submit`, `call_click`, `featured_purchase`.

## 9. Automated blog (twice weekly)

Tuesday and Friday 6:00 a.m. Mountain: cron `0 13 * * 2,5` (UTC). Categories: In the News; Legislation
& Rule Changes; Idaho Case Law; Best Practices; Know Your Rights; County & Local Guides; Firm Operations
& Marketing. Pipeline `/api/cron/blog-pipeline`: topic queue (QUEUED by priority, else candidates from
Idaho Legislature RSS, Idaho Supreme Court opinions, ISB announcements, Google News queries, seasonal
angles) → research 4–8 sources from whitelisted domains (legislature.idaho.gov, isc.idaho.gov,
isb.idaho.gov, idaho.gov, law.justia.com, courtlistener.com, reputable local news), all URLs recorded →
draft 900–1,400 words of MDX with frontmatter (Idaho-specific citations; hook → what changed → who it
affects → practical steps → when to talk to an attorney → sources; 2–3 internal directory links; Sources
list; Appendix D disclaimer; `aiAssisted: true`) → **review gate** (`IN_REVIEW`, admin email with
Approve/Edit/Reject; nothing publishes unreviewed; attorney reviewer credited) → publish (publishedAt,
OG image, IndexNow + Google Indexing API, sitemap-blog, newsletter). Editorial rules for the model:
no specific legal advice; never state a statute's effect without quoting/closely paraphrasing it; never
invent case names, dockets or bill numbers; disclose AI assistance; attorney reviewer required for
Legislation & Rule Changes and Idaho Case Law.

## 10. SEO

JSON-LD on every template: LegalService + Attorney (worksFor, areaServed, address, telephone,
priceRange, sameAs); BreadcrumbList; WebSite + SearchAction; Organization sitewide; Article + author +
reviewedBy on posts; FAQPage only where a real FAQ is visible; LocalBusiness on city hubs; **no
AggregateRating for third-party ratings**. Unique titles (`{Practice Area} Lawyers in {City}, Idaho |
IdahoLegal.org`), 150–160 char descriptions, OG/Twitter, robots per guardrail. Sitemaps:
`sitemap-pages`, `sitemap-cities`, `sitemap-practice-areas`, `sitemap-listings` (5,000 per chunk),
`sitemap-blog`; real `lastmod`. Internal links: listing → city + county + primary category; city hub →
top 10 practice areas + adjacent cities; posts → 2–3 money pages. Thin-content control on city pages:
60+ word city-specific intro, results, Courts & Courthouse block, local FAQ. `/llms.txt`. Redirect map;
slug changes 301.

## 11. Compliance & trust

`/disclaimer` (directory, not a law firm or referral service, no legal advice, no attorney-client
relationship, listings not endorsements). `/advertising-disclosure` (featured is paid; organic ranking
not for sale). Idaho attorney advertising rules (IRPC 7.1, 7.2, 7.4): no unsubstantiated comparisons,
no implied specialization unless certified, no outcome guarantees; paid content names a responsible
lawyer/firm and office address (7.2(d)). Lead forms: explicit TCPA consent, double opt-in for
marketing, unsubscribe in every send, no purchased lists. Reviews: first-party require email
verification, published moderation policy, never edit substance, one owner response. `/privacy`
"remove my information" path with a 30-day SLA.

## 12. Admin console (`/admin`, role-gated)

Tabs: Dashboard (KPIs), Listings (bulk edit, merge, publish), Claims queue, Imports (run adapter,
view diff, rollback), Reviews moderation, Leads inbox (CSV export), Subscriptions (Stripe mirror),
Blog (queue, review gate), Redirects, Settings. KPIs: published listings, claimed %, featured MRR,
active subscriptions, leads last 7 days, organic sessions, indexed pages, blog posts this month.

## 13. Phases & acceptance

1. **Foundation**: deployed app, migrated schema, seed (~200 real Boise / Idaho Falls / Coeur d'Alene entities from CSV), city + practice-area templates, listing template, search, sitemaps, JSON-LD, disclaimers.
2. **Money**: Stripe products, Checkout + Portal + webhooks in test mode, featured slots render, `/advertise`, owner dashboard with billing.
3. **Data engine**: admin CSV importer, ISB verification adapter, firm-website enrichment, Google Places + Yelp behind flags, dedupe + merge UI, claim/opt-out flows.
4. **Content engine**: blog models, MDX, topic queue, generation job, review gate, cron, newsletter hook.
5. **Monetization & polish**: ad slots, consent mode, ads.txt, GA4 events, Lighthouse ≥ 95, accessibility audit, 404/500, redirects.

**Definition of done:** Lighthouse mobile ≥ 90 performance / 100 accessibility / 100 SEO on `/`, a city
page, a listing page and a blog post. A Stripe test-mode purchase creates a live featured slot that
renders above organic results on the correct page and reverts on cancellation. A blog draft appears
in review, is approved, publishes and lands in the sitemap.
