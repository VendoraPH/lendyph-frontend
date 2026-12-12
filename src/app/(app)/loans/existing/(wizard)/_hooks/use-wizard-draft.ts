import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { getErrorMessage, validationErrors } from "@/lib/api-error";
import { notifyWarning } from "@/lib/notify";
import { duplicateIdentity, duplicateRefusal, type DuplicateNotice } from "../../_lib/duplicate";
import { existingLoanRegistrationService } from "@/services/existing-loan-registration.service";
import type { RegistrationDraft, RegistrationServerStep } from "@/types/existing-loan-registration";
import { errorsWithout, firstMessages, formAfterSave, formFromDraft, stepBody, withoutKeys, type WizardForm } from "../_lib/draft-form";
import {
  STALE_DRAFT_FALLBACK,
  conflictAction,
  conflictCode,
  conflictKind,
  isStaleDraft,
  staleDraftDestination,
  type ConflictKind,
} from "../_lib/refusals";
import { WIZARD_STEPS, looseMessages } from "../_lib/wizard-steps";

const fieldsOf = (step: RegistrationServerStep): readonly string[] => WIZARD_STEPS.find((s) => s.id === step)?.fields ?? [];

/** A likely duplicate the server refused, waiting on "Save anyway": from a step's save or from Confirm & Save. */
export interface DuplicateAsk {
  notice: DuplicateNotice;
  origin: RegistrationServerStep | "confirm";
  /** The member, release date and amount it was asked for (`duplicateIdentity`): it is dropped when any changes. */
  identity: string;
}

/** The wizard form's member, release date and amount, as the duplicate check compares them. */
export const wizardIdentity = (form: WizardForm): string =>
  duplicateIdentity({
    borrower_id: form.borrower_id,
    date_released: form.details.date_released,
    principal_amount: form.details.principal_amount,
  });

/**
 * The draft as the server holds it, the form as typed, and saving one step
 * (`PUT …/steps/{step}`). A save replaces the step's entries with the server's
 * and bumps `version`, so the preview asks again.
 *
 * Refusals: each 422 message goes on its field and to `onRefused` (which opens
 * its step); a message on no field (`step`, `idempotency_key`) is `loose`,
 * shown beside the step's buttons (`step` also reads as the wizard's banner).
 * A 409 keeps the server's sentence: "another registration was being saved"
 * is `loose` (save again); any other is `stale`, and `reloadStale` reads the
 * draft again, opening its loan or the list, or the step the conflict names
 * (fees changed: Fees; balances changed: Reconciliation) through `onReopen`.
 */
export function useWizardDraft(
  initial: RegistrationDraft,
  onRefused: (errors: Record<string, string[]>) => void,
  onReopen: (step: RegistrationServerStep) => void,
) {
  const router = useRouter();
  const [draft, setDraft] = useState(initial);
  const [form, setForm] = useState<WizardForm>(() => formFromDraft(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loose, setLoose] = useState<string | null>(null);
  const [stale, setStale] = useState<{ message: string; kind: ConflictKind } | null>(null);
  const [version, setVersion] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [duplicate, setDuplicate] = useState<DuplicateAsk | null>(null);

  function update(change: (form: WizardForm) => WizardForm, ...fields: string[]) {
    setForm(change);
    // A change to the member, release date or amount withdraws the question.
    setDuplicate((d) => (d && d.identity !== wizardIdentity(change(form)) ? null : d));
    if (fields.length > 0) setErrors((e) => withoutKeys(e, fields));
  }

  /** A 422's messages: each on its field, the rest beside the buttons; then its step opens. */
  function applyRefusal(fieldErrors: Record<string, string[]>, clearFields: readonly string[] = []) {
    const messages = firstMessages(fieldErrors);
    setErrors((e) => ({ ...errorsWithout(e, clearFields), ...messages }));
    setLoose(looseMessages(fieldErrors)[0] ?? null);
    onRefused(fieldErrors);
  }

  /** Any failed draft write: stale (409), refused in words (422), or failed. */
  function failed(err: unknown, clearFields: readonly string[] = [], fallback = "We couldn't save this step. Please try again.") {
    if (isStaleDraft(err)) {
      const message = getErrorMessage(err, STALE_DRAFT_FALLBACK);
      const kind = conflictKind(conflictCode(err));
      if (kind === "busy") {
        setLoose(message);
        toast.error(message);
      } else {
        setStale({ message, kind });
      }
      return;
    }
    const fieldErrors = validationErrors(err);
    if (fieldErrors) {
      applyRefusal(fieldErrors, clearFields);
      toast.error(looseMessages(fieldErrors)[0] ?? Object.values(firstMessages(fieldErrors))[0] ?? getErrorMessage(err));
      return;
    }
    toast.error(getErrorMessage(err, fallback));
  }

  /** `extra` rides on the step's body: `{ confirm_duplicate: true }` for "Save anyway". */
  function saveStep(step: RegistrationServerStep, extra?: { confirm_duplicate: true }): Promise<boolean> {
    setSaving(true);
    setDuplicate(null);
    return existingLoanRegistrationService
      .saveStep(draft.id, step, { ...stepBody(step, form), ...extra })
      .then(
        (res) => {
          setDraft(res.data);
          setForm((f) => formAfterSave(f, step, res.data));
          // The step's own messages go, and "Fill in the Member step first." once a step saves.
          setErrors((e) => errorsWithout(e, [...fieldsOf(step), "step"]));
          setLoose(null);
          const remade = res.notices.find((n) => n.code === "schedule_changed");
          if (remade) {
            setNotice(remade.message);
            notifyWarning(remade.message);
          } else if (step === "schedule") {
            setNotice(null);
          }
          setVersion((v) => v + 1);
          return true;
        },
        (err: unknown) => {
          const refused = duplicateRefusal(err);
          if (refused) setDuplicate({ notice: refused, origin: step, identity: wizardIdentity(form) });
          else failed(err, fieldsOf(step));
          return false;
        },
      )
      .finally(() => setSaving(false));
  }

  /** Reads the draft again (after an adjustment changes), and the preview with it. */
  function reload() {
    existingLoanRegistrationService.show(draft.id).then(
      (fresh) => {
        setDraft(fresh);
        setVersion((v) => v + 1);
      },
      (err: unknown) => toast.error(getErrorMessage(err, "We couldn't read the draft again. Please reload the page.")),
    );
  }

  /**
   * The conflict alert's button after a 409: a registered or voided draft
   * opens its loan, a discarded one the list; a draft still open is read
   * again (its catalog fees and figures with it) and opens the step the
   * conflict names.
   */
  function reloadStale() {
    const reopen = stale ? conflictAction(stale.kind).step : null;
    existingLoanRegistrationService.show(draft.id).then(
      (fresh) => {
        const away = staleDraftDestination(fresh);
        if (away !== null) {
          router.push(away);
          return;
        }
        setDraft(fresh);
        setForm(formFromDraft(fresh));
        setErrors({});
        setLoose(null);
        setStale(null);
        setVersion((v) => v + 1);
        if (reopen !== null) onReopen(reopen);
      },
      (err: unknown) => toast.error(getErrorMessage(err, "We couldn't read the draft again. Please reload the page.")),
    );
  }

  return {
    draft,
    form,
    errors,
    setErrors,
    loose,
    setLoose,
    stale,
    update,
    saveStep,
    saving,
    duplicate,
    setDuplicate,
    version,
    notice,
    reload,
    reloadStale,
    applyRefusal,
    failed,
  };
}
