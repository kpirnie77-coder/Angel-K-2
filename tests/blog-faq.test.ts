import { describe, expect, it } from "vitest";
import { faqFromMarkdown, faqPageJsonLd } from "@/lib/blog/faq";

describe("faqFromMarkdown", () => {
  it("reads questions and answers from the FAQ section only", () => {
    const md = ["## Intro", "Text.", "## Frequently asked questions", "### Does it apply now?", "Yes, from [January 1](https://x.test).", "", "### Who decides?", "**The court** does.", "## When to talk to a lawyer", "### Not a question", "Ignore me."].join("\n");
    const faqs = faqFromMarkdown(md);
    expect(faqs).toEqual([
      { question: "Does it apply now?", answer: "Yes, from January 1." },
      { question: "Who decides?", answer: "The court does." },
    ]);
    expect(faqPageJsonLd(faqs)["@type"]).toBe("FAQPage");
  });
  it("returns nothing without an FAQ section", () => {
    expect(faqFromMarkdown("## A\n### B\nC")).toEqual([]);
  });
});
