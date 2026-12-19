import { describe, expect, it } from "vitest";
import { shareLinks } from "@/lib/blog/share";

describe("article share links", () => {
  const l = shareLinks({ url: "https://idaholegal.org/blog/a-b", title: "Idaho & you", summary: "Short summary." });
  it("encodes the article address and title for each network", () => {
    expect(l.facebook).toBe("https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fidaholegal.org%2Fblog%2Fa-b");
    expect(l.x).toBe("https://x.com/intent/post?text=Idaho%20%26%20you&url=https%3A%2F%2Fidaholegal.org%2Fblog%2Fa-b");
    expect(l.reddit).toContain("title=Idaho%20%26%20you");
    expect(l.whatsapp).toBe("https://wa.me/?text=Idaho%20%26%20you%20https%3A%2F%2Fidaholegal.org%2Fblog%2Fa-b");
  });
  it("puts the summary and link in the email body", () => {
    expect(l.email.startsWith("mailto:?subject=Idaho%20%26%20you&body=")).toBe(true);
    expect(decodeURIComponent(l.email.split("body=")[1])).toBe("Short summary.\n\nRead it on IdahoLegal.org: https://idaholegal.org/blog/a-b");
  });
});
