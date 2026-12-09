import { AlertTriangle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { RegistrationPreview } from "@/types/existing-loan-registration";
import type { ScheduleRowForm } from "../_lib/draft-form";
import { Figure, FigureGrid, PreviewNote, peso } from "./figures";
import { CellInput } from "./row-editor";
import { ScheduleTable } from "./schedule-table";
import type { WizardStepProps } from "./step-props";

/**
 * Step 4: the schedule the release engine makes from the original terms, and,
 * only where the record differs, each period's due date, principal and
 * interest adjusted. Periods can't be added or removed (change the term on
 * Original Details), and the principal column must still add up to the
 * principal: the server checks both. Every figure shown is the server's.
 */
export function ScheduleStep({
  form,
  errors,
  update,
  preview,
  previewLoading,
  previewError,
  onRetryPreview,
  notice,
}: WizardStepProps & {
  preview: RegistrationPreview | null;
  previewLoading: boolean;
  previewError: string | null;
  onRetryPreview: () => void;
  /** The server's word that a terms change re-made the schedule. */
  notice: string | null;
}) {
  const { schedule } = form;
  const setRow = (index: number, change: Partial<ScheduleRowForm>, field: string) =>
    update(
      (f) => ({ ...f, schedule: { ...f.schedule, rows: f.schedule.rows.map((r, i) => (i === index ? { ...r, ...change } : r)) } }),
      `rows.${index}.${field}`,
      "rows",
    );

  function adjust() {
    const source = preview?.schedule.adjusted ?? preview?.schedule.original ?? [];
    update(
      (f) => ({
        ...f,
        schedule: {
          adjusted: true,
          rows:
            f.schedule.rows.length > 0
              ? f.schedule.rows
              : source.map((r) => ({
                  period_number: r.period_number,
                  due_date: r.due_date,
                  principal_due: r.principal_due,
                  interest_due: r.interest_due,
                })),
        },
      }),
      "rows",
    );
  }

  return (
    <div className="space-y-6">
      {notice ? (
        <Alert>
          <AlertTriangle aria-hidden="true" />
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}
      <PreviewNote loading={previewLoading} error={previewError} onRetry={onRetryPreview} />
      {errors.rows ? (
        <p role="alert" data-field="rows" tabIndex={-1} className="text-sm text-destructive">
          {errors.rows}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {schedule.adjusted ? (
          <Button type="button" variant="outline" onClick={() => update((f) => ({ ...f, schedule: { ...f.schedule, adjusted: false } }), "rows")}>
            Use the schedule these terms make
          </Button>
        ) : (
          <Button type="button" variant="outline" onClick={adjust} disabled={!preview}>
            Adjust due dates and amounts
          </Button>
        )}
        <p className="text-xs text-muted-foreground">
          {schedule.adjusted
            ? "Continue saves your adjustments; the server checks them and works out the totals."
            : "Keep it as is unless your record's schedule differs."}
        </p>
      </div>

      {schedule.adjusted ? (
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <caption className="sr-only">Adjusted schedule</caption>
            <TableHeader>
              <TableRow>
                <TableHead className="w-14">No.</TableHead>
                <TableHead>Due Date</TableHead>
                <TableHead>Principal (₱)</TableHead>
                <TableHead>Interest (₱)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {schedule.rows.map((row, i) => (
                <TableRow key={row.period_number}>
                  <TableCell>{row.period_number}</TableCell>
                  <TableCell className="min-w-40">
                    <CellInput name={`rows.${i}.due_date`} label={`Period ${row.period_number} due date`} kind="date" value={row.due_date} error={errors[`rows.${i}.due_date`]} onChange={(v) => setRow(i, { due_date: v }, "due_date")} />
                  </TableCell>
                  <TableCell className="min-w-32">
                    <CellInput name={`rows.${i}.principal_due`} label={`Period ${row.period_number} principal`} kind="decimal" value={row.principal_due} error={errors[`rows.${i}.principal_due`]} onChange={(v) => setRow(i, { principal_due: v }, "principal_due")} />
                  </TableCell>
                  <TableCell className="min-w-32">
                    <CellInput name={`rows.${i}.interest_due`} label={`Period ${row.period_number} interest`} kind="decimal" value={row.interest_due} error={errors[`rows.${i}.interest_due`]} onChange={(v) => setRow(i, { interest_due: v }, "interest_due")} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : null}

      {preview ? (
        <>
          {preview.schedule.adjusted ? (
            <section className="space-y-2">
              <h3 className="text-sm font-medium">Adjusted schedule (as saved)</h3>
              <ScheduleTable caption="Adjusted schedule as saved" rows={preview.schedule.adjusted} periods={preview.periods} totals={preview.schedule.totals} />
            </section>
          ) : null}
          <section className="space-y-2">
            <h3 className="text-sm font-medium">{preview.schedule.adjusted ? "Original schedule" : "Schedule"}</h3>
            <ScheduleTable
              caption="Schedule the original terms make"
              rows={preview.schedule.original}
              periods={preview.schedule.adjusted ? undefined : preview.periods}
              totals={preview.schedule.adjusted ? undefined : preview.schedule.totals}
            />
          </section>
          <FigureGrid>
            <Figure label="Contract Interest" value={peso(preview.schedule.totals.interest_due)} />
            <Figure label="Contract Total" value={peso(preview.schedule.totals.total_due)} />
          </FigureGrid>
        </>
      ) : null}
    </div>
  );
}
