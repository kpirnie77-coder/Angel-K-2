"use client";

import { ActionForm, type ActionState } from "@/components/action-form";
import { Field, Input } from "@/components/ui/field";

export function RedirectForm({ action }: { action: (s: ActionState, fd: FormData) => Promise<ActionState> }) {
  return (
    <ActionForm action={action} submitLabel="Save redirect" pendingLabel="Saving…" labels={{ fromPath: "Old path", toPath: "New path" }}>
      {({ errors, values }) => (
        <div className="grid gap-4 md:grid-cols-2">
          <Field id="fromPath" label="Old path" required hint="For example /old-page" error={errors.fromPath}>
            {(d, i) => <Input id="fromPath" name="fromPath" required autoComplete="off" spellCheck={false} aria-describedby={d} aria-invalid={i} defaultValue={values.fromPath ?? ""} key={values.fromPath} />}
          </Field>
          <Field id="toPath" label="New path" required hint="For example /lawyers/boise" error={errors.toPath}>
            {(d, i) => <Input id="toPath" name="toPath" required autoComplete="off" spellCheck={false} aria-describedby={d} aria-invalid={i} defaultValue={values.toPath ?? ""} key={values.toPath} />}
          </Field>
        </div>
      )}
    </ActionForm>
  );
}
