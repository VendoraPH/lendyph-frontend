"use client";

import { useRef, useState, type FormEvent } from "react";
import { TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ConfirmDeleteDialog } from "@/components/common/confirm-delete-dialog";
import { FormStep, FormStepper, type FormStepperHandle } from "@/components/common/form-stepper";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { usePermission } from "@/hooks";
import type { MemberOption } from "@/hooks/use-member-search";
import { todayISO } from "@/lib/format";
import { notifySuccess } from "@/lib/notify";
import { FIT_CLASSES } from "@/lib/page-fill";
import { existingLoanRegistrationService } from "@/services/existing-loan-registration.service";
import type { RegistrationAdjustment, RegistrationDraft } from "@/types/existing-loan-registration";
import type { StaffMember } from "@/types/staff";
import { useLoanProducts } from "@/app/(app)/loans/reminders/_hooks/use-loan-products";
import { useNextLoanNumber } from "../../_hooks/use-next-loan-number";
import { keepKeyAfterFailure } from "@/hooks/use-submit-guard";
import { confirmationHolds, duplicateRefusal } from "../../_lib/duplicate";
import { useConfirmRegistration } from "../_hooks/use-confirm-registration";
import { useRegistrationPreview } from "../_hooks/use-registration-preview";
import { useWizardDraft, wizardIdentity } from "../_hooks/use-wizard-draft";
import { confirmBlocker, confirmBody, defaultOpeningAnswer } from "../_lib/confirm-attempt";
import { stepChanged } from "../_lib/draft-form";
import { EXISTING_LOANS_HREF } from "../_lib/list-query";
import { conflictAction } from "../_lib/refusals";
import {
  WIZARD_STEPS,
  isServerStep,
  passedStepIds,
  previewReady,
  resumeStepId,
  stepForRefusal,
  stepGate,
  type WizardStepId,
} from "../_lib/wizard-steps";
import { DetailsStep } from "./details-step";
import { FeesStep } from "./fees-step";
import { MemberStep } from "./member-step";
import { PaymentsStep } from "./payments-step";
import { ReconciliationStep } from "./reconciliation-step";
import { ReviewStep } from "./review-step";
import { StaleDraftAlert } from "./stale-draft-alert";
import { ScheduleStep } from "./schedule-step";

/**
 * The Existing Loans Registration wizard (plan §5): the shared stepper with
 * Previous, Continue and Save Draft. Continue saves the open step on the
 * server, which checks it; a refusal stays on its fields. Any saved step can
 * be opened again. Every figure comes from the replay (`POST …/preview`).
 */
export function RegistrationWizard({ initial }: { initial: RegistrationDraft }) {
  const router = useRouter();
  const { can } = usePermission();
  const stepperRef = useRef<FormStepperHandle>(null);
  const keyCount = useRef(0);
  const [today] = useState(todayISO);
  const [stepId, setStepId] = useState<WizardStepId>(() => resumeStepId(initial.completed_steps));
  const [member, setMember] = useState<MemberOption | null>(() =>
    initial.member ? { id: initial.member.id, full_name: initial.member.name, borrower_code: initial.member.borrower_code ?? undefined } : null,
  );
  const [officer, setOfficer] = useState<StaffMember | null>(() =>
    initial.account_officer ? { id: initial.account_officer.id, full_name: initial.account_officer.name } : null,
  );
  const [answer, setAnswer] = useState<boolean | null>(
    () => initial.in_opening_balances ?? defaultOpeningAnswer(initial.opening_balances, initial.steps.details?.date_released),
  );
  const [removing, setRemoving] = useState<{ adjustment: RegistrationAdjustment; busy: boolean } | null>(null);

  /** Opens the step a refusal belongs to: the one holding its field, else the step its message names. */
  function openRefusedStep(errors: Record<string, string[]>) {
    if (stepperRef.current?.showErrors(errors)) return;
    const target = stepForRefusal(errors);
    if (target !== null) stepperRef.current?.goTo(target);
  }

  const wizard = useWizardDraft(initial, openRefusedStep, (step) => stepperRef.current?.goTo(step));
  const { draft, form, errors } = wizard;
  const completed = draft.completed_steps;
  const preview = useRegistrationPreview(
    String(draft.id),
    wizard.version,
    previewReady(completed) && stepId !== "member" && stepId !== "details",
    (err) => wizard.failed(err, [], "We couldn't work out the figures. Please try again."),
  );
  const nextNumber = useNextLoanNumber();
  // Set only by "Save anyway" on Confirm & Save, for that member, release date
  // and amount, and kept while a retry of that attempt may still replay it. A
  // definite refusal drops it, and so does changing any of the three.
  const confirmedDuplicate = useRef<string | null>(null);
  const confirmation = useConfirmRegistration(draft.id, (err) => {
    // A refused or raced save may have moved the next number.
    nextNumber.refresh();
    if (!keepKeyAfterFailure(err)) confirmedDuplicate.current = null;
    const refused = duplicateRefusal(err);
    if (refused) {
      wizard.setDuplicate({ notice: refused, origin: "confirm", identity: wizardIdentity(wizard.form) });
      return;
    }
    wizard.failed(err, ["in_opening_balances"], "We couldn't save the loan. Please try again.");
  });
  const canListProducts = can("loans:view");
  const { products, error: productsError } = useLoanProducts(canListProducts);
  const previewProps = { preview: preview.preview, previewLoading: preview.loading, previewError: preview.error, onRetryPreview: preview.retry };
  const stepProps = { form, errors, update: wizard.update };
  const newKey = () => `n${++keyCount.current}`;

  const question = preview.preview?.opening_balances ?? draft.opening_balances;
  const blocker = confirmBlocker({
    canRegister: can("loans:create") && can("borrowers:view"),
    reconciled: preview.preview?.reconciliation.confirmed ?? draft.confirmed,
    answerRequired: question.answer_required,
    answer,
  });

  function onAdvance(id: string): Promise<boolean> {
    if (!isServerStep(id) || !stepChanged(id, form, draft)) return Promise.resolve(true);
    return wizard.saveStep(id);
  }

  function saveDraft() {
    if (wizard.saving) return;
    const leave = () => {
      notifySuccess("Draft saved.");
      router.push(`${EXISTING_LOANS_HREF}?tab=drafts`);
    };
    if (isServerStep(stepId) && stepChanged(stepId, form, draft)) {
      wizard.saveStep(stepId).then((ok) => ok && leave());
    } else {
      leave();
    }
  }

  function removeAdjustment() {
    if (!removing || removing.busy) return;
    setRemoving({ ...removing, busy: true });
    existingLoanRegistrationService
      .removeAdjustment(draft.id, removing.adjustment.id)
      .then((res) => {
        notifySuccess(res.message);
        setRemoving(null);
        wizard.reload();
      })
      .catch((err: unknown) => {
        setRemoving(null);
        wizard.failed(err, [], "We couldn't remove the adjustment.");
      });
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (blocker !== null) {
      toast.error(blocker);
      return;
    }
    runConfirm(false);
  }

  function runConfirm(saveAnyway: boolean) {
    const identity = wizardIdentity(form);
    if (saveAnyway) confirmedDuplicate.current = identity;
    wizard.setDuplicate(null);
    confirmation.confirm(confirmBody(question.answer_required, answer, confirmationHolds(confirmedDuplicate.current, identity)));
  }

  /** "Save anyway": a step's save again with the confirmation, then on to the next step; Confirm & Save again with it. */
  function saveAnyway() {
    const ask = wizard.duplicate;
    if (!ask || wizard.saving || confirmation.busy) return;
    if (ask.origin === "confirm") {
      runConfirm(true);
      return;
    }
    const origin = ask.origin;
    wizard.saveStep(origin, { confirm_duplicate: true }).then((ok) => {
      const next = WIZARD_STEPS[WIZARD_STEPS.findIndex((s) => s.id === origin) + 1];
      if (ok && next && stepId === origin) stepperRef.current?.goTo(next.id);
    });
  }

  return (
    <form noValidate onSubmit={onSubmit} className={FIT_CLASSES.section}>
      {wizard.stale ? (
        <StaleDraftAlert
          message={wizard.stale.message}
          actionLabel={conflictAction(wizard.stale.kind).label}
          onReload={wizard.reloadStale}
        />
      ) : null}
      {wizard.duplicate ? (
        <Alert>
          <TriangleAlert aria-hidden="true" />
          <AlertDescription role="alert" className="space-y-2">
            <p>{wizard.duplicate.notice.message}</p>
            <Button type="button" variant="outline" size="sm" disabled={wizard.saving || confirmation.busy} onClick={saveAnyway}>
              Save anyway
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      {errors.step ? (
        <Alert variant="destructive">
          <TriangleAlert aria-hidden="true" />
          <AlertDescription role="alert">{errors.step}</AlertDescription>
        </Alert>
      ) : null}
      <FormStepper
        ref={stepperRef}
        steps={WIZARD_STEPS}
        initialStepId={stepId}
        passedSteps={passedStepIds(completed)}
        validateStep={(id) => stepGate(id, stepId, completed)}
        onAdvance={onAdvance}
        onStepChange={(id) => {
          const next = WIZARD_STEPS.find((s) => s.id === id)?.id ?? "review";
          setStepId(next);
          // Review reads the replay again, so its schedule is the one after
          // the latest reconciliation adjustments, never step 4's.
          if (next === "review") preview.retry();
          if (next === "details" || next === "review") nextNumber.refresh();
        }}
        backLabel="Previous"
        nextLabel="Continue"
        submitLabel="Confirm & Save"
        submittingLabel="Saving…"
        submitting={confirmation.busy}
        submitDisabled={blocker !== null}
        submitDescribedBy={blocker ? "review-blocker" : undefined}
        actions={
          <>
            <Button type="button" variant="outline" onClick={saveDraft} disabled={wizard.saving || confirmation.busy}>
              Save Draft
            </Button>
            {wizard.loose && wizard.loose !== errors.step ? (
              <p role="alert" className="text-sm text-destructive">
                {wizard.loose}
              </p>
            ) : null}
          </>
        }
      >
        <FormStep id="member">
          <MemberStep
            {...stepProps}
            member={member}
            onMemberChange={setMember}
            canSearchMembers={can("borrowers:view")}
            canAddMember={can("borrowers:create")}
          />
        </FormStep>
        <FormStep id="details">
          <DetailsStep
            {...stepProps}
            products={products}
            productsNote={canListProducts ? productsError : "Your role can't view loan products."}
            officer={officer}
            onOfficerChange={setOfficer}
            today={today}
            savedCoMakers={draft.co_makers ?? []}
            numberView={nextNumber.view}
          />
        </FormStep>
        <FormStep id="fees">
          <FeesStep
            {...stepProps}
            {...previewProps}
            newKey={newKey}
            catalogFees={draft.catalog_fees ?? []}
            detailsSaved={completed.includes("details")}
          />
        </FormStep>
        <FormStep id="schedule">
          <ScheduleStep {...stepProps} {...previewProps} notice={wizard.notice} />
        </FormStep>
        <FormStep id="payments">
          <PaymentsStep
            {...stepProps}
            {...previewProps}
            newKey={newKey}
            asOf={draft.steps.details?.as_of_date ?? ""}
            saving={wizard.saving}
            onSaveAndAllocate={() => {
              if (stepChanged("payments", form, draft)) wizard.saveStep("payments");
              else preview.retry();
            }}
          />
        </FormStep>
        <FormStep id="reconciliation">
          <ReconciliationStep
            {...stepProps}
            {...previewProps}
            registrationId={draft.id}
            memberId={draft.member?.id ?? null}
            adjustments={draft.adjustments}
            canReconcile={can("existing_loans:reconcile")}
            onAdjustmentsChanged={wizard.reload}
            onRemoveAdjustment={(adjustment) => setRemoving({ adjustment, busy: false })}
            onRefusedElsewhere={(err) => wizard.failed(err, [], "We couldn't save the adjustment.")}
          />
        </FormStep>
        <FormStep id="review">
          <ReviewStep
            {...previewProps}
            numberView={nextNumber.view}
            draft={draft}
            products={products}
            officerName={officer?.full_name ?? null}
            onEdit={(id) => stepperRef.current?.goTo(id)}
            answer={answer}
            onAnswer={(value) => {
              setAnswer(value);
              wizard.setErrors((e) => ({ ...e, in_opening_balances: "" }));
            }}
            answerError={errors.in_opening_balances || undefined}
            blocker={blocker}
          />
        </FormStep>
      </FormStepper>
      <ConfirmDeleteDialog
        open={removing !== null}
        title="Remove this adjustment?"
        description={removing ? `The ${removing.adjustment.label} adjustment goes, and the balances need comparing again.` : null}
        busy={removing?.busy ?? false}
        confirmLabel="Remove"
        onCancel={() => setRemoving(null)}
        onConfirm={removeAdjustment}
      />
    </form>
  );
}
