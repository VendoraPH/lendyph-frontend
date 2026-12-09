import { useEffect, useState } from "react";
import { existingLoanService } from "@/services/existing-loan.service";
import type { ExistingLoanRequest } from "@/types/existing-loan";
import {
  failedPreview,
  previewKey,
  previewView,
  type ExistingLoanPreviewOutcome,
  type ExistingLoanPreviewView,
} from "../_lib/preview-state";

/** Long enough to wait out typing, short enough to feel immediate. */
const DEBOUNCE_MS = 400;

/**
 * The server's preview (`POST /existing-loans/preview`) of the entry as it
 * stands, asked for once typing pauses. `request` null (the review step isn't
 * open, or a required field is blank) asks nothing. A request for inputs that
 * have since changed is cancelled, and a late answer ignored.
 */
export function useExistingLoanPreview(request: ExistingLoanRequest | null): {
  view: ExistingLoanPreviewView;
  retry: () => void;
} {
  const [outcome, setOutcome] = useState<ExistingLoanPreviewOutcome | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = previewKey(request);

  useEffect(() => {
    if (key === null) return;
    const body = JSON.parse(key) as ExistingLoanRequest;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      existingLoanService
        .preview(body, controller.signal)
        .then((preview) => {
          if (controller.signal.aborted) return;
          setOutcome({ key, attempt, view: { status: "ready", preview } });
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted) return;
          setOutcome({ key, attempt, view: failedPreview(err) });
        });
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key, attempt]);

  return { view: previewView(key, attempt, outcome), retry: () => setAttempt((n) => n + 1) };
}
