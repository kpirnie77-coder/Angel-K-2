"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { CheckCircle2, CircleHelp, Clock, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { assess, EXCLUDED_MISDEMEANORS, LINKS, WAIT_YEARS, type Answers, type Verdict } from "@/lib/tools/record-clearing";
import { cn } from "@/lib/utils";

type Q<K extends keyof Answers> = { key: K; legend: string; help?: React.ReactNode; options: { value: NonNullable<Answers[K]>; label: string; help?: string }[] };

const YNU = [
  { value: "no" as const, label: "No" },
  { value: "yes" as const, label: "Yes" },
  { value: "unsure" as const, label: "I'm not sure" },
];

export function RecordClearingChecker() {
  const [a, setA] = useState<Answers>({});
  const [shown, setShown] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const verdict = assess(a);

  const set = <K extends keyof Answers>(k: K, v: Answers[K]) => {
    setShown(false);
    setA((s) => {
      const next = { ...s, [k]: v };
      // Clear answers that no longer apply.
      if (k === "outcome") return { outcome: v as Answers["outcome"] };
      if (k === "withheldJudgmentDismissal") return { outcome: s.outcome, withheldJudgmentDismissal: v as Answers["withheldJudgmentDismissal"] };
      if (k === "offense") return { outcome: s.outcome, withheldJudgmentDismissal: s.withheldJudgmentDismissal, offense: v as Answers["offense"] };
      if (k === "sentenceComplete" && v !== "yes") return { ...next, completedMonth: undefined, laterTrouble: undefined, priorGrant: undefined };
      return next;
    });
  };

  const needShield = a.outcome === "convicted" || (a.outcome === "dismissed" && a.withheldJudgmentDismissal === "yes");
  const thisMonth = new Date().toISOString().slice(0, 7);

  return (
    <div className="rounded-xl border border-border bg-background shadow-sm">
      <form
        className="space-y-6 p-5 sm:p-8 print:hidden"
        onSubmit={(e) => {
          e.preventDefault();
          setShown(true);
          requestAnimationFrame(() => headingRef.current?.focus());
        }}
      >
        <p className="text-sm text-muted-foreground">Answer for one case at a time. Your answers stay on your device and disappear when you close the page.</p>

        <Question
          n={1}
          q={{
            key: "outcome",
            legend: "How did the case end?",
            options: [
              { value: "not-charged", label: "I was arrested or cited, but no charge was filed within a year", help: "No indictment or information was filed within one year of the arrest or summons." },
              { value: "acquitted", label: "I was found not guilty of every charge" },
              { value: "dismissed", label: "Every charge was dismissed" },
              { value: "convicted", label: "I was convicted", help: "You pleaded guilty or were found guilty, including a withheld judgment that wasn't later dismissed." },
              { value: "unsure", label: "I'm not sure" },
            ],
          }}
          value={a.outcome}
          onChange={(v) => set("outcome", v)}
        />

        {a.outcome === "dismissed" ? (
          <Question
            n={2}
            q={{
              key: "withheldJudgmentDismissal",
              legend: "Was the case dismissed after a withheld judgment?",
              help: "That is, you pleaded guilty or were found guilty, the judge withheld judgment, and the case was dismissed after you finished probation (Idaho Code § 19-2604(1)).",
              options: YNU,
            }}
            value={a.withheldJudgmentDismissal}
            onChange={(v) => set("withheldJudgmentDismissal", v)}
          />
        ) : null}

        {needShield ? (
          <Question
            n={a.outcome === "dismissed" ? 3 : 2}
            q={{
              key: "offense",
              legend: "What was the offense?",
              help: (
                <details className="mt-1">
                  <summary className="cursor-pointer font-semibold text-primary underline underline-offset-4">See the 13 misdemeanors that can&apos;t be shielded</summary>
                  <ul className="mt-2 list-disc space-y-1 pl-6">
                    {EXCLUDED_MISDEMEANORS.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                </details>
              ),
              options: [
                { value: "misdemeanor", label: "A misdemeanor that isn't on the list of 13" },
                { value: "excluded-misdemeanor", label: "One of the 13 listed misdemeanors" },
                { value: "felony-possession", label: "Felony possession of a controlled substance", help: "Charged under Idaho Code § 37-2732(a), (c) or (e). Your judgment lists the code section." },
                { value: "other-felony", label: "Another felony" },
                { value: "unsure", label: "I'm not sure" },
              ],
            }}
            value={a.offense}
            onChange={(v) => set("offense", v)}
          />
        ) : null}

        {needShield && (a.offense === "misdemeanor" || a.offense === "felony-possession") ? (
          <Question
            n={a.outcome === "dismissed" ? 4 : 3}
            q={{ key: "sentenceComplete", legend: "Is every part of the sentence finished?", help: "That includes any jail, probation, parole, fines, fees and restitution.", options: [{ value: "yes", label: "Yes" }, { value: "no", label: "No" }, { value: "unsure", label: "I'm not sure" }] }}
            value={a.sentenceComplete}
            onChange={(v) => set("sentenceComplete", v)}
          />
        ) : null}

        {needShield && a.sentenceComplete === "yes" ? (
          <div className="space-y-2">
            <label htmlFor="rc-month" className="block text-lg font-semibold">
              <QNum n={a.outcome === "dismissed" ? 5 : 4} />
              When did the last part of the sentence end?
            </label>
            <p id="rc-month-hint" className="text-muted-foreground">
              The month you finished probation, parole, or paying fines and restitution, whichever was last.
            </p>
            <input
              id="rc-month"
              type="month"
              max={thisMonth}
              min="1950-01"
              value={a.completedMonth ?? ""}
              onChange={(e) => set("completedMonth", e.target.value || undefined)}
              aria-describedby="rc-month-hint"
              className="block min-h-11 w-full max-w-xs rounded-md border-2 border-input-border bg-background px-3 py-2 text-base"
            />
          </div>
        ) : null}

        {needShield && a.sentenceComplete === "yes" && a.completedMonth ? (
          <Question
            n={a.outcome === "dismissed" ? 6 : 5}
            q={{
              key: "laterTrouble",
              legend: "Since the sentence ended, have you had any of these?",
              help: "A new misdemeanor or felony conviction, a case pending against you, probation or parole for a later conviction, or a restraining order against you that is still in effect.",
              options: YNU,
            }}
            value={a.laterTrouble}
            onChange={(v) => set("laterTrouble", v)}
          />
        ) : null}

        {needShield && a.laterTrouble ? (
          <Question
            n={a.outcome === "dismissed" ? 7 : 6}
            q={{ key: "priorGrant", legend: "Has a court ever granted you a petition to shield records before?", help: "Idaho allows one granted shielding petition per lifetime.", options: YNU }}
            value={a.priorGrant}
            onChange={(v) => set("priorGrant", v)}
          />
        ) : null}

        {verdict.kind !== "incomplete" ? (
          <Button type="submit" size="lg">
            See my result
          </Button>
        ) : null}
      </form>

      {shown && verdict.kind !== "incomplete" ? <ResultPanel v={verdict} headingRef={headingRef} /> : null}
    </div>
  );
}

function QNum({ n }: { n: number }) {
  return (
    <span aria-hidden="true" className="mr-2 inline-flex size-7 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
      {n}
    </span>
  );
}

function Question<K extends keyof Answers>({ n, q, value, onChange }: { n: number; q: Q<K>; value: Answers[K]; onChange: (v: NonNullable<Answers[K]>) => void }) {
  const name = `rc-${String(q.key)}`;
  return (
    <fieldset className="space-y-3">
      <legend className="text-lg font-semibold">
        <QNum n={n} />
        {q.legend}
      </legend>
      {q.help ? <div className="text-muted-foreground">{q.help}</div> : null}
      <div className="grid gap-2">
        {q.options.map((o) => {
          const id = `${name}-${String(o.value)}`;
          const checked = value === o.value;
          return (
            <div key={String(o.value)} className={cn("flex items-start gap-3 rounded-lg border-2 p-3", checked ? "border-primary bg-surface" : "border-border")}>
              <input id={id} type="radio" name={name} checked={checked} onChange={() => onChange(o.value)} aria-describedby={o.help ? `${id}-help` : undefined} className="mt-1 size-5 shrink-0 accent-[var(--primary)]" />
              <div>
                <label htmlFor={id} className="font-semibold">
                  {o.label}
                </label>
                {o.help ? (
                  <p id={`${id}-help`} className="text-sm text-muted-foreground">
                    {o.help}
                  </p>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}

function ResultPanel({ v, headingRef }: { v: Exclude<Verdict, { kind: "incomplete" }>; headingRef: React.RefObject<HTMLHeadingElement | null> }) {
  const head =
    v.kind === "may-qualify"
      ? { Icon: CheckCircle2, tone: "text-success", title: v.path === "expungement" ? "You may qualify to have the record expunged" : "You may qualify to ask a court to shield the record" }
      : v.kind === "may-qualify-later"
        ? { Icon: Clock, tone: "text-primary", title: `You may qualify to ask for shielding starting in ${v.earliest}` }
        : v.kind === "unlikely"
          ? { Icon: XCircle, tone: "text-danger", title: "This record likely doesn't qualify under these rules" }
          : { Icon: CircleHelp, tone: "text-primary", title: "A little more information is needed" };

  return (
    <section aria-labelledby="rc-result-heading" className="border-t-4 border-primary bg-surface p-5 sm:p-8 print:border-0 print:bg-transparent">
      <p className="text-sm font-bold uppercase tracking-wider text-primary">Your result</p>
      <h2 id="rc-result-heading" ref={headingRef} tabIndex={-1} className="mt-1 flex items-start gap-3 text-2xl font-bold sm:text-3xl">
        <head.Icon aria-hidden="true" className={cn("mt-1 size-8 shrink-0", head.tone)} />
        <span>{head.title}</span>
      </h2>

      <ul className="mt-4 list-disc space-y-2 pl-6 text-lg">
        {v.reasons.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>

      {v.kind === "may-qualify" && v.path === "expungement" ? (
        <div className="mt-6 rounded-lg border border-border bg-background p-4">
          <h3 className="text-lg font-bold">Next steps</h3>
          <ol className="prose-link mt-2 list-decimal space-y-2 pl-6">
            <li>Get a certified copy of the court&apos;s order of acquittal or dismissal from the clerk in the county where the case was filed (not needed if you were never charged).</li>
            <li>Find the charging document, such as the citation, complaint, indictment or information.</li>
            <li>
              Fill out the Idaho State Police{" "}
              <a href={LINKS.ispApplication} rel="noopener">
                Expungement Application (PDF)
              </a>{" "}
              and mail it with those papers to the address on the form.
            </li>
            <li>If you want the court file sealed too, ask the court that handled the case.</li>
          </ol>
        </div>
      ) : null}

      {(v.kind === "may-qualify" || v.kind === "may-qualify-later") && v.path === "shielding" ? (
        <div className="mt-6 rounded-lg border border-border bg-background p-4">
          <h3 className="text-lg font-bold">Next steps</h3>
          <ol className="prose-link mt-2 list-decimal space-y-2 pl-6">
            {v.kind === "may-qualify-later" ? <li>Wait until at least {WAIT_YEARS} full years after the exact day your sentence ended. Check the date on your court papers.</li> : null}
            <li>
              Find your case number on the{" "}
              <a href={LINKS.icourt} rel="noopener">
                iCourt portal
              </a>{" "}
              or from the court clerk.
            </li>
            <li>
              Fill out the <strong>Petition to Shield Records from Public Disclosure</strong> from the Idaho Supreme Court&apos;s{" "}
              <a href={LINKS.cleanSlate} rel="noopener">
                Clean Slate Act page
              </a>
              , which also has instructions.
            </li>
            <li>File it in the underlying criminal case, with the court in the county where the case was filed, or online through iCourt. The court&apos;s instructions (dated January 1, 2024) say there is no filing fee.</li>
            <li>The court sets a hearing and notifies you and the prosecutor. Be ready to show that you have been held accountable.</li>
          </ol>
        </div>
      ) : null}

      {"caveats" in v ? (
        <div className="mt-6">
          <h3 className="text-lg font-bold">Keep in mind</h3>
          <ul className="mt-2 list-disc space-y-2 pl-6">
            {v.caveats.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {v.kind === "unlikely" ? (
        <div className="mt-6">
          <h3 className="text-lg font-bold">Other options</h3>
          <ul className="mt-2 list-disc space-y-2 pl-6">
            {v.alternatives.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="mt-6 max-w-3xl text-sm text-muted-foreground">
        This result is a screening based on Idaho Code § 67-3004 and your answers. It is not legal advice, and only a court or the Idaho State Police can decide your request. Juvenile cases and records from other states follow different rules.
      </p>
      <div className="mt-4 flex flex-wrap gap-3 print:hidden">
        <Button type="button" variant="outline" onClick={() => window.print()}>
          Print this result
        </Button>
        <Link href="/criminal-defense" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">
          Find an Idaho criminal defense attorney
        </Link>
      </div>
    </section>
  );
}
