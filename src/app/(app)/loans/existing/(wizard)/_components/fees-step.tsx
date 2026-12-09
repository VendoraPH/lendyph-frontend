import type { RegistrationPreview } from "@/types/existing-loan-registration";
import type { FeeRow } from "../_lib/draft-form";
import { FEE_TYPE_OPTIONS, feeStatusOptions } from "../_lib/labels";
import { SelectBox, CellError } from "./fields";
import { Figure, FigureGrid, PreviewNote, peso } from "./figures";
import { CellInput, RemoveRow, RowList } from "./row-editor";
import type { WizardStepProps } from "./step-props";

const ROW = "grid grid-cols-1 items-start gap-2 rounded-md border p-2 md:grid-cols-[minmax(0,2fr)_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.5fr)_auto] md:border-0 md:p-0";

/**
 * Step 3: the fees and deductions charged at release, typed as the record
 * shows them, each with how it was settled. Only the insurance premium may be
 * left unpaid. Catalog fees from Settings → Fees can't be picked yet. Total
 * Deductions and Net Amount Released are the server's, as of the last save.
 */
export function FeesStep({
  form,
  errors,
  update,
  newKey,
  preview,
  previewLoading,
  previewError,
  onRetryPreview,
}: WizardStepProps & {
  newKey: () => string;
  preview: RegistrationPreview | null;
  previewLoading: boolean;
  previewError: string | null;
  onRetryPreview: () => void;
}) {
  const setRow = (index: number, change: Partial<FeeRow>, field: string) =>
    update((f) => ({ ...f, fees: f.fees.map((row, i) => (i === index ? { ...row, ...change } : row)) }), `items.${index}.${field}`, "items");

  return (
    <div className="space-y-6">
      <RowList
        title="Fees and deductions at release"
        hint="Type each fee as your record shows it. Picking fees from Settings → Fees comes later."
        field="items"
        error={errors.items}
        addLabel="Add fee"
        empty="No fees. Continue if none were charged."
        count={form.fees.length}
        onAdd={() =>
          update((f) => ({ ...f, fees: [...f.fees, { key: newKey(), name: "", type: "", amount: "", status: "" }] }), "items")
        }
      >
        {form.fees.map((row, i) => (
          <div key={row.key} className={ROW}>
            <CellInput name={`items.${i}.name`} label={`Fee ${i + 1} name`} placeholder="Name" maxLength={100} value={row.name} error={errors[`items.${i}.name`]} onChange={(v) => setRow(i, { name: v }, "name")} />
            <div>
              <SelectBox
                id={`items.${i}.type`}
                label={`Fee ${i + 1} type`}
                placeholder="Type"
                value={row.type}
                options={FEE_TYPE_OPTIONS}
                error={errors[`items.${i}.type`]}
                onChange={(v) => {
                  const type = FEE_TYPE_OPTIONS.find((o) => o.value === v)?.value ?? "";
                  setRow(i, { type, status: type !== "insurance_premium" && row.status === "unpaid" ? "" : row.status }, "type");
                }}
              />
              <CellError id={`items.${i}.type-error`} message={errors[`items.${i}.type`]} />
            </div>
            <CellInput name={`items.${i}.amount`} label={`Fee ${i + 1} amount in pesos`} kind="decimal" placeholder="0.00" value={row.amount} error={errors[`items.${i}.amount`]} onChange={(v) => setRow(i, { amount: v }, "amount")} />
            <div>
              <SelectBox
                id={`items.${i}.status`}
                label={`Fee ${i + 1}: how it was settled`}
                placeholder="How it was settled"
                value={row.status}
                options={feeStatusOptions(row.type)}
                error={errors[`items.${i}.status`]}
                onChange={(v) => setRow(i, { status: feeStatusOptions(row.type).find((o) => o.value === v)?.value ?? "" }, "status")}
              />
              <CellError id={`items.${i}.status-error`} message={errors[`items.${i}.status`]} />
            </div>
            <RemoveRow
              label={`Remove fee ${i + 1}`}
              onClick={() => update((f) => ({ ...f, fees: f.fees.filter((_, j) => j !== i) }), "items")}
            />
          </div>
        ))}
      </RowList>

      <section className="space-y-3" aria-label="Release figures">
        <h3 className="text-sm font-medium">Release figures</h3>
        <PreviewNote loading={previewLoading} error={previewError} onRetry={onRetryPreview} />
        {preview ? (
          <FigureGrid>
            <Figure label="Original Loan Amount" value={peso(preview.schedule.totals.principal_due)} />
            <Figure label="Total Deductions" value={peso(preview.fees.total_deductions)} />
            <Figure label="Net Amount Released" value={peso(preview.fees.net_proceeds)} strong />
          </FigureGrid>
        ) : null}
        <p className="text-xs text-muted-foreground">As of the last save; Continue saves the fees and updates them.</p>
      </section>
    </div>
  );
}
