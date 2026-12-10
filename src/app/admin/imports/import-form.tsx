"use client";

import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { commitImport, discardPreview, previewCsv } from "../actions";

const SHOW = 100;

export function ImportForm() {
  const [state, action, pending] = useActionState(previewCsv, {});
  const summaryRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.message) summaryRef.current?.focus();
  }, [state]);
  const r = state.result;

  return (
    <>
      <form action={action} className="mt-6 max-w-xl space-y-4">
        <Field id="file" label="CSV file" required hint="Up to 10 MB. You'll see a preview before anything is saved." error={state.errors?.file}>
          {(d, i) => <input id="file" name="file" type="file" accept=".csv,text/csv" required aria-describedby={d} aria-invalid={i} className="block min-h-11 w-full rounded-md border-2 border-input-border p-2" />}
        </Field>
        <Button type="submit" disabled={pending}>
          {pending ? "Checking the file…" : "Preview import"}
        </Button>
      </form>

      {state.message ? (
        <div ref={summaryRef} tabIndex={-1} role={state.ok ? "status" : "alert"} className={`mt-6 rounded-lg border-2 p-4 ${state.ok ? "border-success" : "border-danger"}`}>
          <p className="font-semibold">{state.message}</p>
          {r ? (
            <>
              <p className="mt-1 text-sm">Format detected: {r.adapter === "directory-csv" ? "directory export" : "simple CSV"}. {r.seen} rows read.</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <form action={commitImport}>
                  <input type="hidden" name="jobId" value={r.jobId} />
                  <Button type="submit">Import these rows</Button>
                </form>
                <form action={discardPreview}>
                  <input type="hidden" name="jobId" value={r.jobId} />
                  <Button type="submit" variant="outline">
                    Discard
                  </Button>
                </form>
              </div>
            </>
          ) : null}
        </div>
      ) : null}

      {r ? (
        <section aria-labelledby="preview-h" className="mt-6 space-y-4">
          <h2 id="preview-h" className="text-2xl font-bold">
            Preview
          </h2>
          <details open={r.created > 0 && r.created <= SHOW}>
            <summary className="min-h-11 cursor-pointer py-2 font-semibold">New listings ({r.created})</summary>
            <ul className="list-disc pl-6 text-sm">
              {r.changes.created.slice(0, SHOW).map((c, i) => (
                <li key={i}>
                  {c.name} <span className="text-muted-foreground">({(c.status ?? "").toLowerCase()})</span>
                </li>
              ))}
              {r.created > SHOW ? <li>…and {r.created - SHOW} more</li> : null}
            </ul>
          </details>
          <details>
            <summary className="min-h-11 cursor-pointer py-2 font-semibold">Updated listings ({r.updated})</summary>
            <ul className="list-disc pl-6 text-sm">
              {r.changes.updated.slice(0, SHOW).map((c, i) => (
                <li key={i}>
                  {c.name}: {Object.keys(c.before ?? {}).join(", ") || "source refreshed, no field changes"}
                  {c.addedCategoryIds?.length ? `; ${c.addedCategoryIds.length} categories added` : ""}
                </li>
              ))}
              {r.updated > SHOW ? <li>…and {r.updated - SHOW} more</li> : null}
            </ul>
          </details>
          {r.errors.length ? (
            <details>
              <summary className="min-h-11 cursor-pointer py-2 font-semibold">Skipped rows and messages ({r.errors.length})</summary>
              <ul className="list-disc pl-6 text-sm">
                {r.errors.slice(0, 200).map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            </details>
          ) : null}
        </section>
      ) : null}
    </>
  );
}
