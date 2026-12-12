/**
 * The Loan No. of an existing loan is the server's (`EXST-00012`): the forms
 * show a read-only preview from `GET /existing-loans/next-number` and never
 * send a loan number. The preview reserves nothing, so a loan saved by someone
 * else first takes it and the saved loan reads its own number. Pure, so it
 * runs under `tsx --test`.
 */

/** Under the read-only Loan No. field, whatever the preview says. */
export const NUMBER_HINT = "Assigned when the loan is saved.";

/** The Previous Loan No. field's label and hint (the client's own number, optional). */
export const PREVIOUS_NUMBER_LABEL = "Previous loan no. (from your records)";
/** The short form, where the field is named without its hint: Review, messages. */
export const PREVIOUS_NUMBER_SHORT = "Previous loan no.";

/** What a draft shows under Loan No. in the registrations list: the number comes when it is saved. */
export const DRAFT_NUMBER_TEXT = "Assigned on save";
export const PREVIOUS_NUMBER_HINT = "Optional. The loan's number in your own records.";

export type NextNumberView =
  | { status: "loading" }
  | { status: "ready"; number: string }
  | { status: "unavailable" };

export const NUMBER_LOADING: NextNumberView = { status: "loading" };

const MAX_NUMBER_LENGTH = 20;

/**
 * The number out of the endpoint's answer, whether it comes as `{ next }` or
 * wrapped as `{ data: { next } }`. Null when it isn't a usable number: the
 * form then shows its hint alone.
 */
export function readNextNumber(body: unknown): string | null {
  const flat = pickNext(body);
  if (flat !== null) return flat;
  if (typeof body === "object" && body !== null && "data" in body) return pickNext((body as { data: unknown }).data);
  return null;
}

function pickNext(value: unknown): string | null {
  if (typeof value !== "object" || value === null || !("next" in value)) return null;
  const next = (value as { next: unknown }).next;
  if (typeof next !== "string") return null;
  const trimmed = next.trim();
  return trimmed !== "" && trimmed.length <= MAX_NUMBER_LENGTH ? trimmed : null;
}

/** The view for a finished read: a number, or unavailable when the read failed or made no sense. */
export function viewFromRead(number: string | null): NextNumberView {
  return number === null ? { status: "unavailable" } : { status: "ready", number };
}

/** What the read-only field holds: the number, or nothing while there isn't one. */
export function numberFieldValue(view: NextNumberView): string {
  return view.status === "ready" ? view.number : "";
}

/** The empty field's placeholder: it says loading only while the first read is out. */
export function numberFieldPlaceholder(view: NextNumberView): string {
  return view.status === "loading" ? "Loading…" : "—";
}

/** The number as a review line shows it: the number, or the hint when there is none. */
export function numberForReview(view: NextNumberView): string {
  return view.status === "ready" ? view.number : NUMBER_HINT;
}

/** The success message: the number the server assigned, never the preview. */
export function savedMessage(displayNumber: string, verb: "added" | "registered"): string {
  return `Loan ${displayNumber} ${verb}`;
}
