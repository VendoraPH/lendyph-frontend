import type { RegistrationCatalogFee, RegistrationPreview } from "@/types/existing-loan-registration";
import { catalogFeeRow, type FeeRow } from "../_lib/draft-form";
import { FEE_TYPE_OPTIONS, feeStatusOptions, labelOf } from "../_lib/labels";
import { CatalogFees } from "./catalog-fees";
import { SelectBox, CellError } from "./fields";
import { Figure, FigureGrid, PreviewNote, peso } from "./figures";
import { CellInput, RemoveRow, RowList } from "./row-editor";
import type { WizardStepProps } from "./step-props";

const ROW = "grid grid-cols-1 items-start gap-2 rounded-md border p-2 md:grid-cols-[minmax(0,2fr)_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.5fr)_auto] md:border-0 md:p-0";

/**
 * Step 3: the fees and deductions charged at release, each with how it was
 * settled: fees from Settings → Fees (the server's name and amount, sent as
 * `{fee_id, status}`) and fees typed as the record shows them. Only the
 * insurance premium may be left unpaid. Total Deductions and Net Amount
 * Released are the server's, as of the last save.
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
  catalogFees,
  detailsSaved,
}: WizardStepProps & {
  newKey: () => string;
  catalogFees: readonly RegistrationCatalogFee[];
  detailsSaved: boolean;
  preview: RegistrationPreview | null;
  previewLoading: boolean;
  previewError: string | null;
  onRetryPreview: () => void;
}) {
  const setRow = (index: number, change: Partial<FeeRow>, field: string) =>
    update((f) => ({ ...f, fees: f.fees.map((row, i) => (i === index ? { ...row, ...change } : row)) }), `items.${index}.${field}`, "items");

  return (
    <div className="space-y-6">
      <CatalogFees
        fees={catalogFees}
        rows={form.fees}
        detailsSaved={detailsSaved}
        onAdd={(fee) => update((f) => ({ ...f, fees: [...f.fees, catalogFeeRow(newKey(), fee)] }), "items")}
      />
      <RowList
        title="Fees and deductions at release"
        hint="Fees added from Settings → Fees show Lendy's amount. Type any other fee as your record shows it."
        field="items"
        error={errors.items}
        addLabel="Add fee"
        empty="No fees. Continue if none were charged."
        count={form.fees.length}
        onAdd={() =>
          update((f) => ({ ...f, fees: [...f.fees, { key: newKey(), fee_id: null, name: "", type: "", amount: "", status: "" }] }), "items")
        }
      >
        {form.fees.map((row, i) => (
          <div key={row.key} className={ROW}>
            {row.fee_id !== null ? (
              <CatalogCells row={row} index={i} error={errors[`items.${i}.fee_id`]} />
            ) : (
              <TypedCells row={row} index={i} errors={errors} setRow={setRow} />
            )}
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

/**
 * A Settings → Fees fee's name, type and amount: the server's, read only. Its
 * refusals (not applicable to this loan, picked twice) are on `items.N.fee_id`.
 */
function CatalogCells({ row, index, error }: { row: FeeRow; index: number; error?: string }) {
  return (
    <>
      <div className="min-w-0" data-field={`items.${index}.fee_id`} tabIndex={-1}>
        <p className="flex h-8 items-center truncate text-sm font-medium">{row.name}</p>
        <CellError id={`items.${index}.fee_id-error`} message={error} />
      </div>
      <p className="flex h-8 items-center text-sm text-muted-foreground">
        {labelOf(FEE_TYPE_OPTIONS, row.type)} · Settings → Fees
      </p>
      <p className="flex h-8 items-center text-sm tabular-nums" aria-label={`Fee ${index + 1} amount, worked out by Lendy`}>
        {peso(row.amount)}
      </p>
    </>
  );
}

/** A typed fee's name, type and amount, as the record shows them. */
function TypedCells({
  row,
  index,
  errors,
  setRow,
}: {
  row: FeeRow;
  index: number;
  errors: Record<string, string>;
  setRow: (index: number, change: Partial<FeeRow>, field: string) => void;
}) {
  return (
    <>
      <CellInput name={`items.${index}.name`} label={`Fee ${index + 1} name`} placeholder="Name" maxLength={100} value={row.name} error={errors[`items.${index}.name`]} onChange={(v) => setRow(index, { name: v }, "name")} />
      <div>
        <SelectBox
          id={`items.${index}.type`}
          label={`Fee ${index + 1} type`}
          placeholder="Type"
          value={row.type}
          options={FEE_TYPE_OPTIONS}
          error={errors[`items.${index}.type`]}
          onChange={(v) => {
            const type = FEE_TYPE_OPTIONS.find((o) => o.value === v)?.value ?? "";
            setRow(index, { type, status: type !== "insurance_premium" && row.status === "unpaid" ? "" : row.status }, "type");
          }}
        />
        <CellError id={`items.${index}.type-error`} message={errors[`items.${index}.type`]} />
      </div>
      <CellInput name={`items.${index}.amount`} label={`Fee ${index + 1} amount in pesos`} kind="decimal" placeholder="0.00" value={row.amount} error={errors[`items.${index}.amount`]} onChange={(v) => setRow(index, { amount: v }, "amount")} />
    </>
  );
}
