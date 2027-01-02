"use client";

import { cn } from "@/lib/utils";

/** Parses "$3,000.50" or "3000" into a number; blank or junk is NaN. */
export function parseMoney(s: string): number {
  const clean = s.replace(/[$,\s]/g, "");
  if (!clean) return NaN;
  return /^\d+(\.\d{0,2})?$/.test(clean) ? Number(clean) : NaN;
}

export const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
export const pct = (n: number) => `${(n * 100).toFixed(1).replace(/\.0$/, "")}%`;

const control =
  "block w-full min-h-11 rounded-md border-2 border-input-border bg-background py-2 pr-3 text-base text-foreground placeholder:text-muted-foreground aria-[invalid=true]:border-danger";

/** A labeled dollar field with a visible "$" prefix. The hint and error are tied to the input for screen readers. */
export function MoneyInput({
  id,
  label,
  value,
  onChange,
  hint,
  error,
  className,
  suffix,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  error?: string;
  className?: string;
  suffix?: React.ReactNode;
}) {
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("space-y-1", className)}>
      <label htmlFor={id} className="block font-semibold">
        {label}
      </label>
      {hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
      <div className="flex items-stretch gap-2">
        <div className="relative flex-1">
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted-foreground">
            $
          </span>
          <input
            id={id}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-describedby={describedBy}
            aria-invalid={error ? true : undefined}
            className={cn(control, "pl-7")}
          />
        </div>
        {suffix}
      </div>
      {error ? (
        <p id={`${id}-error`} className="text-sm font-semibold text-danger">
          <span aria-hidden="true">⚠ </span>
          {error}
        </p>
      ) : null}
    </div>
  );
}
