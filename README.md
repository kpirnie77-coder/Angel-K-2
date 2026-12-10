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
