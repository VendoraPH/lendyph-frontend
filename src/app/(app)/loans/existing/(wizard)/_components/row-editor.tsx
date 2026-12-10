import type { ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { sanitizeDecimalInput } from "@/lib/percent";
import { CellError } from "./fields";

/** A text, amount or date input in a row of a list the step edits; `name` is the server's key for it. */
export function CellInput({
  name,
  label,
  value,
  onChange,
  error,
  kind = "text",
  max,
  maxLength,
  placeholder,
}: {
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  kind?: "text" | "decimal" | "date";
  max?: string;
  maxLength?: number;
  placeholder?: string;
}) {
  const errorId = `${name}-error`;
  return (
    <div className="min-w-0">
      <Input
        id={name}
        name={name}
        aria-label={label}
        type={kind === "date" ? "date" : "text"}
        inputMode={kind === "decimal" ? "decimal" : undefined}
        autoComplete="off"
        max={max}
        maxLength={maxLength}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(kind === "decimal" ? sanitizeDecimalInput(e.target.value, 2) : e.target.value)}
        aria-invalid={!!error || undefined}
        aria-describedby={error ? errorId : undefined}
      />
      <CellError id={errorId} message={error} />
    </div>
  );
}

/** A list the step edits: a heading, a hint, its rows, and Add. */
export function RowList({
  title,
  hint,
  error,
  field,
  addLabel,
  onAdd,
  empty,
  children,
  count,
}: {
  title: string;
  hint?: ReactNode;
  /** A message about the whole list (`items`, `payments`). */
  error?: string;
  field: string;
  addLabel: string;
  onAdd: () => void;
  empty: string;
  count: number;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3" data-field={field} tabIndex={-1} aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h3 className="text-sm font-medium">{title}</h3>
          {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
        </div>
        <Button type="button" variant="outline" onClick={onAdd}>
          <Plus aria-hidden="true" />
          {addLabel}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
      {count === 0 ? <p className="text-sm text-muted-foreground">{empty}</p> : <div className="space-y-2">{children}</div>}
    </section>
  );
}

/** One row's Remove button, named by what it removes. */
export function RemoveRow({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button type="button" variant="ghost" size="icon" aria-label={label} onClick={onClick}>
      <Trash2 aria-hidden="true" />
    </Button>
  );
}
