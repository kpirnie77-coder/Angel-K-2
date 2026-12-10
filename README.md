# IdahoLegal.org

Statewide directory of Idaho attorneys, law firms and legal service providers.
Next.js 15 · PostgreSQL 16 · Prisma · Auth.js · Stripe · Tailwind CSS.

See **CLAUDE.md** for the full spec, the owner's decisions and project conventions.

## Local setup

```bash
cp .env.example .env              # set DATABASE_URL, AUTH_SECRET, ADMIN_EMAILS
npm install
npx prisma migrate deploy
npm run db:seed                   # Idaho regions/counties/cities + taxonomy; imports data/seed/listings.csv if present
npm run dev
```

Sign in at `/signin` with an address listed in `ADMIN_EMAILS` to get the admin role. Without
`RESEND_API_KEY`, the magic link is printed in the dev server log.

## Docs

- `docs/CSV_FORMAT.md`: listing import columns and rules
- `docs/APPENDICES.md`: Appendix A (geography), B (taxonomy), D (disclaimers)

## Stripe (test mode)

```bash
STRIPE_SECRET_KEY=sk_test_… npm run stripe:setup   # prints the price IDs to add to .env
stripe listen --forward-to localhost:3000/api/stripe/webhook   # prints STRIPE_WEBHOOK_SECRET
```

Webhook events: `checkout.session.completed`, `customer.subscription.updated`,
`customer.subscription.deleted`, `invoice.payment_failed`. Enable the Customer Portal
(cancel + update payment method) in the Stripe dashboard. Test card: `4242 4242 4242 4242`.

The daily `/api/cron/stripe-reconcile` job (see `vercel.json`) ends placements that stay past due
for more than 7 days. It requires `CRON_SECRET`.

## Tests

```bash
npm test                                   # unit tests
DATABASE_URL=… npm test                    # plus database integration tests (import rules, featured lifecycle)
NODE_PATH=$(npm root -g) node scripts/a11y-audit.cjs http://localhost:3000 [sessionToken]
```
