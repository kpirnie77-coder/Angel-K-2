"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { MoneyInput, parseMoney, pct, usd } from "@/components/tools/money-input";
import { calculate, MAX_COMBINED_ANNUAL, NIGHTS_PER_YEAR, type Custody, type Result, type Transfer } from "@/lib/tools/child-support";
import { cn } from "@/lib/utils";

type Period = "month" | "year";
type ParentForm = { income: string; period: Period; otherSupport: string; maintenance: string; otherChildren: string; childCare: string; insurance: string };
const blankParent = (): ParentForm => ({ income: "", period: "month", otherSupport: "", maintenance: "", otherChildren: "0", childCare: "", insurance: "" });

const NIGHT_PRESETS = [
  { label: "Every other weekend", nights: 52 },
  { label: "Every other weekend plus a weeknight", nights: 104 },
  { label: "Alternating weeks (50/50)", nights: 183 },
];

const who = (p: "A" | "B") => `Parent ${p}`;
const transferText = (t: Transfer) => (t ? `${who(t.from)} pays ${who(t.to)}` : "Neither parent pays the other");

export function ChildSupportCalculator() {
  const [children, setChildren] = useState("1");
  const [custody, setCustody] = useState<"primary" | "shared" | "split">("primary");
  const [livesWith, setLivesWith] = useState<"A" | "B">("A");
  const [nightsWithA, setNightsWithA] = useState("183");
  const [childrenWithA, setChildrenWithA] = useState("1");
  const [A, setA] = useState<ParentForm>(blankParent);
  const [B, setB] = useState<ParentForm>(blankParent);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [result, setResult] = useState<Result | null>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  const kids = children === "6" ? 6 : Number(children);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const num = (key: string, s: string, label: string) => {
      if (!s.trim()) return 0;
      const v = parseMoney(s);
      if (Number.isNaN(v)) errs[key] = `Enter ${label} as a dollar amount, like 1,250.`;
      return Number.isNaN(v) ? 0 : v;
    };
    const monthly = (p: ParentForm, key: "A" | "B") => {
      if (!p.income.trim()) {
        errs[`${key}-income`] = `Enter ${who(key)}'s gross income. Enter 0 if ${who(key)} has none.`;
        return 0;
      }
      const v = num(`${key}-income`, p.income, `${who(key)}'s income`);
      return p.period === "year" ? v / 12 : v;
    };
    const parent = (p: ParentForm, key: "A" | "B") => ({
      grossMonthly: monthly(p, key),
      otherSupportPaidMonthly: num(`${key}-otherSupport`, p.otherSupport, "the amount"),
      maintenancePaidMonthly: num(`${key}-maintenance`, p.maintenance, "the amount"),
      otherChildrenInHome: Number(p.otherChildren) || 0,
      childCareMonthly: num(`${key}-childCare`, p.childCare, "the child care cost"),
      healthInsuranceMonthly: num(`${key}-insurance`, p.insurance, "the premium"),
    });
    const pa = parent(A, "A");
    const pb = parent(B, "B");
    let c: Custody = { kind: "primary", livesWith };
    if (custody === "shared") {
      const n = Number(nightsWithA);
      if (!/^\d+$/.test(nightsWithA.trim()) || n > NIGHTS_PER_YEAR) errs.nights = `Enter a whole number of overnights from 0 to ${NIGHTS_PER_YEAR}.`;
      c = { kind: "shared", nightsWithA: n };
    } else if (custody === "split") {
      c = { kind: "split", childrenWithA: Number(childrenWithA) };
    }
    setErrors(errs);
    if (Object.keys(errs).length) {
      setResult(null);
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    setResult(calculate({ children: kids, A: pa, B: pb, custody: c }));
    requestAnimationFrame(() => resultRef.current?.focus());
  }

  function reset() {
    setChildren("1");
    setCustody("primary");
    setLivesWith("A");
    setNightsWithA("183");
    setChildrenWithA("1");
    setA(blankParent());
    setB(blankParent());
    setErrors({});
    setResult(null);
  }

  const errorList = Object.entries(errors);

  return (
    <div className="rounded-xl border border-border bg-background shadow-sm">
      <form onSubmit={onSubmit} noValidate className="space-y-8 p-5 sm:p-8 print:hidden" aria-describedby="cs-privacy">
        <p id="cs-privacy" className="text-sm text-muted-foreground">
          Enter amounts before taxes. Nothing you type leaves your device.
        </p>

        {errorList.length ? (
          <div ref={errorRef} tabIndex={-1} role="alert" className="rounded-md border-2 border-danger p-4">
            <h2 className="font-bold text-danger">Please fix {errorList.length === 1 ? "this" : `these ${errorList.length}`} before calculating:</h2>
            <ul className="mt-2 list-disc pl-6">
              {errorList.map(([k, v]) => (
                <li key={k}>
                  <a href={`#cs-${k}`} className="link">
                    {v}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <fieldset className="space-y-5">
          <legend className="text-xl font-bold">
            <StepNumber n={1} />
            Children and parenting time
          </legend>
          <div className="max-w-xs space-y-1">
            <label htmlFor="cs-children" className="block font-semibold">
              Children in this case
            </label>
            <Select
              id="cs-children"
              value={children}
              onChange={(e) => {
                setChildren(e.target.value);
                if (Number(e.target.value) < 2 && custody === "split") setCustody("primary");
                setChildrenWithA("1");
              }}
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={String(n)}>
                  {n}
                </option>
              ))}
              <option value="6">6 or more</option>
            </Select>
          </div>

          <fieldset className="space-y-3">
            <legend className="font-semibold">Where do the children spend their nights?</legend>
            {(
              [
                ["primary", "Mostly with one parent", "The other parent has 25% or fewer of the overnights (about 91 nights a year or fewer)."],
                ["shared", "Shared between both parents", "Each parent has more than 25% of the overnights in a year."],
                ["split", "Split: each parent has at least one child living with them", "Only when there are two or more children."],
              ] as const
            ).map(([value, label, help]) => (
              <Choice key={value} name="cs-custody" value={value} checked={custody === value} onChange={() => setCustody(value)} label={label} help={help} disabled={value === "split" && kids < 2} />
            ))}
          </fieldset>

          {custody === "primary" ? (
            <fieldset className="space-y-3">
              <legend className="font-semibold">The children live mostly with</legend>
              <div className="flex flex-wrap gap-3">
                {(["A", "B"] as const).map((p) => (
                  <Choice key={p} name="cs-lives" value={p} checked={livesWith === p} onChange={() => setLivesWith(p)} label={who(p)} compact />
                ))}
              </div>
            </fieldset>
          ) : null}

          {custody === "shared" ? (
            <div className="space-y-3">
              <div className="max-w-xs space-y-1">
                <label htmlFor="cs-nights" className="block font-semibold">
                  Overnights per year with Parent A
                </label>
                <p id="cs-nights-hint" className="text-sm text-muted-foreground">
                  Out of {NIGHTS_PER_YEAR}. Parent B has the rest.
                </p>
                <input
                  id="cs-nights"
                  type="text"
                  inputMode="numeric"
                  value={nightsWithA}
                  onChange={(e) => setNightsWithA(e.target.value)}
                  aria-describedby={errors.nights ? "cs-nights-hint cs-nights-error" : "cs-nights-hint"}
                  aria-invalid={errors.nights ? true : undefined}
                  className="block min-h-11 w-full rounded-md border-2 border-input-border bg-background px-3 py-2 text-base aria-[invalid=true]:border-danger"
                />
                {errors.nights ? (
                  <p id="cs-nights-error" className="text-sm font-semibold text-danger">
                    <span aria-hidden="true">⚠ </span>
                    {errors.nights}
                  </p>
                ) : null}
              </div>
              <div>
                <p className="text-sm font-semibold" id="cs-presets-label">
                  Common schedules for Parent A:
                </p>
                <div className="mt-2 flex flex-wrap gap-2" role="group" aria-labelledby="cs-presets-label">
                  {NIGHT_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setNightsWithA(String(p.nights))}
                      aria-pressed={nightsWithA === String(p.nights)}
                      className="min-h-11 rounded-full border-2 border-input-border px-4 text-sm font-semibold hover:bg-surface aria-pressed:border-primary aria-pressed:bg-surface"
                    >
                      {p.label} ({p.nights})
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          {custody === "split" && kids >= 2 && kids <= 5 ? (
            <div className="max-w-xs space-y-1">
              <label htmlFor="cs-split" className="block font-semibold">
                Children living with Parent A
              </label>
              <Select id="cs-split" value={childrenWithA} onChange={(e) => setChildrenWithA(e.target.value)} aria-describedby="cs-split-hint">
                {Array.from({ length: kids - 1 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={String(n)}>
                    {n}
                  </option>
                ))}
              </Select>
              <p id="cs-split-hint" className="text-sm text-muted-foreground">
                The other {kids - Number(childrenWithA) === 1 ? "child lives" : `${kids - Number(childrenWithA)} children live`} with Parent B.
              </p>
            </div>
          ) : null}
        </fieldset>

        <fieldset className="space-y-5">
          <legend className="text-xl font-bold">
            <StepNumber n={2} />
            Each parent&apos;s gross income
          </legend>
          <p className="text-muted-foreground">Include wages, overtime that&apos;s a condition of the job, self-employment profit, Social Security, unemployment, disability and other income, before taxes.</p>
          <div className="grid gap-6 md:grid-cols-2">
            {(["A", "B"] as const).map((k) => {
              const p = k === "A" ? A : B;
              const set = k === "A" ? setA : setB;
              return (
                <MoneyInput
                  key={k}
                  id={`cs-${k}-income`}
                  label={`${who(k)}'s gross income`}
                  value={p.income}
                  onChange={(v) => set({ ...p, income: v })}
                  error={errors[`${k}-income`]}
                  suffix={
                    <>
                      <label htmlFor={`cs-${k}-period`} className="sr-only">
                        {who(k)}&apos;s income is per
                      </label>
                      <select
                        id={`cs-${k}-period`}
                        value={p.period}
                        onChange={(e) => set({ ...p, period: e.target.value as Period })}
                        className="min-h-11 rounded-md border-2 border-input-border bg-background px-2 text-base"
                      >
                        <option value="month">per month</option>
                        <option value="year">per year</option>
                      </select>
                    </>
                  }
                />
              );
            })}
          </div>
        </fieldset>

        <details className="group rounded-lg border border-border">
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 p-4 text-lg font-bold">
            <StepNumber n={3} />
            Adjustments to income <span className="font-normal text-muted-foreground">(optional)</span>
          </summary>
          <div className="grid gap-6 border-t border-border p-4 md:grid-cols-2">
            {(["A", "B"] as const).map((k) => {
              const p = k === "A" ? A : B;
              const set = k === "A" ? setA : setB;
              return (
                <fieldset key={k} className="space-y-4">
                  <legend className="font-bold">{who(k)}</legend>
                  <MoneyInput
                    id={`cs-${k}-otherSupport`}
                    label="Support paid for another relationship, per month"
                    hint="Court-ordered child support or spousal maintenance, or support paid regularly without an order."
                    value={p.otherSupport}
                    onChange={(v) => set({ ...p, otherSupport: v })}
                    error={errors[`${k}-otherSupport`]}
                  />
                  <MoneyInput
                    id={`cs-${k}-maintenance`}
                    label={`Spousal maintenance paid to ${who(k === "A" ? "B" : "A")} in this case, per month`}
                    hint={`Don't also include it in ${who(k === "A" ? "B" : "A")}'s income. The calculator moves it for you.`}
                    value={p.maintenance}
                    onChange={(v) => set({ ...p, maintenance: v })}
                    error={errors[`${k}-maintenance`]}
                  />
                  <div className="space-y-1">
                    <label htmlFor={`cs-${k}-otherChildren`} className="block font-semibold">
                      Children from another relationship living with {who(k)}
                    </label>
                    <Select id={`cs-${k}-otherChildren`} value={p.otherChildren} onChange={(e) => set({ ...p, otherChildren: e.target.value })}>
                      {[0, 1, 2, 3, 4, 5].map((n) => (
                        <option key={n} value={String(n)}>
                          {n}
                        </option>
                      ))}
                    </Select>
                  </div>
                </fieldset>
              );
            })}
          </div>
        </details>

        <details className="group rounded-lg border border-border">
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 p-4 text-lg font-bold">
            <StepNumber n={4} />
            Child care and health insurance <span className="font-normal text-muted-foreground">(optional)</span>
          </summary>
          <div className="grid gap-6 border-t border-border p-4 md:grid-cols-2">
            {(["A", "B"] as const).map((k) => {
              const p = k === "A" ? A : B;
              const set = k === "A" ? setA : setB;
              return (
                <fieldset key={k} className="space-y-4">
                  <legend className="font-bold">Paid by {who(k)}</legend>
                  <MoneyInput
                    id={`cs-${k}-childCare`}
                    label="Work-related child care, per month"
                    hint="Care needed so a parent can work, or attend school if a court imputes income."
                    value={p.childCare}
                    onChange={(v) => set({ ...p, childCare: v })}
                    error={errors[`${k}-childCare`]}
                  />
                  <MoneyInput
                    id={`cs-${k}-insurance`}
                    label="Children's health insurance premium, per month"
                    hint="Only the part of the premium that covers these children."
                    value={p.insurance}
                    onChange={(v) => set({ ...p, insurance: v })}
                    error={errors[`${k}-insurance`]}
                  />
                </fieldset>
              );
            })}
          </div>
        </details>

        <div className="flex flex-wrap gap-3">
          <Button type="submit" size="lg">
            Calculate support
          </Button>
          <Button type="button" variant="outline" size="lg" onClick={reset}>
            Start over
          </Button>
        </div>
      </form>

      {result ? <Results result={result} headingRef={resultRef} /> : null}
    </div>
  );
}

function StepNumber({ n }: { n: number }) {
  return (
    <span aria-hidden="true" className="mr-2 inline-flex size-7 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
      {n}
    </span>
  );
}

function Choice({ name, value, checked, onChange, label, help, compact, disabled }: { name: string; value: string; checked: boolean; onChange: () => void; label: string; help?: string; compact?: boolean; disabled?: boolean }) {
  const id = `${name}-${value}`;
  return (
    <div className={cn("flex items-start gap-3 rounded-lg border-2 p-3", checked ? "border-primary bg-surface" : "border-border", compact && "min-w-40", disabled && "border-dashed")}>
      <input id={id} type="radio" name={name} value={value} checked={checked} onChange={onChange} disabled={disabled} aria-describedby={help ? `${id}-help` : undefined} className="mt-1 size-5 shrink-0 accent-[var(--primary)]" />
      <div>
        <label htmlFor={id} className="font-semibold">
          {label}
        </label>
        {help ? (
          <p id={`${id}-help`} className="text-sm text-muted-foreground">
            {help}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function Results({ result, headingRef }: { result: Result; headingRef: React.RefObject<HTMLHeadingElement | null> }) {
  const shell = "border-t-4 border-primary bg-surface p-5 sm:p-8 print:border-0 print:bg-transparent";
  if (!result.ok) {
    const msg = {
      "no-children": "Choose at least one child.",
      "too-many-children": "Rule 120's schedules stop at five children, and the rule says they aren't a limit for more than five. A court sets support for six or more children, so please talk with an Idaho family law attorney.",
      "no-income": "Both incomes are zero after adjustments, so there's nothing to calculate. Rule 120 says support should rarely be zero and presumes at least $50 a month per child.",
      "over-cap": `Combined income after adjustments is about ${usd(result.combinedAnnual ?? 0)} a year. This calculator estimates support up to ${usd(MAX_COMBINED_ANNUAL)} a year, because the amounts Rule 120 prints for higher incomes don't match its own percentages. An Idaho family law attorney can tell you how courts handle incomes at this level.`,
      "invalid-split": "With split custody, each parent needs at least one child living with them.",
    }[result.reason];
    return (
      <section aria-labelledby="cs-result-heading" className={shell}>
        <h2 id="cs-result-heading" ref={headingRef} tabIndex={-1} className="text-2xl font-bold">
          We can&apos;t estimate this one
        </h2>
        <p className="mt-2 max-w-2xl text-lg">{msg}</p>
        <p className="mt-4">
          <Link href="/child-custody" className="link font-semibold">
            Find Idaho child support lawyers
          </Link>
        </p>
      </section>
    );
  }

  const r = result;
  const main = r.support;
  return (
    <section aria-labelledby="cs-result-heading" className={shell}>
      <p className="text-sm font-bold uppercase tracking-wider text-primary">Your estimate</p>
      <h2 id="cs-result-heading" ref={headingRef} tabIndex={-1} className="mt-1 text-3xl font-bold sm:text-4xl">
        {main ? (
          <>
            {usd(main.monthly)} <span className="text-xl font-semibold sm:text-2xl">per month</span>
          </>
        ) : (
          "$0 per month"
        )}
      </h2>
      <p className="mt-1 text-lg font-semibold">{main ? `${transferText(main)} in basic child support.` : "Under the shared custody formula, the two amounts cancel out."}</p>
      {r.minimumApplied ? <p className="mt-2 max-w-2xl">Rule 120 presumes support of at least $50 a month per child, so the estimate uses that minimum instead of the lower formula amount.</p> : null}
      {r.capApplied ? <p className="mt-2 max-w-2xl">The amount is capped: Rule 120 says a parent never pays more than they would if all the children lived with the other parent.</p> : null}

      <dl className="mt-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Combined Guidelines Income" value={`${usd(r.combinedMonthly)} / month`} />
        <Stat label="Parent A's share" value={pct(r.A.share)} />
        <Stat label="Parent B's share" value={pct(r.B.share)} />
      </dl>

      {r.childCare.total > 0 || r.healthInsurance.total > 0 ? (
        <div className="mt-6 rounded-lg border border-border bg-background p-4">
          <h3 className="text-lg font-bold">Shared costs</h3>
          <p className="mt-1 text-sm text-muted-foreground">Rule 120 splits these by income share. Parents usually pay them directly, or a court can add them to the monthly payment.</p>
          <ul className="mt-3 space-y-2">
            {r.childCare.total > 0 ? (
              <li>
                <strong>Child care ({usd(r.childCare.total)} a month):</strong> Parent A&apos;s share is {usd(r.childCare.A)} and Parent B&apos;s is {usd(r.childCare.B)}. {r.childCare.transfer ? `${transferText(r.childCare.transfer)} ${usd(r.childCare.transfer.monthly)}.` : "No one owes the other."}
              </li>
            ) : null}
            {r.healthInsurance.total > 0 ? (
              <li>
                <strong>Health insurance ({usd(r.healthInsurance.total)} a month):</strong> Parent A&apos;s share is {usd(r.healthInsurance.A)} and Parent B&apos;s is {usd(r.healthInsurance.B)}. {r.healthInsurance.transfer ? `${transferText(r.healthInsurance.transfer)} ${usd(r.healthInsurance.transfer.monthly)}.` : "No one owes the other."}
              </li>
            ) : null}
          </ul>
          <p className="mt-3 font-semibold">{r.combined ? `If combined into one payment: ${transferText(r.combined)} ${usd(r.combined.monthly)} a month.` : "If combined into one payment, the amounts cancel out."}</p>
        </div>
      ) : null}

      {r.notes.length ? (
        <ul className="mt-4 list-disc space-y-1 pl-6">
          {r.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      ) : null}

      <details className="mt-6 rounded-lg border border-border bg-background" open>
        <summary className="flex min-h-11 cursor-pointer items-center p-4 text-lg font-bold">Show the math</summary>
        <div className="space-y-5 border-t border-border p-4">
          <div>
            <h3 className="font-bold">1. Guidelines Income</h3>
            <div className="relative mt-2 overflow-x-auto" tabIndex={0} role="region" aria-label="Guidelines Income by parent">
              <table className="w-full min-w-[28rem] border-collapse text-left">
                <thead>
                  <tr className="border-b border-border">
                    <th scope="col" className="py-2 pr-4">
                      Monthly amount
                    </th>
                    <th scope="col" className="py-2 pr-4 text-right">
                      Parent A
                    </th>
                    <th scope="col" className="py-2 text-right">
                      Parent B
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <Row label="Gross income" a={r.A.gross} b={r.B.gross} />
                  {r.A.maintenanceReceived || r.B.maintenanceReceived ? <Row label="Plus spousal maintenance received" a={r.A.maintenanceReceived} b={r.B.maintenanceReceived} /> : null}
                  {r.A.otherSupportPaid || r.B.otherSupportPaid ? <Row label="Minus support for another relationship" a={-r.A.otherSupportPaid} b={-r.B.otherSupportPaid} /> : null}
                  {r.A.maintenancePaid || r.B.maintenancePaid ? <Row label="Minus spousal maintenance paid in this case" a={-r.A.maintenancePaid} b={-r.B.maintenancePaid} /> : null}
                  {r.A.otherChildrenDeduction || r.B.otherChildrenDeduction ? <Row label="Minus allowance for other children at home" a={-r.A.otherChildrenDeduction} b={-r.B.otherChildrenDeduction} /> : null}
                  <Row label="Guidelines Income" a={r.A.guidelinesMonthly} b={r.B.guidelinesMonthly} strong />
                </tbody>
              </table>
            </div>
          </div>
          <div>
            <h3 className="font-bold">
              2. Basic support for {r.children} {r.children === 1 ? "child" : "children"} on {usd(r.combinedAnnual)} a year
            </h3>
            <div className="relative mt-2 overflow-x-auto" tabIndex={0} role="region" aria-label="Basic support by income bracket">
              <table className="w-full min-w-[28rem] border-collapse text-left">
                <thead>
                  <tr className="border-b border-border">
                    <th scope="col" className="py-2 pr-4">
                      Income bracket (yearly)
                    </th>
                    <th scope="col" className="py-2 pr-4 text-right">
                      Rate
                    </th>
                    <th scope="col" className="py-2 text-right">
                      Per month
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {r.basic.steps.map((s) => (
                    <tr key={s.from} className="border-b border-border">
                      <td className="py-2 pr-4">
                        {usd(s.from)} to {usd(s.from + s.amountUsed)}
                      </td>
                      <td className="py-2 pr-4 text-right">{s.percent}%</td>
                      <td className="py-2 text-right">{usd(s.monthly)}</td>
                    </tr>
                  ))}
                  <tr>
                    <th scope="row" className="py-2 pr-4 text-left">
                      Basic child support
                    </th>
                    <td />
                    <td className="py-2 text-right font-bold">{usd(r.basic.monthly)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          <div>
            <h3 className="font-bold">3. Parenting time</h3>
            {r.custodyNote ? <p className="mt-1">{r.custodyNote}</p> : null}
            {r.method === "primary" ? (
              <p className="mt-1">The parent with fewer overnights pays their income share of basic support: {usd(r.basic.monthly)} × {pct(main?.from === "A" ? r.A.share : r.B.share)}.</p>
            ) : r.method === "shared" ? (
              <p className="mt-1">
                Shared custody multiplies basic support by 1.5, then each parent&apos;s income share, then the other parent&apos;s share of overnights. Parent A&apos;s amount is {usd(r.obligations?.A ?? 0)} and Parent B&apos;s is {usd(r.obligations?.B ?? 0)}. The larger one pays the difference.
              </p>
            ) : (
              <p className="mt-1">
                Split custody divides basic support among the children, uses the 1.5 multiplier for an equal number of children in each home, and applies each parent&apos;s income share to the children living with the other parent. Parent A&apos;s amount is {usd(r.obligations?.A ?? 0)} and Parent B&apos;s is {usd(r.obligations?.B ?? 0)}. The larger one pays the difference.
              </p>
            )}
          </div>
        </div>
      </details>

      <p className="mt-6 max-w-3xl text-sm text-muted-foreground">
        This is an estimate under Rule 120, not a court order. A judge can depart from the guidelines, and the court&apos;s Child Support Worksheet also accounts for tax benefits, which this calculator leaves out.
      </p>
      <div className="mt-4 flex flex-wrap gap-3 print:hidden">
        <Button type="button" variant="outline" onClick={() => window.print()}>
          Print this estimate
        </Button>
        <Link href="/child-custody" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">
          Find Idaho child support lawyers
        </Link>
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-background p-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-xl font-bold">{value}</dd>
    </div>
  );
}

function Row({ label, a, b, strong }: { label: string; a: number; b: number; strong?: boolean }) {
  const fmt = (n: number) => (n < 0 ? `−${usd(-n)}` : usd(n));
  return (
    <tr className={cn("border-b border-border", strong && "font-bold")}>
      <th scope="row" className="py-2 pr-4 text-left font-normal">
        {strong ? <strong>{label}</strong> : label}
      </th>
      <td className="py-2 pr-4 text-right">{fmt(a)}</td>
      <td className="py-2 text-right">{fmt(b)}</td>
    </tr>
  );
}
