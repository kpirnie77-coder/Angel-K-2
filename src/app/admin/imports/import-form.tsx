"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { importCsv } from "../actions";

export function ImportForm() {
  const [state, action, pending] = useActionState(importCsv, {});
  return (
    <>
      <form action={action} className="mt-6 max-w-xl space-y-4">
        <Field id="file" label="CSV file" required hint="Up to 10 MB. Rows without a source_url are skipped." error={state.errors?.file}>
          {(d, i) => <input id="file" name="file" type="file" accept=".csv,text/csv" required aria-describedby={d} aria-invalid={i} className="block min-h-11 w-full rounded-md border-2 border-input-border p-2" />}
        </Field>
        <Button type="submit" disabled={pending}>{pending ? "Importing…" : "Import"}</Button>
      </form>
      <div aria-live="polite" className="mt-6">
        {state.message ? (
          <div className={`rounded-lg border-2 p-4 ${state.ok ? "border-success" : "border-danger"}`}>
            <p className="font-semibold">{state.message}</p>
            {state.result?.errors.length ? (
              <details className="mt-2">
                <summary className="min-h-11 cursor-pointer py-2 font-semibold">{state.result.errors.length} row messages</summary>
                <ul className="list-disc pl-6 text-sm">{state.result.errors.slice(0, 200).map((e, i) => <li key={i}>{e}</li>)}</ul>
              </details>
            ) : null}
          </div>
        ) : null}
      </div>
    </>
  );
}
