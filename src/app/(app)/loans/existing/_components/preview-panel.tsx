import { AlertCircle, AlertTriangle, Info, RefreshCw } from "lucide-react";
import { warningsWithoutDuplicate } from "../_lib/duplicate";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { calendarDate, formatCurrency, formatDateObj, formatRate } from "@/lib/format";
import type { ExistingLoanPreview } from "@/types/existing-loan";
import type { ExistingLoanPreviewView } from "../_lib/preview-state";

function showDate(value: string): string {
  return formatDateObj(calendarDate(value));
}

function FromTerms({ shown }: { shown: boolean }) {
  return shown ? (
    <Badge variant="secondary" className="ml-2 font-normal">
      from the terms
    </Badge>
  ) : null;
}

/** A label and the server's figure, in a definition list. */
function Figure({ label, children, strong = false }: { label: string; children: React.ReactNode; strong?: boolean }) {
  return (
    <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-1">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={strong ? "font-semibold" : "font-medium"}>{children}</dd>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0 rounded-lg border p-3 text-sm">
      <h3 className="mb-1 text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

/** The server's preview: filled-in values, totals, deductions, warnings and the schedule. Every figure is the server's. */
function ReadyPreview({ preview }: { preview: ExistingLoanPreview }) {
  const t = preview.totals;
  return (
    <div className="space-y-4">
      {warningsWithoutDuplicate(preview.warnings).length > 0 ? (
        <div role="status" className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-500/40 dark:bg-amber-500/10">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden="true" />
          <ul className="space-y-1">
            {warningsWithoutDuplicate(preview.warnings).map((w, i) => (
              <li key={i}>{w.message}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Section title="Loan terms">
          <dl>
            <Figure label="Interest Type">{preview.interest_method_label}</Figure>
            <Figure label="Interest Rate">
              {formatRate(preview.interest_rate)}% {preview.interest_rate_period_label}
            </Figure>
            <Figure label="Payments">{preview.periods}</Figure>
            <Figure label="Date Released">{showDate(preview.date_released)}</Figure>
            <Figure label="Maturity Date">
              {showDate(preview.maturity_date)}
              <FromTerms shown={preview.maturity_date_from_terms} />
            </Figure>
            <Figure label="Total Interest">
              {formatCurrency(preview.interest_amount)}
              <FromTerms shown={preview.interest_amount_from_terms} />
            </Figure>
          </dl>
        </Section>

        <Section title={`Totals as of ${showDate(preview.as_of_date)}`}>
          <dl>
            <Figure label="Loan Amount">{formatCurrency(t.principal)}</Figure>
            <Figure label="Total Interest">{formatCurrency(t.interest)}</Figure>
            <Figure label="Principal Paid">{formatCurrency(t.principal_paid)}</Figure>
            <Figure label="Interest Paid">{formatCurrency(t.interest_paid)}</Figure>
            <Figure label="Principal Balance">{formatCurrency(t.principal_balance)}</Figure>
            <Figure label="Interest Balance">{formatCurrency(t.interest_balance)}</Figure>
            <Figure label="Total Outstanding" strong>
              {formatCurrency(t.total_outstanding)}
            </Figure>
          </dl>
        </Section>

        <Section title="Deductions at release">
          <dl>
            {preview.deductions.length === 0 ? (
              <p className="py-1 text-muted-foreground">No fees were deducted.</p>
            ) : (
              preview.deductions.map((d, i) => (
                <Figure key={`${d.name}-${i}`} label={d.name}>
                  {formatCurrency(d.amount)}
                </Figure>
              ))
            )}
            <Figure label="Total Deductions">{formatCurrency(preview.total_deductions)}</Figure>
            <Figure label="Net Proceeds" strong>
              {formatCurrency(preview.net_proceeds)}
            </Figure>
          </dl>
        </Section>
      </div>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold">Schedule</h3>
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12 text-center">No.</TableHead>
                <TableHead>Due Date</TableHead>
                <TableHead className="text-right">Principal</TableHead>
                <TableHead className="text-right">Interest</TableHead>
                <TableHead className="text-right">Paid</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {preview.schedule.map((row) => (
                <TableRow key={row.period_number}>
                  <TableCell className="text-center">{row.period_number}</TableCell>
                  <TableCell>{showDate(row.due_date)}</TableCell>
                  <TableCell className="text-right">{formatCurrency(row.principal_due)}</TableCell>
                  <TableCell className="text-right">{formatCurrency(row.interest_due)}</TableCell>
                  {/* The server sends principal and interest paid apart; both show, never added up here. */}
                  <TableCell className="text-right text-xs leading-tight">
                    <span className="block">Principal {formatCurrency(row.principal_paid)}</span>
                    <span className="block text-muted-foreground">Interest {formatCurrency(row.interest_paid)}</span>
                  </TableCell>
                  <TableCell>{row.status_label}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>
    </div>
  );
}

/** The preview area of step 3, in every state. */
export function PreviewPanel({ view, onRetry }: { view: ExistingLoanPreviewView; onRetry: () => void }) {
  if (view.status === "idle") {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">
        <Info className="mb-2 size-6 opacity-50" aria-hidden="true" />
        Enter the balances to see the schedule Lendy will build.
      </div>
    );
  }
  if (view.status === "debouncing" || view.status === "loading") {
    return (
      <div role="status" className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        Building the preview…
      </div>
    );
  }
  if (view.status === "error") {
    return (
      <div role="alert" className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
        <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
        <div className="flex-1 space-y-2">
          <p className="font-medium">The preview can&rsquo;t be built yet.</p>
          <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
            {view.messages.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
          {view.fieldErrors ? null : (
            <Button type="button" variant="outline" size="sm" onClick={onRetry}>
              <RefreshCw className="mr-2 size-4" />
              Retry
            </Button>
          )}
        </div>
      </div>
    );
  }
  return <ReadyPreview preview={view.preview} />;
}
