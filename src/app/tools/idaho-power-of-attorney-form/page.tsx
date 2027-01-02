import Link from "next/link";
import { Scale } from "lucide-react";
import { ToolPage, type Faq } from "@/components/tools/tool-page";
import { PoaBuilder } from "@/components/tools/poa-builder";
import { tool } from "@/data/tools";
import { pageMetadata } from "@/lib/seo";
import { STATUTE_URL } from "@/lib/tools/poa-form";

const info = tool("idaho-power-of-attorney-form");
export const metadata = pageMetadata({ title: info.title, description: info.description, path: info.path });

const faqs: Faq[] = [
  {
    q: "Does a power of attorney need to be notarized in Idaho?",
    a: "The statutory form's signature section says a notary is required for recording and for real property. If your agent may need to sell, mortgage or manage land or buildings, or you may record the document, sign in front of an Idaho notary. Ask an attorney whether to notarize in other cases.",
  },
  {
    q: "When does an Idaho power of attorney take effect?",
    a: "Immediately, unless you say otherwise in the Special Instructions. Some people want it to start only if they become incapacitated. That takes careful wording, so have an attorney draft it.",
  },
  {
    q: "Is this power of attorney durable?",
    a: "Yes. The form says your agent can act whether or not you are able to act for yourself, and the agent's authority continues until your death unless you revoke it or the agent resigns.",
  },
  {
    q: "Can I name two agents?",
    a: "The form names one agent, with up to two successor agents who step in only if the one before can't or won't act. To name a coagent who serves at the same time, add it in the Special Instructions. Coagents don't have to act together unless you say so.",
  },
  {
    q: "Does this form cover medical decisions?",
    a: "No. It covers property and money only. Health care decisions need a separate durable power of attorney for health care or living will. Idaho Legal Aid Services offers health care forms, and an estate planning attorney can prepare one.",
  },
  {
    q: "How do I revoke a power of attorney?",
    a: "The agent must stop acting when they learn you revoked it. Tell your agent in writing, get back copies if you can, and let banks and others who have a copy know. An attorney can help you revoke it in a way people will accept.",
  },
  {
    q: "Is my information saved or sent anywhere?",
    a: "No. The form is built in your browser and is never sent to IdahoLegal.org or saved. When you close the page, your answers are gone, so print or save the PDF before you leave.",
  },
];

export default function Page() {
  return (
    <ToolPage
      info={info}
      lede="Fill in Idaho's statutory financial power of attorney with plain-language help on each section, then print it to initial, sign and notarize. The wording comes straight from Idaho Code § 15-12-301."
      quickAnswer={{
        question: "How do I make a power of attorney in Idaho?",
        answer:
          "Idaho law includes a statutory power of attorney form in Idaho Code § 15-12-301. You name an agent and any successors, initial each power you want to grant, add any special instructions, and sign. The form says a notary is required to record it and for real property. It covers property and money, not health care.",
      }}
      extraNotice={
        <div className="mt-4 flex max-w-3xl gap-3 rounded-lg border-2 border-primary bg-background p-4">
          <Scale aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-primary" />
          <p>
            <strong>We recommend having an Idaho attorney review your completed form before you sign it</strong>, so it accurately reflects what you intend.{" "}
            <Link href="/estate-planning" className="link font-semibold">
              Find an estate planning lawyer
            </Link>
          </p>
        </div>
      }
      explainer={
        <>
          <h2 id="how-heading" className="text-2xl font-bold">
            How an Idaho power of attorney works
          </h2>
          <p>
            A power of attorney lets you (the principal) give another person (your agent) authority to handle your property and money. Idaho adopted the Uniform Power of Attorney Act, and{" "}
            <a href={STATUTE_URL} rel="noopener">
              Idaho Code § 15-12-301
            </a>{" "}
            sets out a standard form. A document substantially in that form has the meaning the act gives it, which is why this builder keeps the statute&apos;s words and only fills in the blanks.
          </p>
          <h3>The parts of the form</h3>
          <ul>
            <li>
              <strong>Agent and successors.</strong> One agent, plus up to two successor agents who act only if the one before can&apos;t or won&apos;t.
            </li>
            <li>
              <strong>General authority.</strong> Thirteen subjects, from real property and bank accounts to taxes and retirement plans. You initial each one you grant, or initial &ldquo;All Preceding Subjects&rdquo;.
            </li>
            <li>
              <strong>Specific authority.</strong> Eight powers, such as making gifts or changing beneficiary designations, that your agent never has unless you initial them, because they can shrink your property or change who inherits it.
            </li>
            <li>
              <strong>Limits and special instructions.</strong> An agent who isn&apos;t your ancestor, spouse or descendant can&apos;t use your property to benefit themselves unless you say so. Special instructions can add coagents, a delayed start or other limits.
            </li>
            <li>
              <strong>Conservator nomination.</strong> Who you&apos;d want a court to appoint if one is ever needed.
            </li>
            <li>
              <strong>Information for your agent.</strong> The agent&apos;s legal duties and the events that end their authority, printed with the form.
            </li>
          </ul>
          <h3>Signing it</h3>
          <p>
            Write your initials by hand beside each power you grant, then sign and date the form. Sign in front of an Idaho notary if it may be recorded or used for real property. Give your agent a copy and keep the original somewhere safe. If anything about the form or your situation is unclear, an{" "}
            <Link href="/estate-planning">Idaho estate planning lawyer</Link> or <Link href="/elder-law">elder law attorney</Link> can help.
          </p>
        </>
      }
      faqs={faqs}
      sources={[
        { label: "Idaho Code § 15-12-301, statutory form power of attorney", url: STATUTE_URL },
        { label: "Idaho Code Title 15, Chapter 12, Uniform Power of Attorney Act", url: "https://legislature.idaho.gov/statutesrules/idstat/Title15/T15CH12/" },
        { label: "Idaho Legal Aid Services, power of attorney and health care forms", url: "https://idaholegalaid.org/node/1279/interactive-form-durable-power-attorney-health-care-and-living-will" },
      ]}
    >
      <PoaBuilder />
    </ToolPage>
  );
}
