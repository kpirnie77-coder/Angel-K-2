import Link from "next/link";
import { ToolPage, type Faq } from "@/components/tools/tool-page";
import { RecordClearingChecker } from "@/components/tools/record-clearing-checker";
import { tool } from "@/data/tools";
import { pageMetadata } from "@/lib/seo";
import { LINKS } from "@/lib/tools/record-clearing";

const info = tool("idaho-expungement-eligibility-checker");
export const metadata = pageMetadata({ title: info.title, description: info.description, path: info.path });

const faqs: Faq[] = [
  {
    q: "What is the difference between expungement and shielding in Idaho?",
    a: "Expungement under Idaho Code § 67-3004(10) removes the fingerprint and criminal history record for an arrest that never led to a charge within a year, an acquittal or a dismissal. Shielding under § 67-3004(11), often called the Clean Slate Act, hides a conviction from the public after a court hearing. Shielded records still exist, and police, prosecutors and courts can see them.",
  },
  {
    q: "How long do I have to wait to shield a record in Idaho?",
    a: "At least five years after you finish the whole sentence, including probation, parole, fines and restitution. During that time and until the hearing you can't have a new conviction, a pending case, probation or parole for a later conviction, or a restraining order in effect.",
  },
  {
    q: "Which offenses can be shielded under Idaho's Clean Slate Act?",
    a: "Misdemeanors other than 13 assaultive or violent offenses listed in the law, such as assault, battery, domestic battery, stalking, excessive DUI and indecent exposure, plus felony possession of a controlled substance under Idaho Code § 37-2732(a), (c) or (e). Other felonies don't qualify.",
  },
  {
    q: "How much does it cost to file a Clean Slate petition?",
    a: "The Idaho Supreme Court's Clean Slate instructions, dated January 1, 2024 and still posted on its website, say there is no filing fee. Getting certified copies of court papers may cost a small fee.",
  },
  {
    q: "How many times can I shield a record?",
    a: "A court can grant only one shielding petition in your lifetime. It can cover one offense, or several offenses from a single incident or transaction, so choose carefully.",
  },
  {
    q: "Is a withheld judgment eligible?",
    a: "A case dismissed after a withheld judgment under Idaho Code § 19-2604(1) can't be expunged under § 67-3004(10), but it may still be shielded if the offense qualifies and the waiting period has passed.",
  },
  {
    q: "Are my answers private?",
    a: "Yes. The checker runs in your browser. Nothing you choose is sent to IdahoLegal.org or saved, and your answers disappear when you close the page.",
  },
];

export default function Page() {
  return (
    <ToolPage
      info={info}
      lede="Answer a few questions to see whether you may be able to expunge or shield an Idaho criminal record, the earliest month you could file and which official form to use. Your answers never leave your device."
      quickAnswer={{
        question: "Can I get my record expunged in Idaho?",
        answer:
          "Idaho offers two paths. If you were never charged within a year of an arrest, were acquitted, or had every charge dismissed, you can ask the Idaho State Police to expunge the record. Most misdemeanors and felony drug possession can be shielded from the public by a court five years after the sentence ends, once in a lifetime.",
      }}
      explainer={
        <>
          <h2 id="how-heading" className="text-2xl font-bold">
            How record clearing works in Idaho
          </h2>
          <p>
            People often search for &ldquo;expungement&rdquo;, but Idaho mostly offers shielding for convictions. Both paths are in{" "}
            <a href={LINKS.statute} rel="noopener">
              Idaho Code § 67-3004
            </a>
            .
          </p>
          <h3>Expungement: no charge, acquittal or dismissal</h3>
          <p>
            If you were arrested or cited and not charged within one year, were found not guilty of every offense, or had every charge dismissed, you can ask the Idaho State Police in writing to expunge the fingerprint and criminal history record, and ask the court to seal its file. A dismissal after a withheld judgment under § 19-2604(1) doesn&apos;t count.
          </p>
          <h3>Shielding: the Clean Slate Act</h3>
          <p>You may petition the court in your original case to shield a conviction from public view if all of these are true:</p>
          <ul>
            <li>The offense is a misdemeanor not on the list of 13 excluded offenses, or felony possession of a controlled substance.</li>
            <li>At least five years have passed since every part of your sentence ended.</li>
            <li>Since then you have no new conviction, no pending case, no probation or parole for a later conviction and no restraining order in effect.</li>
            <li>You have never had a shielding petition granted before.</li>
          </ul>
          <p>
            The court holds a hearing, and the prosecutor can notify any victim. The judge must find that you have been held accountable and that shielding wouldn&apos;t compromise public safety or any victim&apos;s safety. If granted, the case is treated as never having happened for most purposes, though police, prosecutors and courts keep access. The petition form and instructions are on the Idaho Supreme Court&apos;s{" "}
            <a href={LINKS.cleanSlate} rel="noopener">
              Clean Slate Act page
            </a>
            .
          </p>
          <p>
            Because the judge decides, this checker can only say you <em>may</em> qualify. An{" "}
            <Link href="/criminal-defense">Idaho criminal defense attorney</Link> can review your record and argue your petition.
          </p>
        </>
      }
      faqs={faqs}
      sources={[
        { label: "Idaho Code § 67-3004, shielding of records from disclosure", url: LINKS.statute },
        { label: "Idaho Supreme Court, Clean Slate Act petition and instructions", url: LINKS.cleanSlate },
        { label: "Idaho State Police, Expungement Application (PDF)", url: LINKS.ispApplication },
        { label: "Idaho courts iCourt portal (case search)", url: LINKS.icourt },
      ]}
    >
      <RecordClearingChecker />
    </ToolPage>
  );
}
