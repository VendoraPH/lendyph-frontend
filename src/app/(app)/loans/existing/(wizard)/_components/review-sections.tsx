import type { ReactNode } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { RegistrationPenalty, RegistrationPreview } from "@/types/existing-loan-registration";
import type { WizardStepId } from "../_lib/wizard-steps";
import { day, peso } from "./figures";

/** One review section with its Edit link back to the step. */
export function ReviewSection({
  title,
  step,
  onEdit,
  children,
}: {
  title: string;
  step: WizardStepId;
  onEdit: (step: WizardStepId) => void;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3 rounded-lg border p-4" aria-label={title}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        <Button type="button" variant="ghost" onClick={() => onEdit(step)} aria-label={`Edit ${title}`}>
          <Pencil aria-hidden="true" />
          Edit
        </Button>
      </div>
      {children}
    </section>
  );
}

const num = "text-right tabular-nums";

/** The fees as the server classified them, with its totals. */
export function FeesSummary({ fees }: { fees: RegistrationPreview["fees"] }) {
  return (
    <div className="overflow-x-auto rounded-md border">
      <Table>
        <caption className="sr-only">Fees and deductions at release</caption>
        <TableHeader>
          <TableRow>
            <TableHead>Fee</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Settled</TableHead>
            <TableHead className="text-right">Amount</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {fees.items.length === 0 ? (
            <TableRow>
              <TableCell colSpan={4} className="text-muted-foreground">
                No fees.
              </TableCell>
            </TableRow>
          ) : (
            fees.items.map((item, i) => (
              <TableRow key={`${item.name}-${i}`}>
                <TableCell>{item.name}</TableCell>
                <TableCell>{item.type_label}</TableCell>
                <TableCell>{item.status_label}</TableCell>
                <TableCell className={num}>{peso(item.amount)}</TableCell>
              </TableRow>
            ))
          )}
          <TableRow data-total>
            <TableCell colSpan={3} className="font-medium">
              Total Deductions
            </TableCell>
            <TableCell className={`${num} font-medium`}>{peso(fees.total_deductions)}</TableCell>
          </TableRow>
          <TableRow data-total>
            <TableCell colSpan={3} className="font-medium">
              Net Amount Released
            </TableCell>
            <TableCell className={`${num} font-medium`}>{peso(fees.net_proceeds)}</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>
  );
}

/** The past penalties as saved. */
export function PenaltiesSummary({ penalties }: { penalties: readonly RegistrationPenalty[] }) {
  if (penalties.length === 0) return <p className="text-sm text-muted-foreground">No past penalties.</p>;
  return (
    <div className="overflow-x-auto rounded-md border">
      <Table>
        <caption className="sr-only">Past penalties</caption>
        <TableHeader>
          <TableRow>
            <TableHead>Period</TableHead>
            <TableHead>Charged on</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            <TableHead>Remarks</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {penalties.map((p, i) => (
            <TableRow key={`${p.period_number}-${p.charged_on}-${i}`}>
              <TableCell>{p.period_number}</TableCell>
              <TableCell>{day(p.charged_on)}</TableCell>
              <TableCell className={num}>{peso(p.amount)}</TableCell>
              <TableCell>{p.remarks || "—"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
