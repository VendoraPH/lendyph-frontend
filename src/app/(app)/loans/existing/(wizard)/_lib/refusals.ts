/**
 * Where a refusal goes, besides the step routing in `wizard-steps.ts`: a draft
 * another tab registered or discarded (409 on any draft write), and the
 * adjustment dialog's own fields against refusals about earlier steps (a Loan
 * No. taken since step 2, fees above a lowered principal). Pure, so it runs
 * under `tsx --test`.
 */
import { httpStatusOf } from "@/lib/api-error";
import type { RegistrationDraft } from "@/types/existing-loan-registration";
import { EXISTING_LOANS_HREF } from "./list-query";

/** 409 on a step save, discard or adjustment: the draft was registered or discarded meanwhile. */
export function isStaleDraft(err: unknown): boolean {
  return httpStatusOf(err) === 409;
}

export const STALE_DRAFT_FALLBACK =
  "This draft was registered or discarded while you were changing it. Reload it to see where it stands.";

/**
 * Where "Reload draft" goes: a registered draft opens its loan, a discarded one
 * goes back to the list; a draft still open stays (null).
 */
export function staleDraftDestination(draft: Pick<RegistrationDraft, "status" | "loan">): string | null {
  if (draft.status === "registered") return draft.loan ? `/loans/${draft.loan.id}` : EXISTING_LOANS_HREF;
  if (draft.status === "discarded") return EXISTING_LOANS_HREF;
  return null;
}

/** The adjustment dialog's own fields. */
export const ADJUSTMENT_FIELDS = ["component", "recorded", "reason", "document_id"] as const;

/**
 * Whether a refusal of an adjustment is about the dialog's own fields. When it
 * isn't (`external_loan_no`, `items`), the dialog closes and the wizard opens
 * the step it belongs to.
 */
export function adjustmentOwnsErrors(errors: Record<string, readonly string[]>): boolean {
  return Object.keys(errors).every((key) => (ADJUSTMENT_FIELDS as readonly string[]).includes(key));
}
