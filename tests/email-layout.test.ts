/** Shared email layout: escaping, links, accessibility attributes. */
import { describe, expect, it } from "vitest";
import { renderEmail, textToHtml } from "@/lib/email-layout";

describe("email layout", () => {
  it("escapes text and links URLs without swallowing punctuation", () => {
    const html = textToHtml("Hi <Sam> & co.\nOpen https://idaholegal.org/dashboard.\n\nSecond paragraph (see https://idaholegal.org/a?b=1&c=2).");
    expect(html).toContain("Hi &lt;Sam&gt; &amp; co.<br>");
    expect(html).toContain('<a href="https://idaholegal.org/dashboard" style=');
    expect(html).toContain(">https://idaholegal.org/dashboard</a>.");
    expect(html).toContain('href="https://idaholegal.org/a?b=1&amp;c=2"');
    expect(html).toContain("</a>).");
    expect(html.match(/<p /g)).toHaveLength(2);
  });

  it("is a complete, labelled, accessible document", () => {
    const html = renderEmail({ subject: 'Review of "Smith & Co"', text: "Body", action: { label: "Open dashboard", url: "https://idaholegal.org/dashboard" } });
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).toContain('<html lang="en">');
    expect(html).toContain("<title>Review of &quot;Smith &amp; Co&quot;</title>");
    expect(html).toContain('role="article" aria-roledescription="email" aria-label="Review of &quot;Smith &amp; Co&quot;"');
    expect(html).toContain("<h1");
    expect(html).toContain(">Open dashboard</a>");
    expect(html).toContain("not a law firm or lawyer referral service");
    // The only image is the logo, which carries alt text; nothing depends on seeing it.
    expect(html.match(/<img /g)?.length ?? 0).toBe(1);
    expect(html).toMatch(/<img src="[^"]+\/brand\/logo-email.png"[^>]+alt="IdahoLegal.org, Idaho Legal Web Directory"/);
    expect(html).not.toContain("<script");
  });
});
