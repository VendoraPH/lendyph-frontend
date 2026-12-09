import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { getErrorMessage, validationErrors } from "@/lib/api-error";
import { notifyWarning } from "@/lib/notify";
import { existingLoanRegistrationService } from "@/services/existing-loan-registration.service";
import type { RegistrationDraft, RegistrationServerStep } from "@/types/existing-loan-registration";
import { errorsWithout, firstMessages, formAfterSave, formFromDraft, stepBody, withoutKeys, type WizardForm } from "../_lib/draft-form";
import { STALE_DRAFT_FALLBACK, isStaleDraft, staleDraftDestination } from "../_lib/refusals";
import { WIZARD_STEPS, looseMessages } from "../_lib/wizard-steps";

const fieldsOf = (step: RegistrationServerStep): readonly string[] => WIZARD_STEPS.find((s) => s.id === step)?.fields ?? [];

/**
 * The draft as the server holds it, the form as typed, and saving one step
 * (`PUT …/steps/{step}`). A save replaces the step's entries with the server's
 * and bumps `version`, so the preview asks again.
 *
 * Refusals: each 422 message goes on its field and to `onRefused` (which opens
 * its step); a message on no field (`step`, `idempotency_key`) is `loose`,
 * shown beside the step's buttons. A 409 on a draft write means the draft was
 * registered or discarded meanwhile: `stale` holds the server's sentence and
 * `reloadStale` reads the draft again, opening its loan or the list.
 */
export function useWizardDraft(initial: RegistrationDraft, onRefused: (errors: Record<string, string[]>) => void) {
  const router = useRouter();
  const [draft, setDraft] = useState(initial);
  const [form, setForm] = useState<WizardForm>(() => formFromDraft(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loose, setLoose] = useState<string | null>(null);
  const [stale, setStale] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function update(change: (form: WizardForm) => WizardForm, ...fields: string[]) {
    setForm(change);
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
      setStale(getErrorMessage(err, STALE_DRAFT_FALLBACK));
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

  function saveStep(step: RegistrationServerStep): Promise<boolean> {
    setSaving(true);
    return existingLoanRegistrationService
      .saveStep(draft.id, step, stepBody(step, form))
      .then(
        (res) => {
          setDraft(res.data);
          setForm((f) => formAfterSave(f, step, res.data));
          setErrors((e) => errorsWithout(e, fieldsOf(step)));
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
          failed(err, fieldsOf(step));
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

  /** "Reload draft" after a 409: a registered draft opens its loan, a discarded one the list. */
  function reloadStale() {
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
    version,
    notice,
    reload,
    reloadStale,
    applyRefusal,
    failed,
  };
}
