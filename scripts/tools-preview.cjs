// Screenshots of the free tool pages with sample answers filled in, for review before launch.
// Usage: NODE_PATH=... node scripts/tools-preview.cjs [baseUrl] [outDir]
const { chromium } = require("playwright");
const AxeBuilder = require("@axe-core/playwright").default;
const fs = require("fs");

const base = process.argv[2] ?? "http://localhost:3000";
const out = process.argv[3] ?? "tools-preview";
fs.mkdirSync(out, { recursive: true });

const sizes = [
  { name: "desktop", width: 1280, height: 900 },
  { name: "phone", width: 390, height: 844 },
];

let violations = 0;
async function shot(page, file) {
  await page.waitForTimeout(400);
  // Audit the filled-in state too (results, error lists, the printed form), not just the empty page.
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
  violations += r.violations.length;
  console.log(`${r.violations.length ? "FAIL" : "ok  "} axe ${file}${r.violations.length ? "" : ` (${r.passes.length} rules passed)`}`);
  for (const x of r.violations) console.log(`   - ${x.id} (${x.impact}): ${x.help} — ${x.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
  await page.screenshot({ path: `${out}/${file}.png`, fullPage: true });
  console.log("saved", file);
}

(async () => {
  const browser = await chromium.launch();
  for (const theme of ["light", "dark"]) {
    for (const size of sizes) {
      const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height } });
      await ctx.addInitScript((t) => localStorage.setItem("theme", t), theme);
      const page = await ctx.newPage();
      const tag = `${size.name}-${theme}`;

      await page.goto(`${base}/`, { waitUntil: "load" });
      const tools = page.locator("#tools-heading").locator("xpath=ancestor::section[1]");
      await tools.screenshot({ path: `${out}/home-tools-${tag}.png` });
      console.log("saved", `home-tools-${tag}`);

      await page.goto(`${base}/tools`, { waitUntil: "load" });
      await shot(page, `tools-index-${tag}`);

      // Child support: two children, $3,000 and $2,000 a month, shared custody, child care.
      await page.goto(`${base}/tools/idaho-child-support-calculator`, { waitUntil: "load" });
      await page.selectOption("#cs-children", "2");
      await page.getByLabel("Parent A's gross income").fill("3,000");
      await page.getByLabel("Parent B's gross income").fill("2000");
      await page.locator("form summary", { hasText: "Child care and health insurance" }).click();
      await page.locator("#cs-B-childCare").fill("400");
      await page.getByRole("button", { name: "Calculate support" }).click();
      await shot(page, `child-support-${tag}`);
      await page.locator("#cs-custody-shared").check();
      await page.getByRole("button", { name: "Calculate support" }).click();
      await page.locator("#cs-result-heading").screenshot({ path: `${out}/child-support-shared-heading-${tag}.png` });

      // Power of attorney.
      await page.goto(`${base}/tools/idaho-power-of-attorney-form`, { waitUntil: "load" });
      await page.locator("#poa-principal-name").fill("Jordan Sample");
      await page.locator("#poa-principal-address").fill("123 Main St, Boise, ID 83702");
      await page.locator("#poa-agent-name").fill("Casey Sample");
      await page.locator("#poa-agent-phone").fill("(208) 555-0100");
      await page.locator("#poa-subject-banks").check();
      await page.locator("#poa-subject-taxes").check();
      await page.getByRole("button", { name: "Create my form" }).click();
      await shot(page, `poa-${tag}`);
      if (theme === "light" && size.name === "desktop") {
        await page.emulateMedia({ media: "print" });
        await page.pdf({ path: `${out}/poa-printed.pdf`, format: "Letter" });
        await page.emulateMedia({ media: "screen" });
        console.log("saved poa-printed.pdf");
      }

      // Record clearing: misdemeanor, sentence ended May 2020.
      await page.goto(`${base}/tools/idaho-expungement-eligibility-checker`, { waitUntil: "load" });
      await page.locator("#rc-outcome-convicted").check();
      await page.locator("#rc-offense-misdemeanor").check();
      await page.locator("#rc-sentenceComplete-yes").check();
      await page.locator("#rc-month").fill("2020-05");
      await page.locator("#rc-laterTrouble-no").check();
      await page.locator("#rc-priorGrant-no").check();
      await page.getByRole("button", { name: "See my result" }).click();
      await shot(page, `record-checker-${tag}`);

      await ctx.close();
    }
  }
  // Error state: submit with no incomes.
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(`${base}/tools/idaho-child-support-calculator`, { waitUntil: "load" });
  await page.getByRole("button", { name: "Calculate support" }).click();
  await shot(page, "child-support-errors");
  await page.goto(`${base}/tools/idaho-power-of-attorney-form`, { waitUntil: "load" });
  await page.getByRole("button", { name: "Create my form" }).click();
  await shot(page, "poa-errors");
  await browser.close();
  if (violations) process.exit(1);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
