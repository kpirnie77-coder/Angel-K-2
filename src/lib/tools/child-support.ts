/**
 * Idaho child support estimate under I.R.F.L.P. Rule 120 (Idaho Child Support Guidelines), as amended
 * effective November 16, 2026. Pure functions, no I/O: the calculator page runs them in the browser.
 *
 * Source: https://isc.idaho.gov/rules-procedure/print/irfl/120 (read January 2, 2027).
 * - (i)(1) schedules: a percentage of each bracket of combined annual Guidelines Income, "rounded off to
 *   the nearest dollar". The rule's own example in (i)(3)(B) adds the rounded monthly amount of each
 *   bracket ($217 + $208 + $192 + $92 = $709), so this module does the same.
 * - (f) adjustments to gross income, (i)(4) shared custody, (i)(6) split custody, (c)(4) the $50 per child
 *   presumption and the $800 low-income review, (g)(1) child care and (g)(4) health insurance sharing.
 *
 * The top bracket ("next $290,000", up to $440,000) prints dollar amounts that don't match its own
 * percentages (one child: 5% of $290,000 is $14,500 but the table prints $15,100), so estimates stop at
 * MAX_COMBINED_ANNUAL until the owner decides how to handle that bracket.
 */

export type ChildCount = 1 | 2 | 3 | 4 | 5;

/** Bracket widths of combined annual Guidelines Income, in dollars. */
export const BRACKET_WIDTHS = [10_000, 10_000, 10_000, 10_000, 10_000, 20_000, 20_000, 20_000, 20_000, 20_000, 290_000] as const;

/** Percent of each bracket, by number of children (Rule 120(i)(1)). */
export const SCHEDULE: Record<ChildCount, readonly number[]> = {
  1: [18, 17, 15, 14, 13, 12, 9, 6, 5, 5, 5],
  2: [26, 25, 23, 22, 20, 17, 13, 9, 8, 8, 8],
  3: [30, 29, 27, 26, 24, 20, 16, 12, 11, 11, 11],
  4: [33, 32, 30, 29, 27, 22, 18, 14, 13, 13, 13],
  5: [36, 35, 33, 32, 30, 24, 20, 16, 15, 15, 15],
};

/** Estimates stop here (combined annual Guidelines Income). See the note at the top of the file. */
export const MAX_COMBINED_ANNUAL = 150_000;
/** Rule 120(i)(7): the schedules end at $440,000; a court sets anything above it. */
export const SCHEDULE_END_ANNUAL = 440_000;
/** Rule 120(c)(4). */
export const MIN_PER_CHILD_MONTHLY = 50;
export const LOW_INCOME_MONTHLY = 800;
/** Rule 120(i)(4)(A): shared custody needs more than 25% of overnights with each parent. */
export const SHARED_THRESHOLD = 0.25;
export const NIGHTS_PER_YEAR = 365;

export const RULE_AMENDED = "November 16, 2026";
export const LAST_CHECKED = "January 2, 2027";

export type BracketStep = { from: number; to: number; percent: number; amountUsed: number; monthly: number };

/**
 * Basic monthly support for `children` on `annualIncome` of combined Guidelines Income: the sum of each
 * bracket's monthly amount, each rounded to the nearest dollar, as in the rule's worked example.
 */
export function basicSupport(annualIncome: number, children: ChildCount): { monthly: number; steps: BracketStep[] } {
  const pct = SCHEDULE[children];
  const steps: BracketStep[] = [];
  let left = Math.max(0, annualIncome);
  let from = 0;
  for (let i = 0; i < BRACKET_WIDTHS.length && left > 0; i++) {
    const used = Math.min(left, BRACKET_WIDTHS[i]);
    steps.push({ from, to: from + BRACKET_WIDTHS[i], percent: pct[i], amountUsed: used, monthly: Math.round((used * pct[i]) / 100 / 12) });
    left -= used;
    from += BRACKET_WIDTHS[i];
  }
  return { monthly: steps.reduce((s, x) => s + x.monthly, 0), steps };
}

export type ParentInput = {
  /** Gross monthly income before taxes, from every source (Rule 120(e)). */
  grossMonthly: number;
  /** Court-ordered or regularly paid child support or spousal maintenance for another relationship (f)(1), (f)(3). */
  otherSupportPaidMonthly?: number;
  /** Spousal maintenance this parent pays the other parent in this case (f)(2); counted as the other parent's income. */
  maintenancePaidMonthly?: number;
  /** Children of another relationship who live in this parent's home (f)(4). */
  otherChildrenInHome?: number;
  /** Work-related child care this parent pays for the children in this case (g)(1). */
  childCareMonthly?: number;
  /** The children's share of health insurance premiums this parent pays (g)(4). */
  healthInsuranceMonthly?: number;
};

export type Custody =
  | { kind: "primary"; livesWith: "A" | "B" }
  | { kind: "shared"; nightsWithA: number }
  | { kind: "split"; childrenWithA: number };

export type Input = { children: number; A: ParentInput; B: ParentInput; custody: Custody };

export type ParentIncome = {
  gross: number;
  maintenanceReceived: number;
  otherSupportPaid: number;
  maintenancePaid: number;
  otherChildrenDeduction: number;
  guidelinesMonthly: number;
  share: number;
};

/** One parent-to-parent amount. `from` pays `to` each month. */
export type Transfer = { from: "A" | "B"; to: "A" | "B"; monthly: number } | null;

export type Result =
  | { ok: false; reason: "no-children" | "too-many-children" | "no-income" | "over-cap" | "invalid-split"; combinedAnnual?: number }
  | {
      ok: true;
      children: ChildCount;
      combinedMonthly: number;
      combinedAnnual: number;
      basic: { monthly: number; steps: BracketStep[] };
      A: ParentIncome;
      B: ParentIncome;
      /** How custody was treated (shared can fall back to primary when a parent has 25% or less). */
      method: "primary" | "shared" | "split";
      custodyNote?: string;
      /** Each parent's amount before offsetting, for shared and split custody. */
      obligations?: { A: number; B: number };
      /** Basic support after custody adjustments, before shared costs. */
      support: Transfer;
      /** True when the $50 per child presumption raised the primary-custody amount. */
      minimumApplied: boolean;
      /** True when a cap ("no more than if all children lived with the other parent") limited the amount. */
      capApplied: boolean;
      childCare: { total: number; A: number; B: number; transfer: Transfer };
      healthInsurance: { total: number; A: number; B: number; transfer: Transfer };
      /** Basic support plus the child care and insurance shares, if they are paid as one monthly amount. */
      combined: Transfer;
      notes: string[];
    };

const money = (n: number | undefined) => (Number.isFinite(n) && (n as number) > 0 ? (n as number) : 0);

function parentIncome(self: ParentInput, other: ParentInput): Omit<ParentIncome, "share"> {
  const gross = money(self.grossMonthly);
  const maintenanceReceived = money(other.maintenancePaidMonthly);
  const otherSupportPaid = money(self.otherSupportPaidMonthly);
  const maintenancePaid = money(self.maintenancePaidMonthly);
  const k = Math.min(5, Math.max(0, Math.floor(money(self.otherChildrenInHome)))) as 0 | ChildCount;
  // (f)(4): the Guidelines amount for that child "using only that parent's income" (footnote 3 uses gross income).
  const otherChildrenDeduction = k ? basicSupport((gross + maintenanceReceived) * 12, k).monthly : 0;
  const guidelinesMonthly = Math.max(0, gross + maintenanceReceived - otherSupportPaid - maintenancePaid - otherChildrenDeduction);
  return { gross, maintenanceReceived, otherSupportPaid, maintenancePaid, otherChildrenDeduction, guidelinesMonthly };
}

/** Who pays whom for a shared cost, so each parent ends up bearing their income share. */
function shareCost(paidA: number, paidB: number, shareA: number): { total: number; A: number; B: number; transfer: Transfer } {
  const total = paidA + paidB;
  const A = Math.round(total * shareA);
  const B = total - A;
  const aOwes = A - paidA; // positive: A owes B
  const transfer: Transfer = Math.round(aOwes) === 0 ? null : aOwes > 0 ? { from: "A", to: "B", monthly: Math.round(aOwes) } : { from: "B", to: "A", monthly: Math.round(-aOwes) };
  return { total, A, B, transfer };
}

const signed = (t: Transfer) => (t ? (t.from === "A" ? t.monthly : -t.monthly) : 0);
const fromSigned = (n: number): Transfer => (Math.round(n) === 0 ? null : n > 0 ? { from: "A", to: "B", monthly: Math.round(n) } : { from: "B", to: "A", monthly: Math.round(-n) });

export function calculate(input: Input): Result {
  const n = Math.floor(input.children);
  if (!(n >= 1)) return { ok: false, reason: "no-children" };
  if (n > 5) return { ok: false, reason: "too-many-children" };
  const children = n as ChildCount;

  const a = parentIncome(input.A, input.B);
  const b = parentIncome(input.B, input.A);
  const combinedMonthly = a.guidelinesMonthly + b.guidelinesMonthly;
  const combinedAnnual = Math.round(combinedMonthly * 12);
  if (combinedMonthly <= 0) return { ok: false, reason: "no-income" };
  if (combinedAnnual > MAX_COMBINED_ANNUAL) return { ok: false, reason: "over-cap", combinedAnnual };

  const A: ParentIncome = { ...a, share: a.guidelinesMonthly / combinedMonthly };
  const B: ParentIncome = { ...b, share: 1 - A.share };
  const basic = basicSupport(combinedAnnual, children);
  const notes: string[] = [];

  let method: "primary" | "shared" | "split" = input.custody.kind;
  let custodyNote: string | undefined;
  let obligations: { A: number; B: number } | undefined;
  let supportSigned = 0; // positive: A pays B
  let minimumApplied = false;
  let capApplied = false;
  let livesWith: "A" | "B" = "A";

  if (input.custody.kind === "shared") {
    const nights = Math.min(NIGHTS_PER_YEAR, Math.max(0, Math.round(input.custody.nightsWithA)));
    const pA = nights / NIGHTS_PER_YEAR;
    const pB = 1 - pA;
    if (pA <= SHARED_THRESHOLD || pB <= SHARED_THRESHOLD) {
      method = "primary";
      livesWith = pA > pB ? "A" : "B";
      custodyNote = `One parent has 25% or less of the overnights (${Math.round(Math.min(pA, pB) * 100)}%), so Rule 120 uses the regular schedule amount instead of the shared custody formula.`;
    } else {
      const obA = Math.round(1.5 * basic.monthly * A.share * pB);
      const obB = Math.round(1.5 * basic.monthly * B.share * pA);
      obligations = { A: obA, B: obB };
      supportSigned = obA - obB;
      custodyNote = `Parent A has ${nights} overnights (${Math.round(pA * 100)}%) and Parent B has ${NIGHTS_PER_YEAR - nights} (${Math.round(pB * 100)}%).`;
    }
  } else if (input.custody.kind === "split") {
    const withA = Math.floor(input.custody.childrenWithA);
    const withB = children - withA;
    if (withA < 1 || withB < 1) return { ok: false, reason: "invalid-split" };
    const perChild = basic.monthly / children;
    const equal = Math.min(withA, withB);
    const homeA = equal * 1.5 * perChild + (withA - equal) * perChild;
    const homeB = equal * 1.5 * perChild + (withB - equal) * perChild;
    const obA = Math.round(homeB * A.share); // A pays toward the children living with B
    const obB = Math.round(homeA * B.share);
    obligations = { A: obA, B: obB };
    supportSigned = obA - obB;
    custodyNote = `${withA} ${withA === 1 ? "child lives" : "children live"} with Parent A and ${withB} with Parent B.`;
  } else {
    livesWith = input.custody.livesWith;
  }

  if (method === "primary") {
    const payer = livesWith === "A" ? B : A;
    let amount = Math.round(basic.monthly * payer.share);
    if (amount < MIN_PER_CHILD_MONTHLY * children) {
      amount = MIN_PER_CHILD_MONTHLY * children;
      minimumApplied = true;
    }
    supportSigned = livesWith === "A" ? -amount : amount;
  } else {
    // "In no event will a parent be required to pay more support than the parent would have paid had there
    // not been split or shared custody and all children were residing with the other parent."
    const payer = supportSigned > 0 ? A : B;
    const cap = Math.round(basic.monthly * payer.share);
    if (Math.abs(supportSigned) > cap) {
      supportSigned = Math.sign(supportSigned) * cap;
      capApplied = true;
    }
    if (Math.abs(supportSigned) > 0 && Math.abs(supportSigned) < MIN_PER_CHILD_MONTHLY * children) {
      notes.push(`Rule 120 presumes a minimum of $${MIN_PER_CHILD_MONTHLY} a month per child. A court decides how that applies with ${method} custody.`);
    }
  }

  const support = fromSigned(supportSigned);
  const payerGross = support ? (support.from === "A" ? A.gross : B.gross) : 0;
  if (support && payerGross < LOW_INCOME_MONTHLY) {
    notes.push(`The paying parent's income is under $${LOW_INCOME_MONTHLY} a month. Rule 120 asks the court to review both parents' incomes and living expenses so the paying parent keeps enough to live on.`);
  }

  const childCare = shareCost(money(input.A.childCareMonthly), money(input.B.childCareMonthly), A.share);
  const healthInsurance = shareCost(money(input.A.healthInsuranceMonthly), money(input.B.healthInsuranceMonthly), A.share);
  const combined = fromSigned(supportSigned + signed(childCare.transfer) + signed(healthInsurance.transfer));

  return { ok: true, children, combinedMonthly, combinedAnnual, basic, A, B, method, custodyNote, obligations, support, minimumApplied, capApplied, childCare, healthInsurance, combined, notes };
}
