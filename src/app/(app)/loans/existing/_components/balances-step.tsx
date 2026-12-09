import { FORM_STEP_GRID } from "@/lib/form-stepper";
import { PESO_DECIMALS } from "@/lib/percent";
import type { ExistingLoanPreviewView } from "../_lib/preview-state";
import { FormInput } from "./field-shell";
import { PreviewPanel } from "./preview-panel";
import type { StepProps } from "./step-props";

/** Step 3: what is still owed as of the record's date, then the server's preview. */
export function BalancesStep({
  form,
  errors,
  setField,
  today,
  preview,
  onRetryPreview,
}: StepProps & { today: string; preview: ExistingLoanPreviewView; onRetryPreview: () => void }) {
  return (
    <div className="space-y-6">
      <div className={FORM_STEP_GRID.grid}>
        <FormInput
          id="existing-as-of"
          field="as_of_date"
          label="Balances as of"
          required
          kind="date"
          max={today}
          hint="The date your record is up to. Payments after this date are recorded in Lendy with Record Payment."
          value={form.as_of_date}
          onChange={(v) => setField("as_of_date", v)}
          error={errors.as_of_date}
        />
        <FormInput
          id="existing-principal-balance"
          field="principal_balance"
          label="Principal Balance (₱)"
          required
          kind="decimal"
          decimals={PESO_DECIMALS}
          placeholder="0.00"
          value={form.principal_balance}
          onChange={(v) => setField("principal_balance", v)}
          error={errors.principal_balance}
        />
        <FormInput
          id="existing-interest-balance"
          field="interest_balance"
          label="Interest Balance (₱)"
          required
          kind="decimal"
          decimals={PESO_DECIMALS}
          placeholder="0.00"
          value={form.interest_balance}
          onChange={(v) => setField("interest_balance", v)}
          error={errors.interest_balance}
        />
      </div>
      <PreviewPanel view={preview} onRetry={onRetryPreview} />
    </div>
  );
}
