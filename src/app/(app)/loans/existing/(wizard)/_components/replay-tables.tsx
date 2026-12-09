import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { PreviewPayment, PreviewPeriod } from "@/types/existing-loan-registration";
import { day, peso } from "./figures";

const num = "text-right tabular-nums";

/** Each past payment as the engine allocated it in the replay (premium, then each period's penalty, interest, principal). */
export function AllocationTable({ payments }: { payments: readonly PreviewPayment[] }) {
  if (payments.length === 0) return <p className="text-sm text-muted-foreground">No past payments.</p>;
  return (
    <div className="overflow-x-auto rounded-md border">
      <Table>
        <caption className="sr-only">How each past payment was allocated</caption>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            <TableHead>Method</TableHead>
            <TableHead>Reference</TableHead>
            <TableHead className="text-right">Premium</TableHead>
            <TableHead className="text-right">Penalty</TableHead>
            <TableHead className="text-right">Interest</TableHead>
            <TableHead className="text-right">Principal</TableHead>
            <TableHead className="text-right">Overpayment</TableHead>
            <TableHead>Periods</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {payments.map((p) => (
            <TableRow key={p.sequence}>
              <TableCell>{day(p.payment_date)}</TableCell>
              <TableCell className={num}>{peso(p.amount)}</TableCell>
              <TableCell>{p.method_label}</TableCell>
              <TableCell>{p.reference_number || "—"}</TableCell>
              <TableCell className={num}>{peso(p.insurance_applied)}</TableCell>
              <TableCell className={num}>{peso(p.penalty_applied)}</TableCell>
              <TableCell className={num}>{peso(p.interest_applied)}</TableCell>
              <TableCell className={num}>{peso(p.principal_applied)}</TableCell>
              <TableCell className={num}>{peso(p.overpayment)}</TableCell>
              <TableCell>{p.allocations.length > 0 ? p.allocations.map((a) => a.period_number).join(", ") : "—"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** Each period as the replay leaves it: due, paid, what's left, and its status. */
export function PeriodTable({ periods }: { periods: readonly PreviewPeriod[] }) {
  return (
    <div className="overflow-x-auto rounded-md border">
      <Table>
        <caption className="sr-only">Periods after the past payments</caption>
        <TableHeader>
          <TableRow>
            <TableHead className="w-14">No.</TableHead>
            <TableHead>Due Date</TableHead>
            <TableHead className="text-right">Principal Due</TableHead>
            <TableHead className="text-right">Interest Due</TableHead>
            <TableHead className="text-right">Penalty</TableHead>
            <TableHead className="text-right">Principal Paid</TableHead>
            <TableHead className="text-right">Interest Paid</TableHead>
            <TableHead className="text-right">Penalty Paid</TableHead>
            <TableHead className="text-right">Balance</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {periods.map((p) => (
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
              <TableCell>{p.status_label}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
