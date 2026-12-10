import type { ReactNode } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { describedBy, FieldShell } from "../../_components/field-shell";

export { describedBy, FieldShell, FormInput } from "../../_components/field-shell";

/**
 * A labelled dropdown: the field's label, its options in words (the trigger
 * shows the chosen one's label, never its key) and the server's message.
 * `field` is the request key, so a refusal opens and focuses it.
 */
export function SelectField({
  id,
  field,
  label,
  required = false,
  hint,
  error,
  value,
  options,
  placeholder,
  onChange,
  className,
}: {
  id: string;
  field: string;
  label: ReactNode;
  required?: boolean;
  hint?: ReactNode;
  error?: string;
  value: string;
  options: readonly { value: string; label: string }[];
  placeholder: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <FieldShell id={id} field={field} label={label} required={required} hint={hint} error={error} className={className}>
      <SelectBox id={id} value={value} options={options} placeholder={placeholder} onChange={onChange} error={error} hint={!!hint} />
    </FieldShell>
  );
}

/** The dropdown alone, for a table cell (named by `aria-label`). */
export function SelectBox({
  id,
  value,
  options,
  placeholder,
  onChange,
  error,
  hint = false,
  label,
}: {
  id: string;
  value: string;
  options: readonly { value: string; label: string }[];
  placeholder: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: boolean;
  label?: string;
}) {
  return (
    <Select value={value === "" ? null : value} onValueChange={(v) => onChange(v ?? "")} items={[...options]}>
      <SelectTrigger
        id={id}
        className="w-full"
        aria-label={label}
        aria-invalid={!!error || undefined}
        aria-describedby={label ? undefined : describedBy(id, hint, !!error)}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** A table cell's message for its own field, under the control. */
export function CellError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} role="alert" className="mt-1 text-xs text-destructive">
      {message}
    </p>
  ) : null;
}
