import { Info } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { PAYMENT_FREQUENCY_LABELS } from "@/constants";
import { rateWithPeriod, readTermUnit, termUnitNoun } from "@/lib/loan-terms";
import type { LoanProduct } from "@/types/loan";
import type { RegistrationDraft, RegistrationPreview } from "@/types/existing-loan-registration";
import { chargeDisclosure } from "../_lib/confirm-attempt";
import type { WizardStepId } from "../_lib/wizard-steps";
import { Figure, FigureGrid, PreviewNote, day, peso } from "./figures";
import { AllocationTable } from "./replay-tables";
import { FeesSummary, PenaltiesSummary, ReviewSection } from "./review-sections";
import { ScheduleTable } from "./schedule-table";

/**
 * Step 7: everything as saved, each section with an Edit link, every figure
 * from the replay. The opening-balances answer is asked only once opening
 * balances are finalised. Confirm & Save is the stepper's own button.
 */
export function ReviewStep({
  draft,
  preview,
  previewLoading,
  previewError,
  onRetryPreview,
  products,
  officerName,
  onEdit,
  answer,
  onAnswer,
  answerError,
  blocker,
}: {
  draft: RegistrationDraft;
  preview: RegistrationPreview | null;
  previewLoading: boolean;
  previewError: string | null;
  onRetryPreview: () => void;
  products: readonly LoanProduct[];
  officerName: string | null;
  onEdit: (step: WizardStepId) => void;
  answer: boolean | null;
  onAnswer: (answer: boolean) => void;
  answerError?: string;
  /** Why Confirm & Save can't go yet; tied to the button by `review-blocker`. */
  blocker: string | null;
}) {
  const d = draft.steps.details;
  const product = products.find((p) => p.id === d?.loan_product_id) ?? null;
  const question = preview?.opening_balances ?? draft.opening_balances;
  const fee = preview?.registration_fee ?? draft.registration_fee;

  return (
    <div className="space-y-4">
      <PreviewNote loading={previewLoading} error={previewError} onRetry={onRetryPreview} />

      <ReviewSection title="Member" step="member" onEdit={onEdit}>
        <FigureGrid>
          <Figure label="Member" value={draft.member?.name ?? "—"} />
          <Figure label="Member Code" value={draft.member?.borrower_code ?? "—"} />
        </FigureGrid>
      </ReviewSection>

      <ReviewSection title="Original Details" step="details" onEdit={onEdit}>
        {d ? (
          <FigureGrid>
            <Figure label="Loan No." value={d.external_loan_no} />
            <Figure label="Loan Product" value={product?.name ?? "—"} />
            <Figure label="Original Loan Amount" value={peso(d.principal_amount)} />
            <Figure label="Interest Rate" value={rateWithPeriod(d.interest_rate, product?.interest_rate_frequency)} />
            <Figure label="Term" value={`${d.term} ${product ? termUnitNoun(readTermUnit(product.term_unit)) : ""}`.trim()} />
            <Figure label="Payment Frequency" value={PAYMENT_FREQUENCY_LABELS[d.frequency] ?? "—"} />
            <Figure label="Original Release Date" value={day(d.date_released)} />
            <Figure label="Balances as of" value={day(d.as_of_date)} />
            <Figure label="Account Officer" value={officerName ?? "—"} />
            <Figure label="Purpose" value={d.purpose || "—"} />
          </FigureGrid>
        ) : (
          <p className="text-sm text-muted-foreground">Not saved yet.</p>
        )}
      </ReviewSection>

      {preview ? (
        <>
          <ReviewSection title="Fees" step="fees" onEdit={onEdit}>
            <FeesSummary fees={preview.fees} />
          </ReviewSection>

          <ReviewSection title="Schedule" step="schedule" onEdit={onEdit}>
            {preview.schedule.adjusted ? (
              <>
                <h4 className="text-xs font-medium text-muted-foreground">Adjusted schedule</h4>
                <ScheduleTable caption="Adjusted schedule" rows={preview.schedule.adjusted} periods={preview.periods} totals={preview.schedule.totals} />
                <h4 className="text-xs font-medium text-muted-foreground">Original schedule</h4>
                <ScheduleTable caption="Original schedule" rows={preview.schedule.original} />
              </>
            ) : (
              <ScheduleTable caption="Schedule" rows={preview.schedule.original} periods={preview.periods} totals={preview.schedule.totals} />
            )}
          </ReviewSection>

          <ReviewSection title="Past Payments" step="payments" onEdit={onEdit}>
            <AllocationTable payments={preview.payments} />
            <PenaltiesSummary penalties={draft.steps.payments?.penalties ?? []} />
          </ReviewSection>

          <ReviewSection title="Reconciliation" step="reconciliation" onEdit={onEdit}>
            {preview.reconciliation.adjustments.length > 0 ? (
              <ul className="space-y-1 text-sm">
                {preview.reconciliation.adjustments.map((a) => (
                  <li key={a.id}>
                    <span className="font-medium">{a.label}:</span> Lendy worked out {peso(a.computed)}, the record shows{" "}
                    {peso(a.recorded)} (difference {peso(a.difference)}). {a.reason}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No adjustments: the balances match as worked out.</p>
            )}
            <h4 className="text-xs font-medium text-muted-foreground">Opening position</h4>
            <FigureGrid>
              <Figure label="Principal Balance" value={peso(preview.figures.outstanding_principal)} />
              <Figure label="Unpaid Interest" value={peso(preview.figures.outstanding_interest)} />
              <Figure label="Unpaid Penalty" value={peso(preview.figures.outstanding_penalty)} />
              <Figure label="Insurance Premium Owed" value={peso(preview.figures.insurance_owed)} />
              <Figure label="Total Outstanding" value={peso(preview.figures.total_outstanding)} strong />
              <Figure
                label="Next Payment Due"
                value={preview.figures.next_due_date ? `${day(preview.figures.next_due_date)} · ${peso(preview.figures.next_due_amount)}` : "—"}
              />
            </FigureGrid>
          </ReviewSection>
        </>
      ) : null}

      {question.answer_required ? (
        <div className="space-y-2 rounded-lg border p-4" data-field="in_opening_balances" tabIndex={-1}>
          <Label id="opening-balances-label">
            Is this loan&apos;s balance already in the opening balances
            {question.as_of ? ` (as of ${day(question.as_of)})` : ""}?<span className="text-destructive">*</span>
          </Label>
          <RadioGroup
            aria-labelledby="opening-balances-label"
            aria-invalid={!!answerError || undefined}
            value={answer === null ? "" : answer ? "yes" : "no"}
            onValueChange={(v) => onAnswer(v === "yes")}
            className="flex flex-wrap gap-4 pt-1"
          >
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <RadioGroupItem value="yes" />
              Yes, it is already there
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <RadioGroupItem value="no" />
              No, post its opening position
            </label>
          </RadioGroup>
          {answerError ? (
            <p role="alert" className="text-xs text-destructive">
              {answerError}
            </p>
          ) : null}
        </div>
      ) : null}

      <Alert>
        <Info aria-hidden="true" />
        <AlertDescription>
          {chargeDisclosure(fee, peso)}
        </AlertDescription>
      </Alert>
      {blocker ? (
        <p id="review-blocker" role="status" className="text-sm text-muted-foreground">
          {blocker}
        </p>
      ) : null}
    </div>
  );
}
