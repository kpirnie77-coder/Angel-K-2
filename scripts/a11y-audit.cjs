// Accessibility audit: axe-core WCAG 2.2 A/AA rules on key pages, light and dark themes.
// Usage: node scripts/a11y-audit.cjs [baseUrl] [adminSessionToken]
const { chromium } = require("playwright");
const AxeBuilder = require("@axe-core/playwright").default;

const base = process.argv[2] ?? "http://localhost:3000";
const session = process.argv[3];
const pages = (process.env.A11Y_PAGES ?? "/,/lawyers,/lawyers/boise,/personal-injury/boise,/search?q=injury,/signin,/about,/privacy,/accessibility,/sitemap,/blog,/contact,/editorial-policy,/dui-defense/idaho-falls,/not-a-page").split(",");
const adminPages = (process.env.A11Y_ADMIN_PAGES ?? "/admin,/admin/listings,/admin/imports,/admin/duplicates,/admin/claims,/admin/subscriptions,/admin/audit,/admin/listings/new,/admin/blog,/admin/leads,/admin/privacy,/admin/bar-checks,/admin/reviews,/admin/redirects,/admin/settings").split(",");

(async () => {
const browser = await chromium.launch();
let failures = 0;
for (const theme of ["light", "dark"]) {
  const ctx = await browser.newContext();
  if (session) await ctx.addCookies([{ name: "authjs.session-token", value: session, url: base }]);
  await ctx.addInitScript((t) => localStorage.setItem("theme", t), theme);
  const page = await ctx.newPage();
  for (const path of [...pages, ...(session ? adminPages : [])]) {
    await page.goto(base + path, { waitUntil: "load" });
    await page.waitForTimeout(300);
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
    const v = r.violations;
    failures += v.length;
    console.log(`${v.length ? "FAIL" : "ok  "} [${theme}] ${path}${v.length ? "" : ` (${r.passes.length} rules passed)`}`);
    for (const x of v) console.log(`   - ${x.id} (${x.impact}): ${x.help} — ${x.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
  }
  await ctx.close();
}
await browser.close();
process.exit(failures ? 1 : 0);
})();
