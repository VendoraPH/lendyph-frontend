import { useEffect, useEffectEvent, useState } from "react";
import { getErrorMessage, validationErrors } from "@/lib/api-error";
import { isStaleDraft } from "../_lib/refusals";
import { existingLoanRegistrationService } from "@/services/existing-loan-registration.service";
import type { RegistrationPreview } from "@/types/existing-loan-registration";

export interface RegistrationPreviewView {
  /** The latest replay; it stays up while a newer one loads, so figures never blank. */
  preview: RegistrationPreview | null;
  loading: boolean;
  /** The server's refusal or failure, in words, for the latest ask. */
  error: string | null;
  retry: () => void;
}

interface Outcome {
  key: string;
  preview: RegistrationPreview | null;
  error: string | null;
}

/**
 * The replay (`POST …/preview`) of the draft as saved: asked for once the
 * Member and Original Details steps are saved, and again after every save
 * (`version`). Every figure the wizard shows comes from it. A superseded ask is
 * cancelled and its late answer ignored.
 *
 * A refusal about the draft itself (a Loan No. another loan took since step 2,
 * fees above a lowered principal, or a 409 for a draft registered or
 * discarded meanwhile) also goes to `onRefused`, which opens the step to fix.
 */
export function useRegistrationPreview(
  id: string,
  version: number,
  enabled: boolean,
  onRefused: (err: unknown) => void,
): RegistrationPreviewView {
  const [attempt, setAttempt] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [last, setLast] = useState<RegistrationPreview | null>(null);
  const key = enabled ? `${id}:${version}:${attempt}` : null;
  const refused = useEffectEvent((err: unknown) => {
    if (isStaleDraft(err) || validationErrors(err)) onRefused(err);
  });

  useEffect(() => {
    if (key === null) return;
    const controller = new AbortController();
    existingLoanRegistrationService
      .preview(id, controller.signal)
      .then((preview) => {
        if (controller.signal.aborted) return;
        setOutcome({ key, preview, error: null });
        setLast(preview);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setOutcome({ key, preview: null, error: getErrorMessage(err, "We couldn't work out the figures. Please try again.") });
        refused(err);
      });
    return () => controller.abort();
  }, [id, key]);

  const current = outcome !== null && outcome.key === key ? outcome : null;
  return {
    preview: enabled ? (current?.preview ?? last) : null,
    loading: key !== null && current === null,
    error: current?.error ?? null,
    retry: () => setAttempt((n) => n + 1),
  };
}
