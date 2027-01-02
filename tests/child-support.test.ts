import { describe, expect, it } from "vitest";
import { basicSupport, calculate, SCHEDULE } from "@/lib/tools/child-support";

describe("Rule 120 schedule", () => {
  it("matches the monthly amounts printed in Rule 120(i)(1) for the first ten brackets", () => {
    // Per-month column of the rule's tables, brackets 1–10.
    const printed: Record<number, number[]> = {
      1: [150, 142, 125, 117, 108, 200, 150, 100, 83, 83],
      2: [217, 208, 192, 183, 167, 283, 217, 150, 133, 133],
      3: [250, 242, 225, 217, 200, 333, 267, 200, 183, 183],
      4: [275, 267, 250, 242, 225, 367, 300, 233, 217, 217],
      5: [300, 292, 275, 267, 250, 400, 333, 267, 250, 250],
    };
    for (const k of [1, 2, 3, 4, 5] as const) {
      expect(basicSupport(150_000, k).steps.map((s) => s.monthly)).toEqual(printed[k]);
      expect(SCHEDULE[k]).toHaveLength(11);
    }
  });

  it("reproduces the rule's worked example: two children, $35,000 combined, $709 a month", () => {
    expect(basicSupport(35_000, 2).monthly).toBe(709);
  });

  it("reproduces the rule's payer share: 71% of $709 is $506", () => {
    const r = calculate({ children: 2, A: { grossMonthly: 25_000 / 12 }, B: { grossMonthly: 10_000 / 12 }, custody: { kind: "primary", livesWith: "B" } });
    expect(r.ok && r.support).toEqual({ from: "A", to: "B", monthly: 506 });
  });

  it("reproduces footnote 3: $312 allowance for one other child on $1,800 a month", () => {
    const r = calculate({ children: 1, A: { grossMonthly: 1_800, otherChildrenInHome: 1 }, B: { grossMonthly: 2_000 }, custody: { kind: "primary", livesWith: "B" } });
    expect(r.ok && r.A.otherChildrenDeduction).toBe(312);
    expect(r.ok && r.A.guidelinesMonthly).toBe(1_488);
  });
});

describe("custody", () => {
  const base = { A: { grossMonthly: 3_000 }, B: { grossMonthly: 2_000 } };

  it("primary custody: the report's test case, $1,109 basic and $665 from the 60% earner", () => {
    const r = calculate({ children: 2, ...base, custody: { kind: "primary", livesWith: "B" } });
    expect(r.ok && r.basic.monthly).toBe(1_109);
    expect(r.ok && r.support).toEqual({ from: "A", to: "B", monthly: 665 });
  });

  it("shared custody: 1.5 multiplier, income share, other parent's time, offset", () => {
    const r = calculate({ children: 2, ...base, custody: { kind: "shared", nightsWithA: 146 } });
    // A: 1.5 × 1109 × 60% × 60% = 598.86; B: 1.5 × 1109 × 40% × 40% = 266.16
    expect(r.ok && r.obligations).toEqual({ A: 599, B: 266 });
    expect(r.ok && r.support).toEqual({ from: "A", to: "B", monthly: 333 });
  });

  it("shared custody at 25% or less falls back to the regular schedule", () => {
    const r = calculate({ children: 2, ...base, custody: { kind: "shared", nightsWithA: 91 } });
    expect(r.ok && r.method).toBe("primary");
    expect(r.ok && r.support).toEqual({ from: "A", to: "B", monthly: 665 });
  });

  it("shared custody never exceeds the all-with-the-other-parent amount", () => {
    const r = calculate({ children: 1, A: { grossMonthly: 9_000 }, B: { grossMonthly: 0 }, custody: { kind: "shared", nightsWithA: 100 } });
    if (!r.ok) throw new Error("expected a result");
    expect(r.support!.monthly).toBeLessThanOrEqual(Math.round(r.basic.monthly * r.A.share));
  });

  it("split custody follows the rule's three-child example", () => {
    const r = calculate({ children: 3, ...base, custody: { kind: "split", childrenWithA: 2 } });
    // Basic $1,301 ÷ 3 = $433.67 a child. A's home: 1.5 × 433.67 + 433.67; B's home: 1.5 × 433.67.
    expect(r.ok && r.basic.monthly).toBe(1_301);
    expect(r.ok && r.obligations).toEqual({ A: 390, B: 434 });
    expect(r.ok && r.support).toEqual({ from: "B", to: "A", monthly: 44 });
  });

  it("split custody needs a child in each home", () => {
    expect(calculate({ children: 2, ...base, custody: { kind: "split", childrenWithA: 2 } })).toEqual({ ok: false, reason: "invalid-split" });
  });
});

describe("adjustments and limits", () => {
  it("applies the $50 per child presumption", () => {
    const r = calculate({ children: 3, A: { grossMonthly: 300 }, B: { grossMonthly: 3_000 }, custody: { kind: "primary", livesWith: "B" } });
    expect(r.ok && r.support?.monthly).toBe(150);
    expect(r.ok && r.minimumApplied).toBe(true);
    expect(r.ok && r.notes.join(" ")).toMatch(/\$800/);
  });

  it("moves spousal maintenance paid in this case from payer to recipient", () => {
    const r = calculate({ children: 1, A: { grossMonthly: 5_000, maintenancePaidMonthly: 1_000 }, B: { grossMonthly: 1_000 }, custody: { kind: "primary", livesWith: "B" } });
    expect(r.ok && [r.A.guidelinesMonthly, r.B.guidelinesMonthly]).toEqual([4_000, 2_000]);
  });

  it("splits child care and insurance by income share", () => {
    const r = calculate({ children: 1, A: { grossMonthly: 4_000, healthInsuranceMonthly: 200 }, B: { grossMonthly: 1_000, childCareMonthly: 500 }, custody: { kind: "primary", livesWith: "B" } });
    if (!r.ok) throw new Error("expected a result");
    expect(r.support).toEqual({ from: "A", to: "B", monthly: 594 });
    expect(r.childCare.transfer).toEqual({ from: "A", to: "B", monthly: 400 });
    expect(r.healthInsurance.transfer).toEqual({ from: "B", to: "A", monthly: 40 });
    expect(r.combined).toEqual({ from: "A", to: "B", monthly: 954 });
  });

  it("stops above $150,000 combined and above five children", () => {
    expect(calculate({ children: 1, A: { grossMonthly: 13_000 }, B: { grossMonthly: 0 }, custody: { kind: "primary", livesWith: "B" } })).toMatchObject({ ok: false, reason: "over-cap" });
    expect(calculate({ children: 6, A: { grossMonthly: 3_000 }, B: { grossMonthly: 0 }, custody: { kind: "primary", livesWith: "B" } })).toMatchObject({ ok: false, reason: "too-many-children" });
    expect(calculate({ children: 1, A: { grossMonthly: 12_500 }, B: { grossMonthly: 0 }, custody: { kind: "primary", livesWith: "B" } })).toMatchObject({ ok: true });
  });
});
