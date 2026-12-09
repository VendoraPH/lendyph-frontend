import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { PreviewPeriod, PreviewScheduleRow, RegistrationPreview } from "@/types/existing-loan-registration";
import { day, peso } from "./figures";

/**
 * A schedule as the server sends it: each period's due date, principal,
 * interest and total due, and the balance the replay leaves on it. Totals are
 * the server's. Read-only; the Schedule step has its own editable table.
 */
export function ScheduleTable({
  caption,
  rows,
  periods,
  totals,
}: {
  caption: string;
  rows: readonly PreviewScheduleRow[];
  periods?: readonly PreviewPeriod[];
  totals?: RegistrationPreview["schedule"]["totals"];
}) {
  const balances = new Map((periods ?? []).map((p) => [p.period_number, p]));
  return (
    <div className="overflow-x-auto rounded-md border">
      <Table>
        <caption className="sr-only">{caption}</caption>
        <TableHeader>
          <TableRow>
            <TableHead className="w-14">No.</TableHead>
            <TableHead>Due Date</TableHead>
            <TableHead className="text-right">Principal</TableHead>
            <TableHead className="text-right">Interest</TableHead>
            <TableHead className="text-right">Total Due</TableHead>
            {periods ? <TableHead className="text-right">Balance</TableHead> : null}
            {periods ? <TableHead>Status</TableHead> : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const period = balances.get(row.period_number);
            return (
              <TableRow key={row.period_number}>
                <TableCell>{row.period_number}</TableCell>
                <TableCell>{day(row.due_date)}</TableCell>
                <TableCell className="text-right tabular-nums">{peso(row.principal_due)}</TableCell>
                <TableCell className="text-right tabular-nums">{peso(row.interest_due)}</TableCell>
                <TableCell className="text-right tabular-nums">{peso(row.total_due)}</TableCell>
                {periods ? <TableCell className="text-right tabular-nums">{peso(period?.remaining_balance)}</TableCell> : null}
                {periods ? <TableCell>{period?.status_label ?? "—"}</TableCell> : null}
              </TableRow>
            );
          })}
        </TableBody>
        {totals ? (
          <TableFooter>
            <TableRow>
              <TableCell colSpan={2} className="font-medium">
                Total
              </TableCell>
              <TableCell className="text-right tabular-nums font-medium">{peso(totals.principal_due)}</TableCell>
              <TableCell className="text-right tabular-nums font-medium">{peso(totals.interest_due)}</TableCell>
              <TableCell className="text-right tabular-nums font-medium">{peso(totals.total_due)}</TableCell>
              {periods ? <TableCell colSpan={2} /> : null}
            </TableRow>
          </TableFooter>
        ) : null}
      </Table>
    </div>
  );
}

/**
 * The schedule the registration saves: the replay's `periods`, after the
 * reconciliation adjustments (the same rows Confirm & Save writes), each with
 * its dues, what was paid on it, the balance left and its status, as the
 * server sends them. The server sends no totals for these rows, so none are
 * shown.
 */
export function PeriodsTable({ caption, periods }: { caption: string; periods: readonly PreviewPeriod[] }) {
  const num = "text-right tabular-nums";
  return (
    <div className="overflow-x-auto rounded-md border">
      <Table>
        <caption className="sr-only">{caption}</caption>
        <TableHeader>
          <TableRow>
            <TableHead className="w-14">No.</TableHead>
            <TableHead>Due Date</TableHead>
            <TableHead className="text-right">Principal</TableHead>
            <TableHead className="text-right">Interest</TableHead>
            <TableHead className="text-right">Penalty</TableHead>
            <TableHead className="text-right">Principal Paid</TableHead>
            <TableHead className="text-right">Interest Paid</TableHead>
            <TableHead className="text-right">Penalty Paid</TableHead>
            <TableHead className="text-right">Balance</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {periods.length === 0 ? (
            <TableRow>
              <TableCell colSpan={10} className="text-muted-foreground">
                No periods.
              </TableCell>
            </TableRow>
          ) : (
            periods.map((p) => (
              <TableRow key={p.period_number}>
                <TableCell>{p.period_number}</TableCell>
                <TableCell>{day(p.due_date)}</TableCell>
                <TableCell className={num}>{peso(p.principal_due)}</TableCell>
                <TableCell className={num}>{peso(p.interest_due)}</TableCell>
                <TableCell className={num}>{peso(p.penalty_due)}</TableCell>
                <TableCell className={num}>{peso(p.principal_paid)}</TableCell>
                <TableCell className={num}>{peso(p.interest_paid)}</TableCell>
                <TableCell className={num}>{peso(p.penalty_paid)}</TableCell>
                <TableCell className={num}>{peso(p.remaining_balance)}</TableCell>
                <TableCell>{p.status_label || "—"}</TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}
