import Link from "next/link";
import { StaticPage } from "@/components/static-page";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({ title: "DMCA and Copyright Policy", description: "How to report content on IdahoLegal.org that you believe infringes your copyright, how to send a counter-notice, and how we handle repeat infringement.", path: "/dmca" });

export default function Page() {
  const contact = process.env.CONTACT_EMAIL ?? "info@idaholegal.org";
  return (
    <StaticPage title="DMCA and copyright policy" path="/dmca" updated="December 18, 2026">
      <p>IdahoLegal.org respects the rights of copyright owners and expects the providers, reviewers and other people who submit content to do the same. We respond to notices of claimed infringement under the Digital Millennium Copyright Act (DMCA), 17 U.S.C. § 512.</p>
      <h2>What this covers</h2>
      <p>Most directory information comes from public records and official sources, as our <Link href="/editorial-policy">editorial policy</Link> explains. This policy covers content that someone else supplied and that you believe copies your work, such as a logo, photo, practice description, review or article.</p>
      <h2>Reporting infringement</h2>
      <p>Send a written notice to our copyright agent at <a href={`mailto:${contact}`}>{contact}</a> with the subject line &ldquo;DMCA notice&rdquo;. To be valid, the notice must include:</p>
      <ol>
        <li>Your physical or electronic signature, as the copyright owner or a person authorized to act for the owner.</li>
        <li>A description of the copyrighted work you believe was infringed.</li>
        <li>The address (URL) of each page on IdahoLegal.org where the material appears, and a description of the material, so we can find it.</li>
        <li>Your name, mailing address, telephone number and email address.</li>
        <li>A statement that you have a good-faith belief that the use is not authorized by the copyright owner, its agent or the law.</li>
        <li>A statement that the information in the notice is accurate and, under penalty of perjury, that you are the owner or authorized to act for the owner.</li>
      </ol>
      <p>When we receive a valid notice we remove or disable the material promptly and tell the person who supplied it. Knowingly misrepresenting that material is infringing can make you liable for damages under 17 U.S.C. § 512(f).</p>
      <h2>Counter-notice</h2>
      <p>If material you supplied was removed and you believe that was a mistake or that you have the right to use it, you can send a counter-notice to the same address with the subject line &ldquo;DMCA counter-notice&rdquo;. It must include:</p>
      <ol>
        <li>Your physical or electronic signature.</li>
        <li>A description of the material that was removed and the address where it appeared before removal.</li>
        <li>A statement under penalty of perjury that you have a good-faith belief the material was removed as a result of mistake or misidentification.</li>
        <li>Your name, mailing address and telephone number, and a statement that you consent to the jurisdiction of the federal district court for your address (or, if you are outside the United States, for any district where IdahoLegal.org may be found), and that you will accept service of process from the person who sent the original notice.</li>
      </ol>
      <p>We forward a valid counter-notice to the person who sent the original notice. Unless they tell us within 10 business days that they have filed a court action, we may restore the material 10 to 14 business days after we received the counter-notice.</p>
      <h2>Repeat infringers</h2>
      <p>We end the accounts, listing claims and featured subscriptions of people who repeatedly infringe others&apos; copyrights, in appropriate circumstances.</p>
      <h2>Other requests</h2>
      <p>To correct a listing, use &ldquo;Report incorrect information&rdquo; on the listing. To have your listing or personal information removed, see <Link href="/privacy#remove">Remove my information</Link>. Questions about this policy: <a href={`mailto:${contact}`}>{contact}</a> or our <Link href="/contact">contact page</Link>.</p>
    </StaticPage>
  );
}
