"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FormStep, FormStepper, type FormStepperHandle } from "@/components/common/form-stepper";
import { Button } from "@/components/ui/button";
import { usePermission } from "@/hooks";
import type { MemberOption } from "@/hooks/use-member-search";
import { getErrorMessage, validationErrors } from "@/lib/api-error";
import { todayISO } from "@/lib/format";
import { mintIdempotencyKey } from "@/lib/idempotency-key";
import { stepErrorsOf } from "@/lib/form-stepper";
import { notifySuccess, notifyValidation } from "@/lib/notify";
import { FIT_CLASSES } from "@/lib/page-fill";
import { existingLoanService } from "@/services/existing-loan.service";
import type { ExistingLoanCreated } from "@/types/existing-loan";
import type { LoanProduct } from "@/types/loan";
import { useLoanProducts } from "@/app/(app)/loans/reminders/_hooks/use-loan-products";
import { useExistingLoanPreview } from "../_hooks/use-existing-loan-preview";
import { useNextLoanNumber } from "../_hooks/use-next-loan-number";
import { confirmationHolds, confirmedBody, duplicateIdentity, duplicateRefusal, previewDuplicate, type DuplicateNotice as DuplicateAsk } from "../_lib/duplicate";
import { savedMessage } from "../_lib/next-number";
import { attemptAfterFailure, keyForSave, type SaveAttempt } from "../_lib/save-attempt";
import { saveGate, shownFieldErrors } from "../_lib/preview-state";
import {
  EXISTING_LOAN_STEPS,
  FIELD_LABELS,
  emptyExistingLoanForm,
  existingLoanRequest,
  firstMessages,
  missingFields,
  nextEntryForm,
  productDefaultFrequency,
  rateLabel,
  stepForErrors,
  type ExistingLoanForm,
} from "../_lib/existing-loan-form";
import { DuplicateNotice } from "./duplicate-notice";
import { BalancesStep } from "./balances-step";
import { MemberStep } from "./member-step";
import type { StepProps } from "./step-props";
import { TermsStep } from "./terms-step";

type SaveIntent = "open" | "another";

/**
 * The Add Existing Loan form: three steps on the shared stepper. The server's
 * preview is asked for once the review step first opens, and again whenever an
 * input changes. Both save buttons open only on a preview ready for exactly
 * the inputs on screen (`saveGate`). Save opens the new loan; "Save and add
 * another" starts the next entry.
 */
export function ExistingLoanEntry() {
  const router = useRouter();
  const { can } = usePermission();
  const canListProducts = can("loans:view");
  const { products, error: productsError } = useLoanProducts(canListProducts);
  const [today] = useState(todayISO);
  const [form, setForm] = useState<ExistingLoanForm>(() => emptyExistingLoanForm(today));
  const [member, setMember] = useState<MemberOption | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [stepId, setStepId] = useState(EXISTING_LOAN_STEPS[0].id);
  // Live once the review step has opened, so a preview's field messages stay
  // on the fields when staff go back to an earlier step to fix them.
  const [previewLive, setPreviewLive] = useState(false);
  const [saving, setSaving] = useState<SaveIntent | null>(null);
  const stepperRef = useRef<FormStepperHandle>(null);
  const nextNumber = useNextLoanNumber();
  // The last save's key and body, kept only while its outcome is unknown.
  const attemptRef = useRef<SaveAttempt | null>(null);
  // A save the server refused as a likely duplicate, waiting on "Save anyway".
  const [refusedDuplicate, setRefusedDuplicate] = useState<{ ask: DuplicateAsk; intent: SaveIntent; identity: string } | null>(null);
  // Set only by "Save anyway", for that member, release date and amount, and
  // kept for retries of the same entry, so a retry after a lost answer repeats
  // the confirmed body (and its key). Changing any of the three ends it.
  const confirmedRef = useRef<string | null>(null);

  const product = useMemo(
    () => products.find((p) => p.id === form.loan_product_id) ?? null,
    [products, form.loan_product_id],
  );
  const { view: preview, retry } = useExistingLoanPreview(previewLive ? existingLoanRequest(form) : null);
  const gate = saveGate(preview);
  const shownErrors = shownFieldErrors(errors, preview);
  const previewFieldErrors = preview.status === "error" ? preview.fieldErrors : null;

  // A preview refused in words un-ticks the steps holding its fields on the
  // rail, as a refused save does, without moving the step or the focus.
  useEffect(() => {
    if (previewFieldErrors) stepperRef.current?.markErrors(previewFieldErrors);
  }, [previewFieldErrors]);

  function onStepChange(id: string) {
    setStepId(id);
    if (id === "review") setPreviewLive(true);
  }
  const rateUnit = rateLabel(form.payment_frequency, preview.status === "ready" ? preview.preview : null);
  const missing = missingFields(form);
  const identity = duplicateIdentity(form);

  const setField: StepProps["setField"] = (field, value) => {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => (e[field] ? { ...e, [field]: "" } : e));
  };

  function onMemberChange(picked: MemberOption | null) {
    setMember(picked);
    setField("borrower_id", picked?.id ?? null);
  }

  function onProductChange(picked: LoanProduct | null) {
    setField("loan_product_id", picked?.id ?? null);
    if (picked) setField("payment_frequency", productDefaultFrequency(picked));
  }

  function validateStep(id: string) {
    const step = EXISTING_LOAN_STEPS.find((s) => s.id === id);
    return step ? stepErrorsOf(missing, step) : true;
  }

  function saved(created: ExistingLoanCreated, intent: SaveIntent) {
    attemptRef.current = null;
    confirmedRef.current = null;
    setRefusedDuplicate(null);
    // The number the server assigned, which may differ from the preview.
    const message = savedMessage(created.display_number, "added");
    const href = `/loans/${created.id}`;
    if (intent === "open") {
      notifySuccess(message);
      router.push(href);
      return;
    }
    notifySuccess(message, undefined, { label: "Open loan", onClick: () => router.push(href) });
    nextNumber.refresh();
    setForm((f) => nextEntryForm(f, today));
    setMember(null);
    setErrors({});
    setSaving(null);
    setPreviewLive(false);
    // Back to step 1 with focus on Member: the stepper opens the step holding
    // `borrower_id` and focuses that field, as it does for a missing field.
    stepperRef.current?.showErrors({ borrower_id: FIELD_LABELS.borrower_id });
  }

  function failed(err: unknown, intent: SaveIntent) {
    setSaving(null);
    attemptRef.current = attemptAfterFailure(attemptRef.current, err);
    // A refused or raced save may have moved the next number.
    nextNumber.refresh();
    const duplicate = duplicateRefusal(err);
    if (duplicate) {
      confirmedRef.current = null;
      setRefusedDuplicate({ ask: duplicate, intent, identity });
      return;
    }
    const fieldErrors = validationErrors(err);
    if (fieldErrors) {
      const messages = firstMessages(fieldErrors);
      setErrors(messages);
      if (stepForErrors(fieldErrors) !== null) stepperRef.current?.showErrors(fieldErrors);
      toast.error(Object.values(messages)[0] ?? getErrorMessage(err));
      return;
    }
    // 409 (a save that raced another) and 404 (a member or page out of reach) carry the server's words.
    toast.error(getErrorMessage(err, "We couldn't save the loan. Please try again."));
  }

  function save(intent: SaveIntent, confirmDuplicate = false) {
    if (saving || !gate.enabled) return;
    if (confirmDuplicate) confirmedRef.current = identity;
    setRefusedDuplicate(null);
    const keys = Object.keys(missing);
    if (keys.length > 0) {
      stepperRef.current?.showErrors(missing);
      notifyValidation(Object.values(missing));
      return;
    }
    const entry = existingLoanRequest(form);
    if (entry === null) return;
    const body = confirmationHolds(confirmedRef.current, identity) ? confirmedBody(entry) : entry;
    setSaving(intent);
    const attempt = keyForSave(attemptRef.current, body, () => mintIdempotencyKey());
    attemptRef.current = attempt;
    existingLoanService
      .create(body, attempt?.key ?? null)
      .then((created) => saved(created, intent))
      .catch((err: unknown) => failed(err, intent));
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save("open");
  }

  const shownRefusal = refusedDuplicate && refusedDuplicate.identity === identity ? refusedDuplicate : null;
  const previewNotice = preview.status === "ready" ? previewDuplicate(preview.preview) : null;
  const notice = shownRefusal?.ask ?? previewNotice;

  const productsNote = !canListProducts
    ? "Your role can't view loan products."
    : productsError;

  return (
    <form noValidate onSubmit={onSubmit} className={FIT_CLASSES.section}>
      <FormStepper
        ref={stepperRef}
        steps={EXISTING_LOAN_STEPS}
        validateStep={validateStep}
        onStepChange={onStepChange}
        submitLabel="Save"
        submittingLabel="Saving..."
        submitting={saving !== null}
        submitDisabled={!gate.enabled}
        submitDescribedBy={gate.reason ? "existing-save-reason" : undefined}
        actions={
          stepId === "review" ? (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={saving !== null || !gate.enabled}
                aria-describedby={gate.reason ? "existing-save-reason" : undefined}
                onClick={() => save("another")}
              >
                {saving === "another" ? "Saving..." : "Save and add another"}
              </Button>
              {notice ? (
                <DuplicateNotice
                  notice={notice}
                  busy={saving !== null}
                  onSaveAnyway={shownRefusal ? () => save(shownRefusal.intent, true) : undefined}
                />
              ) : null}
              {gate.reason ? (
                <p id="existing-save-reason" role="status" className="text-sm text-muted-foreground">
                  {gate.reason}
                </p>
              ) : null}
            </>
          ) : undefined
        }
      >
        <FormStep id="member">
          <MemberStep
            form={form}
            errors={shownErrors}
            setField={setField}
            member={member}
            onMemberChange={onMemberChange}
            canSearchMembers={can("borrowers:view")}
            products={products}
            productsNote={productsNote}
            onProductChange={onProductChange}
            numberView={nextNumber.view}
          />
        </FormStep>
        <FormStep id="terms">
          <TermsStep form={form} errors={shownErrors} setField={setField} product={product} rateUnit={rateUnit} today={today} />
        </FormStep>
        <FormStep id="review">
          <BalancesStep
            form={form}
            errors={shownErrors}
            setField={setField}
            today={today}
            preview={preview}
            onRetryPreview={retry}
          />
        </FormStep>
      </FormStepper>
    </form>
  );
}
