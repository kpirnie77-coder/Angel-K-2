import { describe, expect, it } from "vitest";
import { articleExcerpt, firstParagraph, sentences } from "@/lib/blog/excerpt";

describe("articleExcerpt", () => {
  it("takes the first two sentences of the opening paragraph when they fit", () => {
    const md = "Buying a home late in the year used to come with a property tax catch in Idaho. When a home became eligible partway through the year, the exemption was prorated.\n\n## What changed\n\nMore.";
    expect(articleExcerpt(md)).toBe("Buying a home late in the year used to come with a property tax catch in Idaho. When a home became eligible partway through the year, the exemption was prorated.");
  });

  it("keeps only the first sentence when two would be too long", () => {
    const first = "Drive past the Lowe's on Overland Road in Boise, the retail strip along Bullock Street in Pocatello, or the main roads into Twin Falls, and you will probably pass a thin black pole topped with a small solar panel and a camera.";
    expect(articleExcerpt(`${first} It is not a red-light or speed camera, and it photographs the back of every vehicle that passes by on the road.`)).toBe(first);
  });

  it("strips links and emphasis, and skips headings, embeds and images before the prose", () => {
    const md = "## Intro\n\n![photo](/x.jpg)\n\nhttps://www.youtube.com/watch?v=abc\n\n[Senate Bill 1240](https://legislature.idaho.gov/x) enacts the *Uniform Guardianship* Act, often called **UGCOPA**. It rewrites Chapter 5.";
    expect(articleExcerpt(md)).toBe("Senate Bill 1240 enacts the Uniform Guardianship Act, often called UGCOPA. It rewrites Chapter 5.");
  });

  it("takes the second sentence from the next paragraph when the first paragraph is one sentence", () => {
    const md = "The furnace quits on a January night in Ammon, eight below outside.\n\n## Heading\n\nIdaho has no statewide heat season law at all.";
    expect(articleExcerpt(md)).toBe("The furnace quits on a January night in Ammon, eight below outside. Idaho has no statewide heat season law at all.");
  });

  it("doesn't end a sentence at legal abbreviations or initials", () => {
    expect(sentences("On October 28, the court ended Tucker v. State in Docket No. 52355. Justice G. Richard Moeller wrote it.")).toEqual([
      "On October 28, the court ended Tucker v. State in Docket No. 52355.",
      "Justice G. Richard Moeller wrote it.",
    ]);
    expect(sentences("The U.S. Supreme Court agreed. Idaho followed.")).toEqual(["The U.S. Supreme Court agreed.", "Idaho followed."]);
  });

  it("cuts an over-long first sentence at a word with an ellipsis", () => {
    const out = articleExcerpt(`${"word ".repeat(80)}end.`, null, 100);
    expect(out.length).toBeLessThanOrEqual(100);
    expect(out.endsWith("word…")).toBe(true);
  });

  it("falls back to the summary when the body has no prose", () => {
    expect(firstParagraph("## Heading\n\n| a | b |\n| --- | --- |")).toBe("");
    expect(articleExcerpt("## Heading", "The summary.")).toBe("The summary.");
  });
});
