import { describe, expect, it } from "vitest";
import { assess, EXCLUDED_MISDEMEANORS } from "@/lib/tools/record-clearing";

const now = new Date("2027-01-02T12:00:00Z");
const shieldBase = { outcome: "convicted", offense: "misdemeanor", sentenceComplete: "yes", laterTrouble: "no", priorGrant: "no" } as const;

describe("record-clearing screener", () => {
  it("lists the 13 excluded misdemeanors from § 67-3004(11)(b)", () => {
    expect(EXCLUDED_MISDEMEANORS).toHaveLength(13);
  });

  it("points no-charge, acquittal and plain dismissal to expungement", () => {
    for (const outcome of ["not-charged", "acquitted"] as const) expect(assess({ outcome }, now)).toMatchObject({ kind: "may-qualify", path: "expungement" });
    expect(assess({ outcome: "dismissed", withheldJudgmentDismissal: "no" }, now)).toMatchObject({ kind: "may-qualify", path: "expungement" });
  });

  it("sends a § 19-2604(1) dismissal to shielding instead", () => {
    expect(assess({ outcome: "dismissed", withheldJudgmentDismissal: "yes" }, now)).toEqual({ kind: "incomplete" });
    const v = assess({ ...shieldBase, outcome: "dismissed", withheldJudgmentDismissal: "yes", completedMonth: "2020-06" }, now);
    expect(v).toMatchObject({ kind: "may-qualify", path: "shielding" });
  });

  it("counts five years from the end of the sentence", () => {
    expect(assess({ ...shieldBase, completedMonth: "2021-12" }, now)).toMatchObject({ kind: "may-qualify", path: "shielding" });
    expect(assess({ ...shieldBase, completedMonth: "2022-01" }, now)).toMatchObject({ kind: "may-qualify-later", earliest: "January 2027" });
    expect(assess({ ...shieldBase, completedMonth: "2024-05" }, now)).toMatchObject({ kind: "may-qualify-later", earliest: "May 2029" });
  });

  it("rules out excluded misdemeanors, other felonies, unfinished sentences, later trouble and a prior grant", () => {
    expect(assess({ outcome: "convicted", offense: "excluded-misdemeanor" }, now).kind).toBe("unlikely");
    expect(assess({ outcome: "convicted", offense: "other-felony" }, now).kind).toBe("unlikely");
    expect(assess({ outcome: "convicted", offense: "misdemeanor", sentenceComplete: "no" }, now).kind).toBe("unlikely");
    expect(assess({ ...shieldBase, completedMonth: "2015-01", laterTrouble: "yes" }, now).kind).toBe("unlikely");
    expect(assess({ ...shieldBase, completedMonth: "2015-01", priorGrant: "yes" }, now).kind).toBe("unlikely");
  });

  it("accepts felony possession", () => {
    expect(assess({ ...shieldBase, offense: "felony-possession", completedMonth: "2015-01" }, now)).toMatchObject({ kind: "may-qualify", path: "shielding" });
  });

  it("never says a person qualifies outright", () => {
    const v = assess({ ...shieldBase, completedMonth: "2015-01" }, now);
    expect(JSON.stringify(v)).not.toMatch(/\bqualifies\b/i);
  });

  it("asks for more information when unsure", () => {
    expect(assess({ outcome: "unsure" }, now).kind).toBe("need-info");
    expect(assess({ outcome: "convicted", offense: "unsure" }, now).kind).toBe("need-info");
  });
});
