import type { ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { sanitizeDecimalInput } from "@/lib/percent";
import { cn } from "@/lib/utils";

/** A field's id for its hint and error, so the control can point at them. */
export function describedBy(id: string, hint: boolean, error: boolean): string | undefined {
  const ids = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean);
  return ids.length > 0 ? ids.join(" ") : undefined;
}

/**
 * One field on the Add Existing Loan form: its label, the control, a hint and
 * the server's message for it. `field` is the request key, so the stepper can
 * find and focus it when a 422 names it.
 */
export function FieldShell({
  id,
  field,
  label,
  required = false,
  hint,
  error,
  className,
  children,
}: {
  id: string;
  field: string;
  label: ReactNode;
  required?: boolean;
  hint?: ReactNode;
  error?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)} data-field={field}>
      <Label htmlFor={id}>
        {label}
        {required ? <span className="text-destructive">*</span> : null}
      </Label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * A text, amount or date field. Amounts are filtered as typed (digits and one
 * point, `decimals` places) and go up as the text: nothing is worked out here.
 */
export function FormInput({
  id,
  field,
  label,
  required = false,
  hint,
  error,
  value,
  onChange,
  kind = "text",
  decimals = 2,
  placeholder,
  max,
  maxLength,
  className,
}: {
  id: string;
  field: string;
  label: ReactNode;
  required?: boolean;
  hint?: ReactNode;
  error?: string;
  value: string;
  onChange: (value: string) => void;
  kind?: "text" | "decimal" | "integer" | "date";
  decimals?: number;
  placeholder?: string;
  max?: string;
  maxLength?: number;
  className?: string;
}) {
  function clean(raw: string): string {
    if (kind === "decimal") return sanitizeDecimalInput(raw, decimals);
    if (kind === "integer") return raw.replace(/\D/g, "");
    return raw;
  }
  return (
    <FieldShell id={id} field={field} label={label} required={required} hint={hint} error={error} className={className}>
      <Input
        id={id}
        name={field}
        type={kind === "date" ? "date" : "text"}
        inputMode={kind === "decimal" ? "decimal" : kind === "integer" ? "numeric" : undefined}
        autoComplete="off"
        placeholder={placeholder}
        max={max}
        maxLength={maxLength}
        value={value}
        onChange={(e) => onChange(clean(e.target.value))}
        aria-invalid={!!error || undefined}
        aria-describedby={describedBy(id, !!hint, !!error)}
      />
    </FieldShell>
  );
}
