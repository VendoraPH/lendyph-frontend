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

/**
 * What a 409 asks of the user, read from its `code` (every wizard 409 answers
 * `{message, code}`; `RegistrationRegistrar::conflict()`). The message is
 * still what the user reads.
 * - `busy` (`registration_busy`): another registration was being saved at
 *   that moment; nothing is wrong with this draft, so the user saves again;
 * - `fees` (`registration_fees_changed`): the fees deducted from proceeds
 *   changed since the balances were compared; re-read and check the Fees step;
 * - `balances` (`registration_balances_changed`): the balances changed since
 *   they were compared; re-read and compare them again on Reconciliation;
 * - `stale`: every other code (already registered, Loan No. taken, changed
 *   while saving, member changed, no longer a draft) or none: reload the draft
 *   to see where it stands.
 */
export type ConflictKind = "busy" | "fees" | "balances" | "stale";

const CONFLICT_KINDS: Record<string, ConflictKind> = {
  registration_busy: "busy",
  registration_fees_changed: "fees",
  registration_balances_changed: "balances",
};

/** The `code` of a 409's body, or null when it sent none. */
export function conflictCode(err: unknown): string | null {
  const code = (err as { response?: { data?: { code?: unknown } } } | null)?.response?.data?.code;
  return typeof code === "string" && code !== "" ? code : null;
}

export function conflictKind(code: string | null): ConflictKind {
  return (code !== null && CONFLICT_KINDS[code]) || "stale";
}

/** The conflict alert's button, and the step it opens once the draft is read again (null: where it stands). */
export function conflictAction(kind: ConflictKind): { label: string; step: "fees" | "reconciliation" | null } {
  if (kind === "fees") return { label: "Re-read the fees", step: "fees" };
  if (kind === "balances") return { label: "Re-read the balances", step: "reconciliation" };
  return { label: "Reload draft", step: null };
}

export const STALE_DRAFT_FALLBACK =
  "This draft was registered or discarded while you were changing it. Reload it to see where it stands.";

/**
 * Where "Reload draft" goes: a registered draft opens its loan, a discarded one
 * goes back to the list; a draft still open stays (null).
 */
export function staleDraftDestination(draft: Pick<RegistrationDraft, "status" | "loan">): string | null {
  if (draft.status === "registered" || draft.status === "voided") return draft.loan ? `/loans/${draft.loan.id}` : EXISTING_LOANS_HREF;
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
