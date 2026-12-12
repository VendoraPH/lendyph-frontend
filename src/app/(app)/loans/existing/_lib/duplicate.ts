/**
 * A likely duplicate (LLMP-1 review): the same member already holds an existing
 * or imported loan released the same day for the same amount. The server
 * answers the save with a 422 whose `code` is `possible_duplicate`, and the
 * preview names it in `possible_duplicate`; staff may "Save anyway", which
 * resends the body with `confirm_duplicate: true`. Pure, so it runs under
 * `tsx --test`.
 */
import { httpStatusOf } from "@/lib/api-error";
import type { ExistingLoanPreview } from "@/types/existing-loan";

export const POSSIBLE_DUPLICATE_CODE = "possible_duplicate";

/** What the notice shows: the server's sentence, and the loan it matches when it names one. */
export interface DuplicateNotice {
  message: string;
  displayNumber: string | null;
}

export const DUPLICATE_FALLBACK =
  "This looks like a loan already on file: the same member, release date and amount. Check the list before saving it again.";

/**
 * The refusal behind a 422 `possible_duplicate`, or null for any other
 * failure. The message is the server's, in words (`errors.possible_duplicate`,
 * else the answer's own `message`).
 */
export function duplicateRefusal(err: unknown): DuplicateNotice | null {
  if (httpStatusOf(err) !== 422) return null;
  const data = (err as { response?: { data?: unknown } } | null)?.response?.data;
  if (typeof data !== "object" || data === null) return null;
  const body = data as { code?: unknown; message?: unknown; errors?: unknown; duplicate_of?: unknown };
  const listed = errorsMessage(body.errors);
  if (body.code !== POSSIBLE_DUPLICATE_CODE && listed === null) return null;
  const message = listed ?? (typeof body.message === "string" && body.message.trim() !== "" ? body.message : DUPLICATE_FALLBACK);
  return { message, displayNumber: displayNumberOf(body.duplicate_of) };
}

function errorsMessage(errors: unknown): string | null {
  if (typeof errors !== "object" || errors === null || !("possible_duplicate" in errors)) return null;
  const list = (errors as { possible_duplicate: unknown }).possible_duplicate;
  const first = Array.isArray(list) ? list.find((m): m is string => typeof m === "string" && m.trim() !== "") : undefined;
  return first ?? null;
}

function displayNumberOf(value: unknown): string | null {
  // Several matches may come as a list: the first is named, and the sentence says how many more.
  if (Array.isArray(value)) return displayNumberOf(value[0]);
  if (typeof value !== "object" || value === null || !("display_number" in value)) return null;
  const n = (value as { display_number: unknown }).display_number;
  return typeof n === "string" && n.trim() !== "" ? n : null;
}

/** The preview's own notice (`data.possible_duplicate`), or null when it names none. */
export function previewDuplicate(preview: Pick<ExistingLoanPreview, "possible_duplicate"> | null | undefined): DuplicateNotice | null {
  const dup = preview?.possible_duplicate;
  if (!dup) return null;
  const message = typeof dup.message === "string" && dup.message.trim() !== "" ? dup.message : DUPLICATE_FALLBACK;
  return { message, displayNumber: displayNumberOf(dup) };
}

/** The preview's warnings without the duplicate sentence, which the notice above Save shows instead. */
export function warningsWithoutDuplicate<T extends { field: string | null }>(warnings: readonly T[]): T[] {
  return warnings.filter((w) => w.field !== POSSIBLE_DUPLICATE_CODE);
}

/**
 * What a "Save anyway" confirmation is for: the member, release date and
 * amount the duplicate check compares. A confirmation holds only while these
 * are as they were when it was given; change any one and the server is asked
 * again. Compared as typed, so even a reformatted amount asks again.
 */
export function duplicateIdentity(entry: {
  borrower_id: number | null;
  date_released: string;
  principal_amount: string;
}): string {
  return JSON.stringify([entry.borrower_id, entry.date_released.trim(), entry.principal_amount.trim()]);
}

/** Whether a confirmation given for `confirmedFor` still holds for the entry as it stands. */
export function confirmationHolds(confirmedFor: string | null, current: string): boolean {
  return confirmedFor !== null && confirmedFor === current;
}

/** The body for "Save anyway": the same entry, confirmed. */
export function confirmedBody<T extends object>(body: T): T & { confirm_duplicate: true } {
  return { ...body, confirm_duplicate: true };
}
