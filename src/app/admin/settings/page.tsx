import { prisma } from "@/lib/db";
import { requireRole, hasRole } from "@/lib/authz";
import { Button } from "@/components/ui/button";
import { setRoleByEmail, setUserRole } from "./actions";

export const metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

/** Each integration: is its configuration present, and what does it turn on? Values are never shown. */
const INTEGRATIONS: { name: string; keys: string[]; does: string; optional?: boolean }[] = [
  { name: "Database", keys: ["DATABASE_URL"], does: "Everything." },
  { name: "Sign-in", keys: ["AUTH_SECRET"], does: "Accounts and the admin area." },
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
  { name: "Image storage (Cloudflare R2)", keys: ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET", "NEXT_PUBLIC_IMAGE_HOST"], does: "Saves approved logos and serves them resized.", optional: true },
];

const SWITCHES: { name: string; key: string; on: () => boolean; does: string }[] = [
  { name: "Display ads", key: "NEXT_PUBLIC_ADS_ENABLED", on: () => process.env.NEXT_PUBLIC_ADS_ENABLED === "true", does: "Shows ads on eligible directory pages and articles. Needs a rebuild to change." },
  { name: "Third-party ratings", key: "SHOW_THIRD_PARTY_RATINGS", on: () => process.env.SHOW_THIRD_PARTY_RATINGS === "true", does: "Shows live Google and Yelp ratings on matched listings." },
  { name: "Visitor reviews", key: "FIRST_PARTY_REVIEWS", on: () => process.env.FIRST_PARTY_REVIEWS === "true", does: "Lets visitors write reviews (verified by email, moderated before publishing)." },
  { name: "Annual price", key: "FEATURE_ANNUAL_PRICE", on: () => process.env.FEATURE_ANNUAL_PRICE === "true", does: "Offers the $500/year featured plan." },
];

const ROLE_LABEL = { VISITOR: "Visitor", OWNER: "Listing owner", EDITOR: "Editor", ADMIN: "Admin" } as const;

export default async function Settings({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const me = await requireRole("EDITOR", "/admin/settings");
  const { msg } = await searchParams;
  const isAdmin = hasRole(me.role, "ADMIN");
  const people = isAdmin ? await prisma.user.findMany({ where: { role: { in: ["EDITOR", "ADMIN", "OWNER"] } }, orderBy: [{ role: "desc" }, { email: "asc" }], take: 200 }) : [];
  const set = (k: string) => Boolean(process.env[k]);
  return (
    <div>
      <h1 className="text-3xl font-bold">Settings</h1>
      {msg ? <p role="status" className="mt-4 rounded-lg border-2 border-success p-3 font-semibold">{msg}</p> : null}
      <p className="mt-2 max-w-3xl">Keys and switches are set in the hosting dashboard (Vercel → Settings → Environment Variables), so secrets never pass through this page. This page shows what is set up.</p>

      <section aria-labelledby="int-h" className="mt-8">
        <h2 id="int-h" className="text-2xl font-bold">Connected services</h2>
        <div className="relative mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="Connected services table">
          <table className="w-full min-w-[640px] text-left text-sm">
            <caption className="sr-only">Connected services and whether each is set up</caption>
            <thead>
              <tr className="border-b-2 border-border">
                <th scope="col" className="py-2 pr-4">Service</th>
                <th scope="col" className="py-2 pr-4">Status</th>
                <th scope="col" className="py-2 pr-4">What it does</th>
                <th scope="col" className="py-2">Setting names</th>
              </tr>
            </thead>
            <tbody>
              {INTEGRATIONS.map((i) => {
                const missing = i.keys.filter((k) => !set(k));
                return (
                  <tr key={i.name} className="border-b border-border align-top">
                    <th scope="row" className="py-2 pr-4 font-semibold">{i.name}</th>
                    <td className="py-2 pr-4">{missing.length === 0 ? "✓ Set up" : missing.length === i.keys.length ? (i.optional ? "Off (optional)" : "✗ Not set up") : `✗ Missing ${missing.join(", ")}`}</td>
                    <td className="py-2 pr-4">{i.does}</td>
                    <td className="py-2 font-mono text-xs">{i.keys.join(", ")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="sw-h" className="mt-10">
        <h2 id="sw-h" className="text-2xl font-bold">Switches</h2>
        <ul className="mt-3 max-w-3xl space-y-3">
          {SWITCHES.map((s) => (
            <li key={s.key} className="rounded-lg border border-border p-3">
              <p className="font-semibold">{s.name}: {s.on() ? "On" : "Off"}</p>
              <p className="text-sm">{s.does} <span className="font-mono text-xs">({s.key}=&quot;true&quot;)</span></p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="people-h" className="mt-10">
        <h2 id="people-h" className="text-2xl font-bold">People and roles</h2>
        {isAdmin ? (
          <>
            <p className="mt-1 max-w-3xl text-muted-foreground">Editors can review listings, claims, imports and the blog. Admins can also see billing and change roles. People sign in first, then appear here once they have a role; addresses in ADMIN_EMAILS become admins automatically.</p>
            <ul className="mt-3 max-w-3xl space-y-3">
              {people.map((u) => (
                <li key={u.id} className="flex flex-wrap items-end justify-between gap-3 rounded-lg border border-border p-3">
                  <div>
                    <p className="font-semibold">{u.email}{u.id === me.id ? " (you)" : ""}</p>
                    <p className="text-sm text-muted-foreground">{u.name ?? ""}</p>
                  </div>
                  <form action={setUserRole} className="flex items-end gap-2">
                    <input type="hidden" name="userId" value={u.id} />
                    <div>
                      <label htmlFor={`role-${u.id}`} className="block text-sm font-semibold">Role<span className="sr-only"> for {u.email}</span></label>
                      <select id={`role-${u.id}`} name="role" defaultValue={u.role} className="block min-h-11 rounded-md border-2 border-input-border bg-background px-3">
                        {Object.entries(ROLE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                    </div>
                    <Button type="submit" variant="outline">Save<span className="sr-only"> role for {u.email}</span></Button>
                  </form>
                </li>
              ))}
            </ul>
            <RoleByEmail />
          </>
        ) : (
          <p className="mt-2">Only admins can change roles.</p>
        )}
      </section>
    </div>
  );
}

function RoleByEmail() {
  return (
    <form action={setRoleByEmail} className="mt-6 flex max-w-3xl flex-wrap items-end gap-3">
      <div className="grow">
        <label htmlFor="grant-email" className="block font-semibold">Make someone an editor</label>
        <p id="grant-email-hint" className="text-sm text-muted-foreground">They must have signed in at least once.</p>
        <input id="grant-email" name="email" type="email" required autoComplete="off" aria-describedby="grant-email-hint" className="block min-h-11 w-full rounded-md border-2 border-input-border bg-background px-3" />
      </div>
      <Button type="submit">Make editor</Button>
    </form>
  );
}
