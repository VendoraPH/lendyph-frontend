import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { INTEREST_METHOD_LABELS, PAYMENT_FREQUENCY_OPTIONS } from "@/constants";
import { FORM_STEP_GRID } from "@/lib/form-stepper";
import { PESO_DECIMALS, RATE_DECIMALS } from "@/lib/percent";
import type { LoanProduct } from "@/types/loan";
import { FieldShell, FormInput } from "./field-shell";
import type { StepProps } from "./step-props";

const FREQUENCY_ITEMS = PAYMENT_FREQUENCY_OPTIONS.map((o) => ({ value: o.value as string, label: o.label }));

/**
 * Step 2: the loan as it was released. Interest Type is the product's method
 * and can't be changed; the rate's unit follows the payment frequency.
 */
export function TermsStep({
  form,
  errors,
  setField,
  product,
  rateUnit,
  today,
}: StepProps & {
  product: LoanProduct | null;
  /** "% per month", "% per week"…: see `rateLabel`. */
  rateUnit: string;
  today: string;
}) {
  const methodLabel = product ? (INTEREST_METHOD_LABELS[product.interest_method] ?? product.interest_method) : "";
  return (
    <div className="space-y-6">
      <div className={FORM_STEP_GRID.grid}>
        <FormInput
          id="existing-principal"
          field="principal_amount"
          label="Loan Amount (₱)"
          required
          kind="decimal"
          decimals={PESO_DECIMALS}
          placeholder="0.00"
          value={form.principal_amount}
          onChange={(v) => setField("principal_amount", v)}
          error={errors.principal_amount}
        />
        <FormInput
          id="existing-rate"
          field="interest_rate"
          label={`Interest Rate (${rateUnit})`}
          required
          kind="decimal"
          decimals={RATE_DECIMALS}
          placeholder="0"
          value={form.interest_rate}
          onChange={(v) => setField("interest_rate", v)}
          error={errors.interest_rate}
        />
        <FieldShell
          id="existing-frequency"
          field="payment_frequency"
          label="Payment Frequency"
          required
          error={errors.payment_frequency}
        >
          <Select
            value={form.payment_frequency || null}
            onValueChange={(value) => setField("payment_frequency", value ?? "")}
            items={FREQUENCY_ITEMS}
          >
            <SelectTrigger
              id="existing-frequency"
              className="w-full"
              aria-invalid={!!errors.payment_frequency || undefined}
            >
              <SelectValue placeholder="Select a frequency" />
            </SelectTrigger>
            <SelectContent>
              {FREQUENCY_ITEMS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FieldShell>
        <FormInput
          id="existing-term"
          field="term_in_months"
          label="Term (months)"
          required
          kind="integer"
          placeholder="0"
          value={form.term_in_months}
          onChange={(v) => setField("term_in_months", v)}
          error={errors.term_in_months}
        />
        <FieldShell
          id="existing-method"
          field="interest_method"
          label="Interest Type"
          hint={product ? "The loan product's method" : "Shows once a loan product is chosen"}
        >
          <Input
            id="existing-method"
            value={methodLabel}
            readOnly
            disabled
            aria-describedby="existing-method-hint"
          />
        </FieldShell>
        <FormInput
          id="existing-released"
          field="date_released"
          label="Date Released"
          required
          kind="date"
          max={today}
          value={form.date_released}
          onChange={(v) => setField("date_released", v)}
          error={errors.date_released}
        />
        <FormInput
          id="existing-maturity"
          field="maturity_date"
          label="Maturity Date"
          kind="date"
          hint="Leave blank to use the date these terms end"
          value={form.maturity_date}
          onChange={(v) => setField("maturity_date", v)}
          error={errors.maturity_date}
        />
        <FormInput
          id="existing-interest"
          field="interest_amount"
          label="Total Interest (₱)"
          kind="decimal"
          decimals={PESO_DECIMALS}
          placeholder="0.00"
          hint="Leave blank to use the interest these terms charge"
          value={form.interest_amount}
          onChange={(v) => setField("interest_amount", v)}
          error={errors.interest_amount}
        />
      </div>

      <div className="space-y-3">
        <h3 className="text-sm font-medium">Fees deducted at release</h3>
        <div className={FORM_STEP_GRID.grid}>
          <FormInput
            id="existing-processing-fee"
            field="processing_fee"
            label="Processing Fee (₱)"
            kind="decimal"
            decimals={PESO_DECIMALS}
            placeholder="Optional"
            value={form.processing_fee}
            onChange={(v) => setField("processing_fee", v)}
            error={errors.processing_fee}
          />
          <FormInput
            id="existing-service-fee"
            field="service_fee"
            label="Service Fee (₱)"
            kind="decimal"
            decimals={PESO_DECIMALS}
            placeholder="Optional"
            value={form.service_fee}
            onChange={(v) => setField("service_fee", v)}
            error={errors.service_fee}
          />
          <FormInput
            id="existing-other-fee-detail"
            field="other_fee_detail"
            label="Other Fee detail"
            maxLength={255}
            placeholder="e.g. Notarial fee"
            value={form.other_fee_detail}
            onChange={(v) => setField("other_fee_detail", v)}
            error={errors.other_fee_detail}
          />
          <FormInput
            id="existing-other-fee-amount"
            field="other_fee_amount"
            label="Other Fee amount (₱)"
            kind="decimal"
            decimals={PESO_DECIMALS}
            placeholder="Optional"
            value={form.other_fee_amount}
            onChange={(v) => setField("other_fee_amount", v)}
            error={errors.other_fee_amount}
          />
        </div>
      </div>
    </div>
  );
}
