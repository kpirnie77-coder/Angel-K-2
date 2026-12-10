/**
 * Pre-launch check: `npm run preflight` (reads .env), or `npm run preflight -- --env-file .env.production.local`
 * after `vercel env pull .env.production.local --environment=production`.
 * Add `--live` to also check Stripe (price and webhook endpoint) and the deployed /api/health.
 * Prints setting NAMES and problems, never values. Exits 1 when anything must be fixed before launch.
 */
import { existsSync, readdirSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { INTEGRATIONS, checkEnv } from "../src/lib/env";

const args = process.argv.slice(2);
const envFile = args.includes("--env-file") ? args[args.indexOf("--env-file") + 1] : ".env";
if (envFile && existsSync(envFile)) process.loadEnvFile(envFile);
const live = args.includes("--live");

const WEBHOOK_EVENTS = ["checkout.session.completed", "customer.subscription.updated", "customer.subscription.deleted", "invoice.payment_failed"];

let failures = 0;
const line = (mark: "ok" | "warn" | "FAIL", text: string) => {
  if (mark === "FAIL") failures++;
  console.log(`${mark === "ok" ? "  ok  " : mark === "warn" ? " warn " : " FAIL "} ${text}`);
};

async function main() {
  console.log(`\nIdahoLegal.org preflight (${envFile && existsSync(envFile) ? envFile : "environment only"})\n`);

  console.log("Services");
  for (const i of INTEGRATIONS) {
    const missing = i.keys.filter((k) => !process.env[k]?.trim());
    if (missing.length === 0) line("ok", i.name);
    else if (i.optional && missing.length === i.keys.length) line("warn", `${i.name}: off (optional)`);
    else line(i.optional ? "warn" : "FAIL", `${i.name}: missing ${missing.join(", ")}`);
  }

  console.log("\nSettings");
  const problems = checkEnv(process.env, true).filter((p) => !p.message.endsWith("is not set."));
  if (problems.length === 0) line("ok", "All set values have the right format");
  for (const p of problems) line(p.level === "error" ? "FAIL" : "warn", p.message);

  console.log("\nDatabase");
  if (!process.env.DATABASE_URL) line("FAIL", "DATABASE_URL is not set");
  else {
    const db = new PrismaClient();
    try {
      const applied = await db.$queryRaw<{ migration_name: string }[]>`SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`;
      const done = new Set(applied.map((r) => r.migration_name));
      const pending = readdirSync("prisma/migrations", { withFileTypes: true }).filter((d) => d.isDirectory() && !done.has(d.name)).map((d) => d.name);
      if (pending.length) line("FAIL", `${pending.length} migration(s) not applied: run npx prisma migrate deploy`);
      else line("ok", `Connected; all ${done.size} migrations applied`);
      const [regions, categories, published] = await Promise.all([
        db.region.count(),
        db.category.count(),
        db.organization.count({ where: { status: "PUBLISHED" } }),
      ]);
      if (regions === 0 || categories === 0) line("FAIL", "Reference data missing: run npm run db:seed");
      else line("ok", `${regions} regions, ${categories} categories`);
      if (published === 0) line("warn", "No published listings yet: import the seed CSV (npm run db:seed) or use Admin → Imports");
      else line("ok", `${published} published listings`);
      const admins = await db.user.count({ where: { role: "ADMIN" } });
      if (admins === 0) line("warn", "No admin account yet: sign in with an address in ADMIN_EMAILS");
      else line("ok", `${admins} admin account(s)`);
    } catch (e) {
      line("FAIL", `Can't use the database: ${(e as Error).message.split("\n").find(Boolean)}`);
    } finally {
      await db.$disconnect();
    }
  }

  if (live) {
    console.log("\nLive checks");
    const site = process.env.NEXT_PUBLIC_SITE_URL;
    if (process.env.STRIPE_SECRET_KEY) {
      const { default: Stripe } = await import("stripe");
      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
      try {
        const price = await stripe.prices.retrieve(process.env.STRIPE_PRICE_FEATURED_MONTHLY ?? "");
        const right = price.active && price.unit_amount === 5000 && price.currency === "usd" && price.recurring?.interval === "month";
        line(right ? "ok" : "FAIL", right ? "Stripe monthly price is $50/month and active" : "Stripe monthly price isn't an active $50/month USD price");
      } catch (e) {
        line("FAIL", `Stripe price: ${(e as Error).message}`);
      }
      try {
        const want = `${site}/api/stripe/webhook`;
        const endpoints = await stripe.webhookEndpoints.list({ limit: 100 });
        const hook = endpoints.data.find((w) => w.url === want && w.status === "enabled");
        if (!hook) line("FAIL", `No enabled Stripe webhook endpoint for ${want}`);
        else {
          const missing = hook.enabled_events.includes("*") ? [] : WEBHOOK_EVENTS.filter((e) => !hook.enabled_events.includes(e));
          line(missing.length ? "FAIL" : "ok", missing.length ? `Stripe webhook is missing events: ${missing.join(", ")}` : "Stripe webhook endpoint sends the needed events");
        }
      } catch (e) {
        line("FAIL", `Stripe webhooks: ${(e as Error).message}`);
      }
    }
    if (site) {
      try {
        const res = await fetch(`${site}/api/health`, { signal: AbortSignal.timeout(10_000) });
        const body = (await res.json()) as { status?: string; database?: string; configuration?: string };
        line(res.ok ? "ok" : "FAIL", `${site}/api/health: ${body.status} (database ${body.database}, configuration ${body.configuration})`);
      } catch (e) {
        line("FAIL", `${site}/api/health: ${(e as Error).message}`);
      }
    }
  }

  console.log(failures ? `\n${failures} problem(s) to fix before launch.\n` : "\nReady.\n");
  process.exit(failures ? 1 : 0);
}

main();
