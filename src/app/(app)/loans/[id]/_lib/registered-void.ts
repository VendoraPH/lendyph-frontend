/**
 * Voiding a registered existing loan (backend Wave 2): the loan page's
 * existing `PATCH /loans/{id}/void`, offered on a registered loan that is
 * still being repaid. The server decides: a loan with Lendy activity (a
 * payment, an adjustment, a penalty or a restructure, a voided payment
 * included), one no longer being repaid, a void dated in a closed month, or a
 * collision (409) is refused in words, and the page shows those words.
 * Pure, so it runs under `tsx --test`.
 */
import { getErrorMessage } from "@/lib/api-error";

/** The statuses a registered loan can be voided from: still being repaid (Past Due reads from `ongoing`). */
const BEING_REPAID = new Set(["released", "ongoing"]);

/** Whether the loan page offers Void on a registered existing loan. */
export function offersRegisteredVoid(
  loan: { registration_source?: string | null; status: string },
  canVoid: boolean,
): boolean {
  return canVoid && loan.registration_source === "existing_loan" && BEING_REPAID.has(loan.status);
}

export const VOID_LOAN_FALLBACK = "We couldn't void the loan. Please try again.";

/** What a failed void says: the server's sentence (`errors.loan`, or a 409's message), else the fallback. */
export function voidLoanRefusal(err: unknown): string {
  return getErrorMessage(err, VOID_LOAN_FALLBACK);
}

/** The confirm before voiding a registered loan: what it undoes, and what it keeps. */
export function registeredVoidConfirm(displayNumber: string): { title: string; description: string } {
  return {
    title: `Void registered loan ${displayNumber}?`,
    description:
      "The loan reads Voided and its opening position is reversed in the books. Its registration charge stays on file with a reversal beside it. This can't be undone; register the loan again if it was entered by mistake.",
  };
}
