import { Info } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { PAYMENT_FREQUENCY_LABELS } from "@/constants";
import { rateWithPeriod, readTermUnit, termUnitNoun } from "@/lib/loan-terms";
import type { LoanProduct } from "@/types/loan";
import type { RegistrationDraft, RegistrationPreview } from "@/types/existing-loan-registration";
import { usePermission } from "@/hooks";
import { chargeDisclosure } from "../_lib/confirm-attempt";
import { reviewCoMakers, reviewCollaterals } from "../_lib/details-extras";
import { useMemberCollaterals } from "../_hooks/use-member-collaterals";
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
  const { can } = usePermission();
  const d = draft.steps.details;
  const coMakerIds = d?.co_maker_ids ?? [];
  const collateralIds = d?.collateral_ids ?? [];
  // The pledged collaterals are named from the member's register, as on Original Details.
  const register = useMemberCollaterals(draft.member?.id ?? null, collateralIds.length > 0 && can("collaterals:view"));
  // While the replay is read again on opening Review, its figures stay hidden:
  // the schedule shown is always the latest, after the reconciliation adjustments.
  const fresh = preview !== null && !previewLoading ? preview : null;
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
            <Figure label="First Payment Date" value={day(d.first_payment_date)} />
            <Figure label="Account Officer" value={officerName ?? draft.account_officer?.name ?? "—"} />
            <Figure label="Purpose" value={d.purpose || "—"} />
            <Figure label="Co-makers" value={<NameList names={reviewCoMakers(coMakerIds, draft.co_makers ?? [])} />} />
            <Figure
              label="Collateral"
              value={
                register.loading ? (
                  "Loading…"
                ) : (
                  <NameList names={reviewCollaterals(collateralIds, register.collaterals, register.types)} />
                )
              }
            />
          </FigureGrid>
        ) : (
          <p className="text-sm text-muted-foreground">Not saved yet.</p>
        )}
      </ReviewSection>

      {fresh ? (
        <>
          <ReviewSection title="Fees" step="fees" onEdit={onEdit}>
            <FeesSummary fees={fresh.fees} />
          </ReviewSection>

          <ReviewSection title="Schedule" step="schedule" onEdit={onEdit}>
            {fresh.schedule.adjusted ? (
              <>
                <h4 className="text-xs font-medium text-muted-foreground">Adjusted schedule</h4>
                <ScheduleTable caption="Adjusted schedule" rows={fresh.schedule.adjusted} periods={fresh.periods} totals={fresh.schedule.totals} />
                <h4 className="text-xs font-medium text-muted-foreground">Original schedule</h4>
                <ScheduleTable caption="Original schedule" rows={fresh.schedule.original} />
              </>
            ) : (
              <ScheduleTable caption="Schedule" rows={fresh.schedule.original} periods={fresh.periods} totals={fresh.schedule.totals} />
            )}
          </ReviewSection>

          <ReviewSection title="Past Payments" step="payments" onEdit={onEdit}>
            <AllocationTable payments={fresh.payments} />
            <PenaltiesSummary penalties={draft.steps.payments?.penalties ?? []} />
          </ReviewSection>

          <ReviewSection title="Reconciliation" step="reconciliation" onEdit={onEdit}>
            {fresh.reconciliation.adjustments.length > 0 ? (
              <ul className="space-y-1 text-sm">
                {fresh.reconciliation.adjustments.map((a) => (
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
              <Figure label="Principal Balance" value={peso(fresh.figures.outstanding_principal)} />
              <Figure label="Unpaid Interest" value={peso(fresh.figures.outstanding_interest)} />
              <Figure label="Unpaid Penalty" value={peso(fresh.figures.outstanding_penalty)} />
              <Figure label="Insurance Premium Owed" value={peso(fresh.figures.insurance_owed)} />
              <Figure label="Total Outstanding" value={peso(fresh.figures.total_outstanding)} strong />
              <Figure
                label="Next Payment Due"
                value={fresh.figures.next_due_date ? `${day(fresh.figures.next_due_date)} · ${peso(fresh.figures.next_due_amount)}` : "—"}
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

/** A short list of names, one per line; a dash when there are none. */
function NameList({ names }: { names: readonly string[] }) {
  if (names.length === 0) return "—";
  return (
    <ul className="space-y-0.5">
      {names.map((name, i) => (
        <li key={`${name}-${i}`}>{name}</li>
      ))}
    </ul>
  );
}
