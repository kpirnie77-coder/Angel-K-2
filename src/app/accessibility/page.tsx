import { StaticPage } from "@/components/static-page";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({ title: "Accessibility Statement", description: "IdahoLegal.org aims to meet WCAG 2.2 Level AA. Learn about the accessibility features of the site and how to report a barrier.", path: "/accessibility" });

export default function Page() {
  const contact = process.env.CONTACT_EMAIL ?? "hello@idaholegal.org";
  return (
    <StaticPage title="Accessibility statement" path="/accessibility" updated="December 10, 2026">
      <p>We want everyone, including people who are blind or have low vision, to be able to find legal help on IdahoLegal.org. Our goal is to meet the Web Content Accessibility Guidelines (WCAG) 2.2 at Level AA.</p>
      <h2>What we do</h2>
      <ul>
        <li>Every page has a &ldquo;Skip to main content&rdquo; link, one main heading and a logical heading structure, and labeled navigation regions.</li>
        <li>The site works with a keyboard alone and shows a clear focus outline.</li>
        <li>Text and controls meet AA contrast in both the light and the dark theme, and the site supports Windows High Contrast mode.</li>
        <li>Every form field has a visible label. Hints and errors are announced with the field.</li>
        <li>Search works without JavaScript, and the number of results is announced to screen readers.</li>
        <li>Links that leave the site say so to screen-reader users, and links in text are underlined.</li>
        <li>Buttons and links are at least 44 by 44 pixels.</li>
        <li>Animations are turned off when your system asks for reduced motion.</li>
        <li>Text can be enlarged to 200% and the layout adapts down to 320 pixels wide without sideways scrolling.</li>
      </ul>
      <h2>How we test</h2>
      <p>We test with automated tools (axe and Lighthouse), keyboard-only navigation, and the NVDA and VoiceOver screen readers.</p>
      <h2>Report a barrier</h2>
      <p>If something on the site doesn&apos;t work for you, email <a href={`mailto:${contact}`}>{contact}</a> and tell us the page and the problem. We aim to reply within two business days and can give you the information another way in the meantime.</p>
    </StaticPage>
  );
}
