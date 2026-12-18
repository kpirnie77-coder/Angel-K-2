# Deploying IdahoLegal.org on Cloudflare Workers

The site can run on Cloudflare Workers instead of Vercel. It uses
[@opennextjs/cloudflare](https://opennext.js.org/cloudflare), a Neon Postgres database reached through
Cloudflare **Hyperdrive**, and Workers **Cron Triggers** for the scheduled jobs. Everything in
[DEPLOY.md](./DEPLOY.md) about Resend, Stripe, Google and R2 still applies; only the hosting,
database connection and scheduled jobs differ. Cloudflare **Pages** can't run this app (it needs a
server for sign-in, the database and payments), so it has to be a Worker.

What's in the repository for this:

| File | Purpose |
|---|---|
| `wrangler.jsonc` | Worker name, Hyperdrive binding, cron schedules, static assets |
| `worker.ts` | Entry point: serves the app and turns each cron schedule into a call to its `/api/cron/*` route with `CRON_SECRET` |
| `open-next.config.ts` | OpenNext settings (no incremental cache: pages render on request) |
| `src/lib/db.ts` | On Workers, one Prisma client per request through Hyperdrive (`@prisma/adapter-pg`); unchanged elsewhere |
| `src/middleware.ts` + `/api/redirect-map` | Admin redirects; the middleware runs on the edge runtime and reads the map from the app |
| `public/_headers` | Long cache for `/_next/static/*` |

## 1. Plan

Workers **Paid** ($5 a month) is needed: the free plan allows 10 ms of CPU per request, too little for
server-rendered pages. Hyperdrive and Cron Triggers are included. Neon's free plan is enough to start.

## 2. Database (Neon)

1. Create a Neon project in **US West (Oregon)** or **US East**.
2. Copy the **direct** connection string (no `-pooler` in the host), with `?sslmode=require`.
3. The Workers build (`npm run cf:ci-build`) creates the tables, regions and categories. To do it from a
   computer instead:

   ```bash
   DATABASE_URL="<direct string>" npx prisma migrate deploy
   DATABASE_URL="<direct string>" npm run db:seed     # regions, categories, and data/seed/listings.csv if present
   ```

   Listings: sign in as an admin and use **Admin → Imports** for the listings CSV.

## 3. Hyperdrive

Cloudflare dashboard → **Storage & Databases → Hyperdrive → Create configuration**, name
`idaholegal-db`, paste the **direct** Neon string. Copy the configuration **ID** into `wrangler.jsonc`
(`hyperdrive[0].id`) and commit it. The ID is not a secret.

## 4. The Worker (Workers Builds from GitHub)

1. **Workers & Pages → Create → Import a repository**, pick this repository and the branch to deploy.
2. Build settings:
   - Build command: `npm run cf:ci-build` (applies database migrations, adds regions and categories,
     then builds; the build reads the database, so it needs the tables first)
   - Deploy command: `npx opennextjs-cloudflare deploy`
3. **Build variables** (needed while building, because `NEXT_PUBLIC_*` values are built into pages and
   some pages are prerendered from the database):

   | Setting | Value |
   |---|---|
   | `DATABASE_URL` | the direct Neon string |
   | `NEXT_PUBLIC_SITE_URL` | `https://idaholegal.org` |
   | `NEXT_PUBLIC_GA_ID`, `NEXT_PUBLIC_IMAGE_HOST`, … | if you use them |

   These live under the Worker's **Settings → Builds → Variables and secrets**, not the runtime
   variables in step 4. Add `DATABASE_URL` there as a **Secret**. In the same Builds panel, set the
   production branch to the branch that holds `wrangler.jsonc` and the Hyperdrive ID (this project
   uses `claude/cloudflare-workers`); a push to that branch starts a production build.

4. **Settings → Variables and Secrets** of the Worker (runtime). Use **Secret** for anything private:

   | Setting | Value |
   |---|---|
   | `AUTH_SECRET` | `openssl rand -base64 32` |
   | `ADMIN_EMAILS` | your address |
   | `CRON_SECRET` | `openssl rand -hex 32` |
   | `CONTACT_EMAIL`, `RESEND_API_KEY`, `EMAIL_FROM` | as in DEPLOY.md §4 |
   | `STRIPE_*` | as in DEPLOY.md §6 |
   | `NEWSLETTER_ENABLED`, `MAILING_ADDRESS` | as in DEPLOY.md §10 |

   `AUTH_TRUST_HOST=true` and `NEXT_PUBLIC_SITE_URL` are already set in `wrangler.jsonc`. No runtime
   `DATABASE_URL` is needed: `worker.ts` gives the app Hyperdrive's connection string as `DATABASE_URL`. Add
   everything else here as a **Secret**: each deploy replaces plain-text dashboard variables with the
   `vars` in `wrangler.jsonc`, but secrets stay.

From a computer instead: `npx wrangler login`, then `wrangler secret put AUTH_SECRET` (and so on), then
`npm run cf:deploy`.

## 5. Domain

Worker → **Settings → Domains & Routes → Add → Custom domain**: `idaholegal.org`, and again for
`www.idaholegal.org` (the app redirects `www` to the apex). If the domain is attached to a Pages
project, remove it there first. SSL/TLS: **Full (strict)**.

## 6. Scheduled jobs

The schedules in `wrangler.jsonc` match the old `vercel.json`. At each one, `worker.ts` calls the
route through the Worker's own service binding with `Authorization: Bearer $CRON_SECRET`, and logs the
status and the start of the JSON reply (Worker → **Logs**). Check each from the dashboard: Worker →
**Settings → Triggers → Cron Triggers**, or locally with `npm run cf:preview` and the scheduled-event
URL Wrangler prints.

## 7. Check

- `https://idaholegal.org/api/health` answers `{"status":"ok","database":"ok",...}` (it answers 503 with
  `"configuration":"incomplete"` until Stripe and Resend are set; the reason is in Admin → Settings).
- The home page, a city page and search load; sign-in sends an email.

## Local preview

```bash
cp .env.example .dev.vars     # then fill in; wrangler reads .dev.vars
npm run cf:preview            # builds and serves the Worker on http://localhost:8787
```

The Hyperdrive binding uses `localConnectionString` from `wrangler.jsonc` (a local Postgres) during preview.
