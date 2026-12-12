/**
 * Confirm & Save (plan §5, step 7): one `Idempotency-Key` per attempt, sent
 * with every try of that attempt, so a second click or a retry after a lost
 * answer gets the first save back instead of a second loan. The save-once lock
 * (`@/lib/submit-phase`) keeps the button busy until the loan page opens; a
 * refusal (409 or 422) frees it and the next attempt takes a new key. Pure, so
 * it runs under `tsx --test`.
 */
import { keepKeyAfterFailure } from "@/hooks/use-submit-guard";
import type { OpeningBalancesQuestion } from "@/types/existing-loan-registration";

/** This attempt's key: the one a lost answer left, else a fresh one (null when no CSPRNG exists). */
export function keyForAttempt(current: string | null, mint: () => string | null): string | null {
  return current ?? mint();
}

/**
 * The key after a failed try. Kept when the server may have saved anyway (no
 * answer, or a 5xx), so the retry replays it; dropped on a refusal, which
 * saved nothing.
 */
export function keyAfterFailure(key: string | null, err: unknown): string | null {
  return keepKeyAfterFailure(err) ? key : null;
}

/**
 * The "already in the opening balances" answer before the user picks one:
 * asked only once opening balances are finalised, and Yes when the loan was
 * released on or before their date (plan §3.5). Dates are `Y-m-d`.
 */
export function defaultOpeningAnswer(question: OpeningBalancesQuestion, dateReleased: string | null | undefined): boolean | null {
  if (!question.answer_required) return null;
  if (question.as_of && dateReleased && dateReleased <= question.as_of) return true;
  return null;
}

export const OPENING_ANSWER_MISSING = "Answer whether this loan's balance is already in the opening balances.";

/** Why Confirm & Save can't go yet, in words; null when it can. */
export function confirmBlocker({
  canRegister,
  reconciled,
  answerRequired,
  answer,
}: {
  canRegister: boolean;
  reconciled: boolean;
  answerRequired: boolean;
  answer: boolean | null;
}): string | null {
  if (!canRegister) return "Registering an existing loan also needs the permissions to create loans and to view members.";
  if (!reconciled) return "Compare the balances on the Reconciliation step first.";
  if (answerRequired && answer === null) return OPENING_ANSWER_MISSING;
  return null;
}

/** The confirm body: the answer only where it's asked. */
export function confirmBody(
  answerRequired: boolean,
  answer: boolean | null,
  confirmDuplicate = false,
): { in_opening_balances?: boolean; confirm_duplicate?: true } {
  const body: { in_opening_balances?: boolean; confirm_duplicate?: true } = answerRequired && answer !== null ? { in_opening_balances: answer } : {};
  return confirmDuplicate ? { ...body, confirm_duplicate: true } : body;
}

/** The server's fee reads ₱0.00 (a 2-decimal string), compared as text: the browser does no money arithmetic. */
const NO_CHARGE = /^0*(?:\.0*)?$/;

/**
 * Step 7's disclosure. The fee is the server's `registration_fee`; at ₱0.00
 * the site charges nothing for a registration (plan §4).
 */
export function chargeDisclosure(fee: string, peso: (value: string) => string): string {
  if (NO_CHARGE.test(fee.trim())) return "No registration charge applies to this site.";
  return `This creates an active loan record and one ${peso(fee)} billable registration event. No money is released.`;
}
