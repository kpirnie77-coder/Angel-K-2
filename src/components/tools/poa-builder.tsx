"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { AlertTriangle, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/field";
import * as F from "@/lib/tools/poa-form";
import { cn } from "@/lib/utils";

type PersonKey = "principal" | "agent" | "successor" | "secondSuccessor" | "conservator";

export function PoaBuilder() {
  const [a, setA] = useState<F.PoaAnswers>(F.emptyAnswers);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);
  const docRef = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  const setPerson = (k: PersonKey, field: keyof F.Person, v: string) => setA((s) => ({ ...s, [k]: { ...s[k], [field]: v } }));
  const toggle = (list: "planSubjects" | "planSpecific", id: string) =>
    setA((s) => {
      let next = s[list].includes(id) ? s[list].filter((x) => x !== id) : [...s[list], id];
      // "All Preceding Subjects" replaces the individual subjects and the other way round.
      if (list === "planSubjects") next = id === "all" ? (next.includes("all") ? ["all"] : []) : next.filter((x) => x !== "all");
      return { ...s, [list]: next };
    });

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs = F.validate(a);
    setErrors(errs);
    if (Object.keys(errs).length) {
      setDone(false);
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    setDone(true);
    requestAnimationFrame(() => docRef.current?.focus());
  }

  const errorList = Object.entries(errors);

  return (
    <div className="rounded-xl border border-border bg-background shadow-sm print:border-0 print:shadow-none">
      <form onSubmit={onSubmit} noValidate className="space-y-8 p-5 sm:p-8 print:hidden">
        <p className="text-sm text-muted-foreground">
          This builds Idaho&apos;s financial power of attorney, word for word from {F.STATUTE}. It does not cover health care decisions. Nothing you type leaves your device, and it&apos;s cleared when you close the page.
        </p>

        {errorList.length ? (
          <div ref={errorRef} tabIndex={-1} role="alert" className="rounded-md border-2 border-danger p-4">
            <h2 className="font-bold text-danger">Please fix {errorList.length === 1 ? "this" : `these ${errorList.length}`} first:</h2>
            <ul className="mt-2 list-disc pl-6">
              {errorList.map(([k, v]) => (
                <li key={k}>
                  <a href={`#poa-${k}`} className="link">
                    {v}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <PersonFields n={1} k="principal" title="You (the principal)" help="The person giving the power. Use your full legal name." a={a} setPerson={setPerson} errors={errors} required />
        <PersonFields
          n={2}
          k="agent"
          title="Your agent"
          help="The person who will act for you. Choose someone you trust completely: they can act on your property whether or not you are able to act for yourself."
          a={a}
          setPerson={setPerson}
          errors={errors}
          required
        />

        <fieldset className="space-y-5">
          <legend className="text-xl font-bold">
            <StepNumber n={3} />
            Successor agents <span className="font-normal text-muted-foreground">(optional)</span>
          </legend>
          <p>If your agent can&apos;t or won&apos;t act, your power of attorney ends unless you name a successor. You can name a second one too.</p>
          <PersonFields k="successor" title="Successor agent" a={a} setPerson={setPerson} errors={errors} nested />
          <PersonFields k="secondSuccessor" title="Second successor agent" a={a} setPerson={setPerson} errors={errors} nested />
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="text-xl font-bold">
            <StepNumber n={4} />
            Powers you plan to grant
          </legend>
          <p>
            You grant each power by <strong>writing your initials by hand</strong> on the printed form. Tick the ones you plan to initial and we&apos;ll print a checklist for signing day. The form itself keeps every line blank.
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            {F.SUBJECTS.map((s) => (
              <Check key={s.id} id={`poa-subject-${s.id}`} checked={a.planSubjects.includes(s.id)} onChange={() => toggle("planSubjects", s.id)} label={s.label} help={s.plain} highlight={s.id === "all"} />
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="text-xl font-bold">
            <StepNumber n={5} />
            Specific powers <span className="font-normal text-muted-foreground">(optional, use with care)</span>
          </legend>
          <div className="flex gap-3 rounded-lg border-2 border-featured-border bg-featured-bg p-4 text-featured-foreground">
            <AlertTriangle aria-hidden="true" className="mt-0.5 size-6 shrink-0" />
            <p>
              <strong>These powers can significantly reduce your property or change who gets it when you die.</strong> Your agent has none of them unless you initial them. Talk with an attorney before granting any of these.
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {F.SPECIFIC.map((s) => (
              <Check key={s.id} id={`poa-specific-${s.id}`} checked={a.planSpecific.includes(s.id)} onChange={() => toggle("planSpecific", s.id)} label={s.label} help={s.plain} />
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="text-xl font-bold">
            <StepNumber n={6} />
            Special instructions <span className="font-normal text-muted-foreground">(optional)</span>
          </legend>
          <label htmlFor="poa-special" className="block font-semibold">
            Your special instructions
          </label>
          <p id="poa-special-hint" className="text-sm text-muted-foreground">
            This is where the form lets you name a coagent, say the power starts only if you become incapacitated, say your agent serves without pay, or limit gifts. The wording matters, so have an attorney write or review anything you put here.
          </p>
          <Textarea id="poa-special" value={a.specialInstructions} onChange={(e) => setA((s) => ({ ...s, specialInstructions: e.target.value }))} aria-describedby="poa-special-hint" rows={5} />
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="text-xl font-bold">
            <StepNumber n={7} />
            Conservator nomination <span className="font-normal text-muted-foreground">(optional)</span>
          </legend>
          <p>If a court ever has to appoint a conservator to manage your estate, you can name who you would want.</p>
          <PersonFields k="conservator" title="Nominee for conservator" a={a} setPerson={setPerson} errors={errors} nested />
        </fieldset>

        <Button type="submit" size="lg">
          Create my form
        </Button>
      </form>

      {done ? <Document a={a} headingRef={docRef} onEdit={() => setDone(false)} /> : null}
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

function PersonFields({
  n,
  k,
  title,
  help,
  a,
  setPerson,
  errors,
  required,
  nested,
}: {
  n?: number;
  k: PersonKey;
  title: string;
  help?: string;
  a: F.PoaAnswers;
  setPerson: (k: PersonKey, field: keyof F.Person, v: string) => void;
  errors: Record<string, string>;
  required?: boolean;
  nested?: boolean;
}) {
  const p = a[k];
  const base = k === "secondSuccessor" ? "secondSuccessor" : k;
  const field = (f: keyof F.Person, label: string, autoComplete: string) => {
    const id = `poa-${base}-${f}`;
    const err = errors[`${base}-${f}`];
    return (
      <div className={cn("space-y-1", f === "address" && "md:col-span-2")}>
        <label htmlFor={id} className="block font-semibold">
          {label}
          {required && f === "name" ? <span aria-hidden="true"> *</span> : null}
          {required && f === "name" ? <span className="sr-only"> (required)</span> : null}
        </label>
        <Input
          id={id}
          value={p[f]}
          onChange={(e) => setPerson(k, f, e.target.value)}
          autoComplete={k === "principal" ? autoComplete : "off"}
          aria-invalid={err ? true : undefined}
          aria-describedby={err ? `${id}-error` : undefined}
          required={required && f === "name"}
        />
        {err ? (
          <p id={`${id}-error`} className="text-sm font-semibold text-danger">
            <span aria-hidden="true">⚠ </span>
            {err}
          </p>
        ) : null}
      </div>
    );
  };
  const body = (
    <div className="grid gap-4 md:grid-cols-2">
      {field("name", "Full name", "name")}
      {field("phone", "Phone number", "tel")}
      {field("address", "Address", "street-address")}
    </div>
  );
  if (nested)
    return (
      <fieldset className="space-y-3 rounded-lg border border-border p-4">
        <legend className="px-1 font-bold">{title}</legend>
        {body}
      </fieldset>
    );
  return (
    <fieldset className="space-y-3">
      <legend className="text-xl font-bold">
        {n ? <StepNumber n={n} /> : null}
        {title}
      </legend>
      {help ? <p>{help}</p> : null}
      {body}
    </fieldset>
  );
}

function Check({ id, checked, onChange, label, help, highlight }: { id: string; checked: boolean; onChange: () => void; label: string; help: string; highlight?: boolean }) {
  return (
    <div className={cn("flex items-start gap-3 rounded-lg border-2 p-3", checked ? "border-primary bg-surface" : "border-border", highlight && "md:col-span-2")}>
      <input id={id} type="checkbox" checked={checked} onChange={onChange} aria-describedby={`${id}-help`} className="mt-1 size-5 shrink-0 accent-[var(--primary)]" />
      <div>
        <label htmlFor={id} className="font-semibold">
          {label}
        </label>
        <p id={`${id}-help`} className="text-sm text-muted-foreground">
          {help}
        </p>
      </div>
    </div>
  );
}

/** A filled-in blank, or a writing line when empty. */
function Blank({ value, wide }: { value: string; wide?: boolean }) {
  return value.trim() ? (
    <span className="border-b border-current px-1 font-semibold">{value}</span>
  ) : (
    <span className={cn("inline-block border-b border-current align-bottom", wide ? "w-72 max-w-full" : "w-48 max-w-full")}>
      <span className="sr-only">blank</span>
    </span>
  );
}

function Line({ label, value }: { label: string; value?: string }) {
  return (
    <p className="flex flex-wrap items-end gap-2">
      <span>{label}</span>
      <span className="min-w-48 flex-1 border-b border-current px-1 font-semibold">{value?.trim() ? value : <span className="sr-only">blank</span>}&nbsp;</span>
    </p>
  );
}

function Initial({ text }: { text: string }) {
  return (
    <li className="flex items-start gap-3">
      <span className="shrink-0 font-mono" aria-hidden="true">
        (______)
      </span>
      <span>
        <span className="sr-only">Initial line: </span>
        {text}
      </span>
    </li>
  );
}

function Document({ a, headingRef, onEdit }: { a: F.PoaAnswers; headingRef: React.RefObject<HTMLHeadingElement | null>; onEdit: () => void }) {
  const subjects = F.SUBJECTS.filter((s) => a.planSubjects.includes(s.id));
  const specific = F.SPECIFIC.filter((s) => a.planSpecific.includes(s.id));
  const specialLines = a.specialInstructions.split(/\r?\n/).filter((l) => l.trim());
  return (
    <section aria-labelledby="poa-doc-heading" className="border-t-4 border-primary bg-surface p-5 sm:p-8 print:border-0 print:bg-transparent print:p-0">
      <div className="print:hidden">
        <h2 id="poa-doc-heading" ref={headingRef} tabIndex={-1} className="text-2xl font-bold">
          Your form is ready to review
        </h2>
        <div className="mt-4 flex gap-3 rounded-lg border-2 border-primary bg-background p-4">
          <Scale aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-primary" />
          <div>
            <p className="font-bold">Have an Idaho attorney review this before you sign.</p>
            <p className="mt-1">
              A power of attorney can give someone control of your money and property. An attorney can make sure the powers you initial and any special instructions say exactly what you intend, and that the document fits the rest of your plans.{" "}
              <Link href="/estate-planning" className="link font-semibold">
                Find an Idaho estate planning lawyer
              </Link>
              .
            </p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button type="button" onClick={() => window.print()}>
            Print or save as PDF
          </Button>
          <Button type="button" variant="outline" onClick={onEdit}>
            Edit my answers
          </Button>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">To save a PDF, choose &ldquo;Save as PDF&rdquo; as the printer in the print window.</p>
      </div>

      <div className="mt-8 rounded-lg bg-background p-5 text-foreground shadow-sm sm:p-8 print:mt-0 print:p-0 print:shadow-none">
        <article aria-label="Signing checklist" className="space-y-3 break-after-page">
          <h3 className="text-xl font-bold">Signing checklist (keep this page; it is not part of the form)</h3>
          <ol className="list-decimal space-y-2 pl-6">
            <li>
              <strong>Have an Idaho attorney review the form</strong> to make sure it reflects your intent.
            </li>
            <li>
              <strong>Write your initials by hand</strong> on the line beside each power you want to grant.
              {subjects.length ? ` You planned to initial: ${subjects.map((s) => s.label).join("; ")}.` : " You haven't chosen any general powers yet."}
              {specific.length ? ` Specific powers you planned to initial: ${specific.map((s) => s.label.split(",")[0]).join("; ")}.` : ""}
            </li>
            <li>
              <strong>Sign and date it.</strong> The form says a notary is required to record it and for real property, so sign in front of an Idaho notary if your agent may deal with land or buildings or you may record it. Bring photo identification.
            </li>
            <li>
              <strong>Give your agent a copy</strong> and keep the original somewhere safe that your agent can reach.
            </li>
            <li>This form covers property and money only. It does not let your agent make health care decisions.</li>
          </ol>
          <p className="text-sm">Prepared with IdahoLegal.org&apos;s free form builder on {new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}. IdahoLegal.org is a directory, not a law firm, and this is not legal advice.</p>
        </article>

        <article aria-label={F.TITLE} className="poa-form mt-10 space-y-4 font-serif text-[1.05rem] leading-relaxed print:mt-0">
          <h3 className="text-center text-xl font-bold">{F.TITLE}</h3>
          <h4 className="text-center font-bold">IMPORTANT INFORMATION</h4>
          {F.IMPORTANT_INFORMATION.map((p) => (
            <p key={p}>{p}</p>
          ))}

          <h4 className="pt-2 text-center font-bold">DESIGNATION OF AGENT</h4>
          <p>
            I, <Blank value={a.principal.name} wide />, name the following person as my agent:
          </p>
          <Line label="Name of Agent:" value={a.agent.name} />
          <Line label="Agent’s Address:" value={a.agent.address} />
          <Line label="Agent’s Phone Number:" value={a.agent.phone} />

          <h4 className="pt-2 text-center font-bold">DESIGNATION OF SUCCESSOR AGENT(S) (OPTIONAL)</h4>
          <p>If my agent is unable or unwilling to act for me, I name as my successor agent:</p>
          <Line label="Name of Successor Agent:" value={a.successor.name} />
          <Line label="Successor Agent’s Address:" value={a.successor.address} />
          <Line label="Successor Agent’s Phone Number:" value={a.successor.phone} />
          <p>If my successor agent is unable or unwilling to act for me, I name as my second successor agent:</p>
          <Line label="Name of Second Successor Agent:" value={a.secondSuccessor.name} />
          <Line label="Second Successor Agent’s Address:" value={a.secondSuccessor.address} />
          <Line label="Second Successor Agent’s Phone Number:" value={a.secondSuccessor.phone} />

          <h4 className="pt-2 text-center font-bold">GRANT OF GENERAL AUTHORITY</h4>
          <p>{F.GENERAL_INTRO}</p>
          <p>{F.GENERAL_INSTRUCTION}</p>
          <ul className="space-y-1">
            {F.SUBJECTS.map((s) => (
              <Initial key={s.id} text={s.label} />
            ))}
          </ul>

          <h4 className="pt-2 text-center font-bold">GRANT OF SPECIFIC AUTHORITY (OPTIONAL)</h4>
          <p>{F.SPECIFIC_INTRO}</p>
          <p>{F.SPECIFIC_CAUTION}</p>
          <ul className="space-y-1">
            {F.SPECIFIC.map((s) => (
              <Initial key={s.id} text={s.label} />
            ))}
          </ul>

          <h4 className="pt-2 text-center font-bold">LIMITATION ON AGENT’S AUTHORITY</h4>
          <p>{F.LIMITATION}</p>

          <h4 className="pt-2 text-center font-bold">SPECIAL INSTRUCTIONS (OPTIONAL)</h4>
          <p>On the following lines you may give special instructions:</p>
          {specialLines.length ? (
            specialLines.map((l, i) => (
              <p key={i} className="border-b border-current px-1 font-semibold">
                {l}
              </p>
            ))
          ) : (
            <>
              <Line label="" />
              <Line label="" />
              <Line label="" />
            </>
          )}

          <h4 className="pt-2 text-center font-bold">EFFECTIVE DATE</h4>
          <p>{F.EFFECTIVE_DATE}</p>

          <h4 className="pt-2 text-center font-bold">NOMINATION OF CONSERVATOR (OPTIONAL)</h4>
          <p>{F.CONSERVATOR_INTRO}</p>
          <Line label="Name of Nominee for conservator of my estate:" value={a.conservator.name} />
          <Line label="Nominee’s Address:" value={a.conservator.address} />
          <Line label="Nominee’s Phone Number:" value={a.conservator.phone} />

          <h4 className="pt-2 text-center font-bold">RELIANCE ON THIS POWER OF ATTORNEY</h4>
          <p>{F.RELIANCE}</p>

          <h4 className="pt-2 text-center font-bold">SIGNATURE AND ACKNOWLEDGMENT</h4>
          <p>(OPTION ONE – IF YOU ARE ABLE TO SIGN ON YOUR OWN)</p>
          <Line label="Your Signature:" />
          <Line label="Date:" />
          <Line label="Your Name Printed:" value={a.principal.name} />
          <Line label="Your Address:" value={a.principal.address} />
          <Line label="Your Phone Number:" value={a.principal.phone} />

          <h4 className="pt-2 font-bold">{F.NOTARY_ONE_HEADING}</h4>
          {F.NOTARY_ONE.map((p) => (
            <p key={p}>{p}</p>
          ))}
          <div className="grid gap-6 pt-6 sm:grid-cols-2">
            <Line label="Notary Public:" />
            <Line label="My commission expires:" />
          </div>

          <p className="pt-4 font-bold">{F.NOTARY_TWO_HEADING}</p>
          {F.NOTARY_TWO.map((p) => (
            <p key={p}>{p}</p>
          ))}
          <div className="grid gap-6 pt-6 sm:grid-cols-2">
            <Line label="Notary Public:" />
            <Line label="My commission expires:" />
          </div>

          <h4 className="break-before-page pt-4 text-center font-bold">IMPORTANT INFORMATION FOR AGENT</h4>
          <p className="font-bold">AGENT’S DUTIES</p>
          <p>{F.AGENT_DUTIES_INTRO}</p>
          {F.AGENT_DUTIES.map((p) => (
            <p key={p}>{p}</p>
          ))}
          <p>{F.AGENT_SIGN_EXAMPLE}</p>
          <p>{F.AGENT_DUTIES_MORE_INTRO}</p>
          {F.AGENT_DUTIES_MORE.map((p) => (
            <p key={p}>{p}</p>
          ))}
          <p className="font-bold">Termination of Agent’s Authority</p>
          <p>{F.TERMINATION_INTRO}</p>
          {F.TERMINATION.map((p) => (
            <p key={p}>{p}</p>
          ))}
          <p className="font-bold">LIABILITY OF AGENT</p>
          <p>{F.LIABILITY}</p>
          <p className="font-bold">{F.SEEK_ADVICE}</p>
        </article>
      </div>
    </section>
  );
}
