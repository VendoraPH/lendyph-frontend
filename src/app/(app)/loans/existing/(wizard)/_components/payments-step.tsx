import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { RegistrationPreview } from "@/types/existing-loan-registration";
import type { PaymentRow, PenaltyRow, WizardForm } from "../_lib/draft-form";
import { PAYMENT_METHOD_OPTIONS } from "../_lib/labels";
import { CellError, SelectBox } from "./fields";
import { PreviewNote, day } from "./figures";
import { AllocationTable, PeriodTable } from "./replay-tables";
import { CellInput, RemoveRow, RowList } from "./row-editor";
import type { WizardStepProps } from "./step-props";

const PAYMENT_ROW =
  "grid grid-cols-1 items-start gap-2 rounded-md border p-2 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1.2fr)_minmax(0,1.6fr)_auto] md:border-0 md:p-0";
const PENALTY_ROW =
  "grid grid-cols-1 items-start gap-2 rounded-md border p-2 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,2fr)_auto] md:border-0 md:p-0";

/**
 * Step 5: the payments and penalties the record shows up to the
 * balances-as-of date. Lendy computes no penalty before that date; the ones
 * typed here are owed and paid first. "Save and allocate" saves the step and
 * shows how the engine allocated each payment, in its own order, and what each
 * period is left with. Nothing is worked out here.
 */
export function PaymentsStep({
  form,
  errors,
  update,
  newKey,
  asOf,
  preview,
  previewLoading,
  previewError,
  onRetryPreview,
  onSaveAndAllocate,
  saving,
}: WizardStepProps & {
  newKey: () => string;
  asOf: string;
  preview: RegistrationPreview | null;
  previewLoading: boolean;
  previewError: string | null;
  onRetryPreview: () => void;
  onSaveAndAllocate: () => void;
  saving: boolean;
}) {
  const setPayment = (index: number, change: Partial<PaymentRow>, field: string) =>
    update((f) => ({ ...f, payments: f.payments.map((r, i) => (i === index ? { ...r, ...change } : r)) }), `payments.${index}.${field}`, "payments");
  const setPenalty = (index: number, change: Partial<PenaltyRow>, field: string) =>
    update((f) => ({ ...f, penalties: f.penalties.map((r, i) => (i === index ? { ...r, ...change } : r)) }), `penalties.${index}.${field}`, "penalties");
  const periods = preview?.periods ?? [];
  const periodItems = periods.map((p) => ({ value: String(p.period_number), label: `Period ${p.period_number} · due ${day(p.due_date)}` }));
  const remove = (list: "payments" | "penalties", index: number) =>
    update((f: WizardForm) => ({ ...f, [list]: f[list].filter((_, j) => j !== index) }), list);

  return (
    <div className="space-y-6">
      <RowList
        title="Past payments"
        hint={asOf ? `From the original release date up to ${day(asOf)}, in any order. Later payments go in through Record Payment.` : undefined}
        field="payments"
        error={errors.payments}
        addLabel="Add payment"
        empty="No past payments."
        count={form.payments.length}
        onAdd={() =>
          update(
            (f) => ({ ...f, payments: [...f.payments, { key: newKey(), payment_date: "", amount: "", method: "", reference_number: "", remarks: "" }] }),
            "payments",
          )
        }
      >
        {form.payments.map((row, i) => (
          <div key={row.key} className={PAYMENT_ROW}>
            <CellInput name={`payments.${i}.payment_date`} label={`Payment ${i + 1} date`} kind="date" max={asOf || undefined} value={row.payment_date} error={errors[`payments.${i}.payment_date`]} onChange={(v) => setPayment(i, { payment_date: v }, "payment_date")} />
            <CellInput name={`payments.${i}.amount`} label={`Payment ${i + 1} amount in pesos`} kind="decimal" placeholder="0.00" value={row.amount} error={errors[`payments.${i}.amount`]} onChange={(v) => setPayment(i, { amount: v }, "amount")} />
            <div>
              <SelectBox
                id={`payments.${i}.method`}
                label={`Payment ${i + 1} method`}
                placeholder="Method"
                value={row.method}
                options={PAYMENT_METHOD_OPTIONS}
                error={errors[`payments.${i}.method`]}
                onChange={(v) => setPayment(i, { method: PAYMENT_METHOD_OPTIONS.find((o) => o.value === v)?.value ?? "" }, "method")}
              />
              <CellError id={`payments.${i}.method-error`} message={errors[`payments.${i}.method`]} />
            </div>
            <CellInput name={`payments.${i}.reference_number`} label={`Payment ${i + 1} reference`} placeholder="Reference (optional)" maxLength={100} value={row.reference_number} error={errors[`payments.${i}.reference_number`]} onChange={(v) => setPayment(i, { reference_number: v }, "reference_number")} />
            <CellInput name={`payments.${i}.remarks`} label={`Payment ${i + 1} remarks`} placeholder="Remarks (optional)" maxLength={500} value={row.remarks} error={errors[`payments.${i}.remarks`]} onChange={(v) => setPayment(i, { remarks: v }, "remarks")} />
            <RemoveRow label={`Remove payment ${i + 1}`} onClick={() => remove("payments", i)} />
          </div>
        ))}
      </RowList>

      <RowList
        title="Past penalties"
        hint="Only the penalties your record charged. Lendy charges none before the balances-as-of date."
        field="penalties"
        error={errors.penalties}
        addLabel="Add penalty"
        empty="No past penalties."
        count={form.penalties.length}
        onAdd={() =>
          update((f) => ({ ...f, penalties: [...f.penalties, { key: newKey(), period_number: null, charged_on: "", amount: "", remarks: "" }] }), "penalties")
        }
      >
        {form.penalties.map((row, i) => (
          <div key={row.key} className={PENALTY_ROW}>
            <div>
              <SelectBox
                id={`penalties.${i}.period_number`}
                label={`Penalty ${i + 1} period`}
                placeholder={periods.length > 0 ? "Period" : "Save the schedule first"}
                value={row.period_number === null ? "" : String(row.period_number)}
                options={periodItems}
                error={errors[`penalties.${i}.period_number`]}
                onChange={(v) => setPenalty(i, { period_number: periods.find((p) => String(p.period_number) === v)?.period_number ?? null }, "period_number")}
              />
              <CellError id={`penalties.${i}.period_number-error`} message={errors[`penalties.${i}.period_number`]} />
            </div>
            <CellInput name={`penalties.${i}.charged_on`} label={`Penalty ${i + 1} date charged`} kind="date" max={asOf || undefined} value={row.charged_on} error={errors[`penalties.${i}.charged_on`]} onChange={(v) => setPenalty(i, { charged_on: v }, "charged_on")} />
            <CellInput name={`penalties.${i}.amount`} label={`Penalty ${i + 1} amount in pesos`} kind="decimal" placeholder="0.00" value={row.amount} error={errors[`penalties.${i}.amount`]} onChange={(v) => setPenalty(i, { amount: v }, "amount")} />
            <CellInput name={`penalties.${i}.remarks`} label={`Penalty ${i + 1} remarks`} placeholder="Remarks (optional)" maxLength={500} value={row.remarks} error={errors[`penalties.${i}.remarks`]} onChange={(v) => setPenalty(i, { remarks: v }, "remarks")} />
            <RemoveRow label={`Remove penalty ${i + 1}`} onClick={() => remove("penalties", i)} />
          </div>
        ))}
      </RowList>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" onClick={onSaveAndAllocate} disabled={saving}>
          {saving ? <Spinner className="size-4" /> : null}
          Save and allocate
        </Button>
        <p className="text-xs text-muted-foreground">Saves this step and shows how Lendy allocates each payment.</p>
      </div>

      <PreviewNote loading={previewLoading} error={previewError} onRetry={onRetryPreview} />
      {preview ? (
        <>
          <section className="space-y-2">
            <h3 className="text-sm font-medium">How each payment was allocated (as saved)</h3>
            <AllocationTable payments={preview.payments} />
          </section>
          <section className="space-y-2">
            <h3 className="text-sm font-medium">Periods after these payments</h3>
            <PeriodTable periods={preview.periods} />
          </section>
        </>
      ) : null}
    </div>
  );
}
