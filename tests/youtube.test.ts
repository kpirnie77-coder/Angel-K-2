import { describe, expect, it } from "vitest";
import { validateDraft, youtubeId } from "@/lib/blog/validate";

describe("youtube links", () => {
  it("reads Shorts, watch and youtu.be ids", () => {
    expect(youtubeId("https://www.youtube.com/shorts/H6b1qu4IKdU")).toBe("H6b1qu4IKdU");
    expect(youtubeId("https://www.youtube.com/watch?v=H6b1qu4IKdU")).toBe("H6b1qu4IKdU");
    expect(youtubeId("https://youtu.be/H6b1qu4IKdU")).toBe("H6b1qu4IKdU");
  });
  it("ignores other sites and malformed ids", () => {
    expect(youtubeId("https://example.com/shorts/H6b1qu4IKdU")).toBeNull();
    expect(youtubeId("http://www.youtube.com/shorts/H6b1qu4IKdU")).toBeNull();
    expect(youtubeId("https://www.youtube.com/shorts/bad")).toBeNull();
  });
  it("doesn't count an embedded video as an uncited outside link", () => {
    const checks = validateDraft(
      { title: "T", categorySlug: "know-your-rights", bodyMdx: "Text.\n\n[A video](https://www.youtube.com/shorts/H6b1qu4IKdU)\n", sources: [] },
      { internalPaths: new Set(), verifiedCitations: new Set() },
    );
    expect(checks.some((c) => c.code === "link-external")).toBe(false);
  });
});
