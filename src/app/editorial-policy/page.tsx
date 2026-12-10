import { StaticPage } from "@/components/static-page";
import { pageMetadata } from "@/lib/seo";
import { REJECT_REASONS } from "@/lib/reviews";

export const metadata = pageMetadata({ title: "Editorial Policy", description: "How IdahoLegal.org sources listings, writes and reviews articles, uses AI tools, cites Idaho law and corrects mistakes.", path: "/editorial-policy" });

export default function Page() {
  return (
    <StaticPage title="Editorial policy" path="/editorial-policy" updated="December 10, 2026">
      <h2>Listings</h2>
      <ul>
        <li>Every fact on a listing traces to a stored source with a link and the date we retrieved it.</li>
        <li>We never fabricate listings, ratings, reviews, credentials or bar numbers.</li>
        <li>We respect websites&apos; robots.txt files and terms of service. Where a source does not allow automated collection, we only link to it.</li>
        <li>Third-party ratings are shown only as summaries with attribution and a link to the source. Until our official integrations are live, we show none.</li>
      </ul>
      <h2>Articles</h2>
      <ul>
        <li>Articles are about Idaho law specifically and cite the Idaho Code section, court rule, case or bill they discuss.</li>
        <li>We do not invent case names, docket numbers or bill numbers. If a claim can&apos;t be verified, we leave it out.</li>
        <li>Drafts may be prepared with AI tools. We say so on every such article, and no article is published until a person has reviewed it.</li>
        <li>Research is limited to official Idaho sources (the Legislature, the courts, the Idaho State Bar and state agencies), published case law and established Idaho news outlets. Every source an article relies on is listed at the end with the date we retrieved it.</li>
        <li>Automated checks block approval if an article cites a bill, statute, case or docket number that doesn&apos;t appear in one of its sources.</li>
        <li>Articles about legislation, rule changes or Idaho case law are reviewed by an Idaho-licensed attorney, who is credited by name.</li>
        <li>Articles give general information, not legal advice, and point readers to an Idaho lawyer for advice about their situation.</li>
      </ul>
      <h2 id="reviews">Visitor reviews</h2>
      <p>When visitor reviews are turned on, anyone can review a provider they have dealt with. Our rules:</p>
      <ul>
        <li>Reviewers confirm their email address before a review is considered. We never show or share that address.</li>
        <li>A person reads every review before it is published. We publish it exactly as written or not at all: we never edit a review&apos;s words, and providers cannot pay to change, hide or remove one.</li>
        <li>Each provider can post one public response to each review.</li>
        <li>We show each review&apos;s rating as written. We don&apos;t calculate average scores or mark up ratings for search engines.</li>
        <li>Reviews are the reviewer&apos;s opinion, not ours, and are not endorsements.</li>
      </ul>
      <p>We reject or take down a review only for one of these reasons:</p>
      <ul>
        {REJECT_REASONS.map((r) => (
          <li key={r}>{r}.</li>
        ))}
      </ul>
      <p>To report a review that breaks these rules, use the contact form and choose &ldquo;Report a review&rdquo;.</p>
      <h2>Corrections</h2>
      <p>If we get something wrong, contact us. We correct errors promptly and note significant corrections on the article.</p>
    </StaticPage>
  );
}
