import type { ReactNode } from "react";
import { formatCurrency, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

/** A server amount in ₱ with two decimals; a missing one reads a dash, a zero ₱0.00. */
export function peso(value: string | null | undefined): string {
  return value === null || value === undefined || value === "" ? "—" : formatCurrency(value);
}

/** A `Y-m-d` date as the app shows dates; a missing one reads a dash. */
export function day(value: string | null | undefined): string {
  return value ? formatDate(value) : "—";
}

/** One labelled figure in a summary grid. */
export function Figure({ label, value, strong = false }: { label: ReactNode; value: ReactNode; strong?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("text-sm tabular-nums", strong ? "font-semibold" : "font-medium")}>{value}</dd>
    </div>
  );
}

/** A grid of figures. */
export function FigureGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <dl className={cn("grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4", className)}>{children}</dl>;
}

/** Where a step's figures will show once the preview answers. */
export function PreviewNote({
  loading,
  error,
  onRetry,
  waiting,
}: {
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  /** Shown before the replay can run (Member and Original Details not saved yet). */
  waiting?: string;
}) {
  if (waiting) return <p className="text-sm text-muted-foreground">{waiting}</p>;
  if (error) {
    return (
      <p role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
        {error}
        <button type="button" className="underline underline-offset-2" onClick={onRetry}>
          Try again
        </button>
      </p>
    );
  }
  if (loading) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Working out the figures…
      </p>
    );
  }
  return null;
}
