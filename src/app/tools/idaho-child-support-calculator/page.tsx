import Link from "next/link";
import { BadgeCheck } from "lucide-react";
import { ToolPage, type Faq } from "@/components/tools/tool-page";
import { ChildSupportCalculator } from "@/components/tools/child-support-calculator";
import { tool } from "@/data/tools";
import { pageMetadata } from "@/lib/seo";
import { RULE_AMENDED } from "@/lib/tools/child-support";

const info = tool("idaho-child-support-calculator");
export const metadata = pageMetadata({ title: info.title, description: info.description, path: info.path });

const faqs: Faq[] = [
  {
    q: "Is this calculator up to date with the November 2026 rule change?",
    a: `Yes. It follows Idaho Rule of Family Law Procedure 120 as amended effective ${RULE_AMENDED}, the current version the Idaho Supreme Court publishes. We checked every percentage and formula against that text.`,
  },
  {
    q: "What counts as income for Idaho child support?",
    a: "Gross income before taxes from almost any source: wages, salary, commissions, bonuses, self-employment profit, rental income, Social Security, unemployment, workers' compensation, disability, pensions and spousal maintenance received. Child support a parent receives for a child is not counted. A court can also count income a parent could earn if they are voluntarily unemployed or underemployed.",
  },
  {
    q: "How does shared custody change child support in Idaho?",
    a: "If each parent has the children for more than 25% of the overnights in a year, Rule 120 multiplies basic support by 1.5, splits it by income share and by the other parent's share of overnights, and offsets the two amounts. A parent never pays more than they would if the children lived full time with the other parent.",
  },
  {
    q: "Is there a minimum child support amount in Idaho?",
    a: "Rule 120 presumes support of at least $50 a month per child, and says support should rarely be zero. If the paying parent earns under $800 a month, the court reviews both parents' incomes and expenses so the paying parent can still meet basic needs.",
  },
  {
    q: "Are child care and health insurance included?",
    a: "Not in basic support. Rule 120 splits reasonable work-related child care and the children's health insurance premiums between the parents by income share. Uncovered medical, dental, vision and counseling costs are shared the same way, and any single course of treatment over $500 needs both parents' written approval in advance or a court order.",
  },
  {
    q: "Why does my result differ by a dollar from another calculator?",
    a: "Rule 120 rounds each income bracket's monthly amount to the nearest dollar and adds them, as its own worked example does. Calculators that round only once at the end can be a dollar apart.",
  },
  {
    q: "Does this calculator work for incomes over $150,000 a year?",
    a: "Not yet. The amounts Rule 120 prints for combined incomes above $150,000 don't match the percentages beside them, so we stop there rather than guess. For combined income above $440,000, a court sets any additional support using factors such as the children's needs and standard of living.",
  },
  {
    q: "Can a judge order a different amount?",
    a: "Yes. The guidelines amount is presumed correct, but a judge can depart from it when evidence shows it would be inappropriate. The judge must state the guidelines amount on the record and explain the reason for the difference.",
  },
];

export default function Page() {
  return (
    <ToolPage
      info={info}
      lede="Estimate monthly child support under the Idaho Child Support Guidelines in a few minutes. It handles sole, shared and split custody, child care and health insurance, and shows every step of the math."
      quickAnswer={{
        question: "How is child support calculated in Idaho?",
        answer:
          "Idaho adds both parents' gross monthly incomes after a few adjustments, applies Rule 120's percentage schedule for the number of children, and divides the result by each parent's share of the combined income. The parent with fewer overnights pays their share. Shared custody (over 25% of nights each), child care and health insurance change the amount.",
      }}
      extraNotice={
        <p className="mt-4 inline-flex items-center gap-2 rounded-full border-2 border-success px-4 py-1.5 text-sm font-semibold text-success">
          <BadgeCheck aria-hidden="true" className="size-5" />
          Updated for Rule 120 as amended effective {RULE_AMENDED}
        </p>
      }
      explainer={
        <>
          <h2 id="how-heading" className="text-2xl font-bold">
            How Idaho child support is calculated
          </h2>
          <p>
            Idaho courts use the Idaho Child Support Guidelines in{" "}
            <a href="https://isc.idaho.gov/rules-procedure/print/irfl/120" rel="noopener">
              Idaho Rule of Family Law Procedure 120
            </a>
            . The rule assumes both parents share the cost of raising their children in proportion to their incomes. This calculator follows the version amended effective {RULE_AMENDED}.
          </p>
          <ol>
            <li>
              <strong>Find each parent&apos;s Guidelines Income.</strong> Start with gross monthly income, add spousal maintenance received, and subtract support paid for another relationship, spousal maintenance paid in this case, and an allowance for other children living in the home.
            </li>
            <li>
              <strong>Apply the schedule.</strong> Combine the two incomes, convert to a yearly figure and apply the percentage for each bracket. For two children, that is 26% of the first $10,000, 25% of the next $10,000 and so on, with lower rates as income rises.
            </li>
            <li>
              <strong>Split it by income.</strong> Each parent is responsible for their share of the combined income. The parent with 25% or fewer of the overnights pays their share to the other parent.
            </li>
            <li>
              <strong>Adjust for parenting time.</strong> Shared and split custody use a 1.5 multiplier and offset the two parents&apos; amounts. The results&apos; &ldquo;Show the math&rdquo; section walks through it.
            </li>
            <li>
              <strong>Add shared costs.</strong> Work-related child care and the children&apos;s health insurance premiums are divided by the same income shares.
            </li>
          </ol>
          <h3>A worked example</h3>
          <p>
            Two children live with one parent. The parents earn $3,000 and $2,000 a month, or $60,000 a year combined. The schedule gives $217 + $208 + $192 + $183 + $167 for the first $50,000 and $142 for the next $10,000, a total of $1,109 a month. The parent with the children less often earns 60% of the combined income, so they would pay about $665 a month.
          </p>
          <h3>What this calculator leaves out</h3>
          <p>
            The court&apos;s Child Support Worksheet also divides the tax benefit of claiming the children, using the tax tables linked from Rule 120. It can also reduce support during an extended visit of 14 days or more, count income a parent could earn, and handle more than five children. An{" "}
            <Link href="/child-custody">Idaho child support lawyer</Link> can help with those.
          </p>
        </>
      }
      faqs={faqs}
      sources={[
        { label: "Idaho Rule of Family Law Procedure 120, Idaho Child Support Guidelines", url: "https://isc.idaho.gov/rules-procedure/print/irfl/120", note: `amended effective ${RULE_AMENDED}` },
        { label: "Idaho Court Assistance Office (self-help forms and worksheets)", url: "https://courtselfhelp.idaho.gov/" },
      ]}
    >
      <ChildSupportCalculator />
    </ToolPage>
  );
}
