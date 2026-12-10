import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { PermissionButton } from "@/components/common/permission-button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ReconciliationComponent, RegistrationAdjustment, RegistrationPreview } from "@/types/existing-loan-registration";
import { RECONCILIATION_COMPONENTS } from "../_lib/draft-form";
import { COMPONENT_OPTIONS, labelOf } from "../_lib/labels";
import { AdjustmentDialog } from "./adjustment-dialog";
import { Figure, FigureGrid, PreviewNote, day, peso } from "./figures";
import { CellInput, RemoveRow } from "./row-editor";
import type { WizardStepProps } from "./step-props";

const num = "text-right tabular-nums";
const RECONCILE_TOOLTIP = "Adding a reconciliation adjustment needs the permission to reconcile existing loans.";

/**
 * Step 6: the opening position the replay works out, against the record's
 * balance per component. Continue compares them on the server: it goes on
 * only when every difference is ₱0.00 or covered by a documented adjustment.
 * Differences are the server's; nothing is subtracted here.
 */
export function ReconciliationStep({
  form,
  errors,
  update,
  registrationId,
  memberId,
  adjustments,
  canReconcile,
  onAdjustmentsChanged,
  onRemoveAdjustment,
  onRefusedElsewhere,
  preview,
  previewLoading,
  previewError,
  onRetryPreview,
}: WizardStepProps & {
  registrationId: number;
  memberId: number | null;
  adjustments: readonly RegistrationAdjustment[];
  canReconcile: boolean;
  onAdjustmentsChanged: () => void;
  onRemoveAdjustment: (adjustment: RegistrationAdjustment) => void;
  onRefusedElsewhere: (err: unknown) => void;
  preview: RegistrationPreview | null;
  previewLoading: boolean;
  previewError: string | null;
  onRetryPreview: () => void;
}) {
  const [dialogFor, setDialogFor] = useState<ReconciliationComponent | null>(null);
  const lines = new Map((preview?.reconciliation.components ?? []).map((c) => [c.component, c]));
  const adjusted = new Map(adjustments.map((a) => [a.component, a]));
  const figures = preview?.figures;

  return (
    <div className="space-y-6">
      <PreviewNote loading={previewLoading} error={previewError} onRetry={onRetryPreview} />
      {preview?.reconciliation.confirmed ? (
        <p role="status" className="flex items-center gap-2 text-sm text-success">
          <CheckCircle2 className="size-4" aria-hidden="true" />
          The balances match your record.
        </p>
      ) : null}

      <div className="overflow-x-auto rounded-md border" data-field="recorded" tabIndex={-1}>
        <Table>
          <caption className="sr-only">Lendy&apos;s balances against your record</caption>
          <TableHeader>
            <TableRow>
              <TableHead>Balance</TableHead>
              <TableHead className="text-right">Lendy works out</TableHead>
              <TableHead className="min-w-40">Your record (₱)</TableHead>
              <TableHead className="text-right">Difference</TableHead>
              <TableHead>Adjustment</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {RECONCILIATION_COMPONENTS.map((component) => {
              const line = lines.get(component);
              const adjustment = adjusted.get(component);
              const label = line?.label ?? labelOf(COMPONENT_OPTIONS, component);
              return (
                <TableRow key={component}>
                  <TableCell className="font-medium">{label}</TableCell>
                  <TableCell className={num}>{peso(line?.computed)}</TableCell>
                  <TableCell>
                    <CellInput
                      name={`recorded.${component}`}
                      label={`${label} on your record, in pesos`}
                      kind="decimal"
                      placeholder="0.00"
                      value={form.recorded[component]}
                      error={errors[`recorded.${component}`]}
                      onChange={(v) => update((f) => ({ ...f, recorded: { ...f.recorded, [component]: v } }), `recorded.${component}`)}
                    />
                  </TableCell>
                  <TableCell className={num}>{peso(line?.difference)}</TableCell>
                  <TableCell>
                    {adjustment ? (
                      <div className="flex items-start gap-2">
                        <p className="text-xs">
                          Record shows {peso(adjustment.recorded)} (difference {peso(adjustment.difference)}): {adjustment.reason}
                        </p>
                        {canReconcile ? (
                          <RemoveRow label={`Remove the ${label} adjustment`} onClick={() => onRemoveAdjustment(adjustment)} />
                        ) : null}
                      </div>
                    ) : (
                      <PermissionButton
                        type="button"
                        variant="outline"
                        permission="existing_loans:reconcile"
                        tooltip={RECONCILE_TOOLTIP}
                        disabled={memberId === null}
                        onClick={() => setDialogFor(component)}
                      >
                        Add adjustment
                      </PermissionButton>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <p className="text-xs text-muted-foreground">
        Continue compares the balances. A difference is fixed in the earlier steps, or covered by a documented adjustment.
      </p>

      {figures ? (
        <section className="space-y-3">
          <h3 className="text-sm font-medium">Opening position</h3>
          <FigureGrid>
            <Figure label="Principal Paid" value={peso(figures.principal_paid)} />
            <Figure label="Interest Paid" value={peso(figures.interest_paid)} />
            <Figure label="Penalty Paid" value={peso(figures.penalty_paid)} />
            <Figure label="Total Outstanding" value={peso(figures.total_outstanding)} strong />
            <Figure label="Next Payment Due" value={figures.next_due_date ? `${day(figures.next_due_date)} · ${peso(figures.next_due_amount)}` : "—"} />
          </FigureGrid>
        </section>
      ) : null}

      {memberId !== null && dialogFor !== null ? (
        <AdjustmentDialog
          open
          onOpenChange={(open) => !open && setDialogFor(null)}
          registrationId={registrationId}
          memberId={memberId}
          component={dialogFor}
          onSaved={onAdjustmentsChanged}
          onRefusedElsewhere={onRefusedElsewhere}
        />
      ) : null}
    </div>
  );
}
