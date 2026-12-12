import { Input } from "@/components/ui/input";
import {
  NUMBER_HINT,
  numberFieldPlaceholder,
  numberFieldValue,
  type NextNumberView,
} from "../_lib/next-number";
import { describedBy, FieldShell } from "./field-shell";

/**
 * Loan No.: the server's preview of the number the loan will get, read-only. It
 * is shown, never sent; the loan takes its number when it is saved.
 */
export function LoanNumberField({ id, view }: { id: string; view: NextNumberView }) {
  return (
    <FieldShell id={id} field="loan_account_number" label="Loan No." hint={NUMBER_HINT}>
      <Input
        id={id}
        value={numberFieldValue(view)}
        placeholder={numberFieldPlaceholder(view)}
        readOnly
        aria-busy={view.status === "loading" || undefined}
        aria-describedby={describedBy(id, true, false)}
        className="bg-muted/40 font-medium"
      />
    </FieldShell>
  );
}
