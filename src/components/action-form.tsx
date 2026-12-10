"use client";

import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";

export type ActionState = { ok?: boolean; message?: string; errors?: Record<string, string>; values?: Record<string, string> };

/**
 * Server-action form with an accessible result summary: focus moves to the
 * summary after submit, errors link to their fields, and submitted values are
 * restored after React's post-action form reset.
 */
export function ActionForm({
  action,
  submitLabel,
  pendingLabel = "Sending…",
  labels = {},
  hideOnSuccess = false,
  onSuccess,
  children,
}: {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
  submitLabel: string;
  pendingLabel?: string;
  labels?: Record<string, string>;
  hideOnSuccess?: boolean;
  /** Called once after each successful submit (e.g. to record an analytics event). */
  onSuccess?: () => void;
  children: (state: { errors: Record<string, string>; values: Record<string, string> }) => React.ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.message) ref.current?.focus();
    if (state.ok) onSuccess?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  const errors = state.errors ?? {};
  const summary = state.message ? (
    <div ref={ref} tabIndex={-1} role={state.ok ? "status" : "alert"} className={`rounded-lg border-2 p-4 font-semibold ${state.ok ? "border-success" : "border-danger"}`}>
      <p>{state.message}</p>
      {Object.keys(errors).length ? (
        <ul className="mt-2 list-disc pl-6 font-normal">
          {Object.entries(errors).map(([k, m]) => (
            <li key={k}>
              <a href={`#${k}`} className="link">
                {labels[k] ? `${labels[k]}: ` : ""}
                {m}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  ) : null;
  if (state.ok && hideOnSuccess) return summary;
  return (
    <form action={formAction} className="space-y-5" noValidate>
      {summary}
      {children({ errors, values: state.values ?? {} })}
      <Button type="submit" disabled={pending}>
        {pending ? pendingLabel : submitLabel}
      </Button>
    </form>
  );
}

/** Checkbox with label and inline error, 24px+ target. */
export function CheckboxField({ id, name, label, error, defaultChecked }: { id: string; name: string; label: React.ReactNode; error?: string; defaultChecked?: boolean }) {
  return (
    <div>
      <div className="flex items-start gap-3">
        <input type="checkbox" id={id} name={name} defaultChecked={defaultChecked} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} className="mt-1 h-6 w-6 shrink-0" />
        <label htmlFor={id}>{label}</label>
      </div>
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-sm font-semibold text-danger">
          <span aria-hidden="true">⚠ </span>
          {error}
        </p>
      ) : null}
    </div>
  );
}
