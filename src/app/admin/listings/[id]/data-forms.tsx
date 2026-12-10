"use client";

import { ActionForm, type ActionState } from "@/components/action-form";
import { Field, Input, Select } from "@/components/ui/field";

type Act = (s: ActionState, fd: FormData) => Promise<ActionState>;

export function ProfileLinkForm({ action, sources }: { action: Act; sources: string[] }) {
  return (
    <ActionForm action={action} submitLabel="Save link" pendingLabel="Saving…" labels={{ sourceName: "Directory", url: "Profile address" }}>
      {({ errors, values }) => (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[14rem_1fr]">
          <Field id="sourceName" label="Directory" required error={errors.sourceName}>
            {(d, i) => (
              <Select id="sourceName" name="sourceName" required aria-describedby={d} aria-invalid={i} defaultValue={values.sourceName ?? ""} key={values.sourceName}>
                <option value="">Choose…</option>
                {sources.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </Select>
            )}
          </Field>
          <Field id="url" label="Profile address" required hint="The provider's page on that directory. Only the link is stored." error={errors.url}>
            {(d, i) => <Input id="url" name="url" type="url" required inputMode="url" autoComplete="off" aria-describedby={d} aria-invalid={i} defaultValue={values.url ?? ""} key={values.url} />}
          </Field>
        </div>
      )}
    </ActionForm>
  );
}

export function AddAttorneyForm({ action }: { action: Act }) {
  return (
    <ActionForm action={action} submitLabel="Add attorney" pendingLabel="Adding…" labels={{ fullName: "Full name" }}>
      {({ errors, values }) => (
        <Field id="fullName" label="Full name" required hint="As it appears on the Idaho State Bar roster." error={errors.fullName}>
          {(d, i) => <Input id="fullName" name="fullName" required autoComplete="off" aria-describedby={d} aria-invalid={i} defaultValue={values.fullName ?? ""} key={values.fullName} />}
        </Field>
      )}
    </ActionForm>
  );
}

export function BarCheckForm({ action, attorneyId, name, current }: { action: Act; attorneyId: string; name: string; current: { barNumber: string | null; barStatus: string; admissionYear: number | null } }) {
  const id = (f: string) => `${f}-${attorneyId}`;
  return (
    <ActionForm action={action} submitLabel={`Save bar check for ${name}`} pendingLabel="Saving…" labels={{ [id("barNumber")]: "Bar number", [id("barStatus")]: "Status", [id("admissionYear")]: "Admitted" }}>
      {({ errors, values }) => (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field id={id("barNumber")} label="Bar number" required error={errors[id("barNumber")]}>
            {(d, i) => <Input id={id("barNumber")} name="barNumber" required inputMode="numeric" autoComplete="off" aria-describedby={d} aria-invalid={i} defaultValue={values.barNumber ?? current.barNumber ?? ""} key={values.barNumber} />}
          </Field>
          <Field id={id("barStatus")} label="Status on the roster" required error={errors[id("barStatus")]}>
            {(d, i) => (
              <Select id={id("barStatus")} name="barStatus" required aria-describedby={d} aria-invalid={i} defaultValue={values.barStatus ?? (current.barStatus === "UNKNOWN" ? "" : current.barStatus)} key={values.barStatus}>
                <option value="">Choose…</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
                <option value="SUSPENDED">Suspended</option>
              </Select>
            )}
          </Field>
          <Field id={id("admissionYear")} label="Year admitted (optional)" error={errors[id("admissionYear")]}>
            {(d, i) => <Input id={id("admissionYear")} name="admissionYear" inputMode="numeric" autoComplete="off" aria-describedby={d} aria-invalid={i} defaultValue={values.admissionYear ?? current.admissionYear?.toString() ?? ""} key={values.admissionYear} />}
          </Field>
        </div>
      )}
    </ActionForm>
  );
}
