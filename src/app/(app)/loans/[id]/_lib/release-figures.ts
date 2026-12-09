// The Release dialog's insurance: what the cashier typed, as the release
// preview is asked about it and as the release sends it. Every peso figure the
// dialog shows for it — premium, amount collected, remaining balance, the
// deductions and net after insurance — is the server's
// (`GET /loans/{id}/release-preview` with these params); nothing here works
// one out. Dependency-free, so it runs under `tsx --test`.

import { knownPaymentMethodName, type RecordPaymentMethod } from "@/constants/payment-methods";
import { getErrorMessage, validationErrors } from "@/lib/api-error";
import { formatCurrencyExact } from "@/lib/format";
import { paymentMethodFields, type PaymentReferenceSubject } from "@/lib/payment-reference";
import type { ReleaseLoanPayload, ReleasePreviewInsuranceQuery } from "@/services/loan.service";
import type {
  InsuranceInDeductions,
  Loan,
  LoanReleasePreview,
  LoanReleaseRestructure,
} from "@/types/loan";
import type { InsurancePremiumValue } from "../_components/insurance-premium.types";

/** A typed amount as a number of pesos, or null when nothing usable is typed. */
function typedAmount(raw: string): number | null {
  const n = Number(raw);
  return raw.trim() !== "" && Number.isFinite(n) ? n : null;
}

/** An input amount rounded to the centavo, the precision the server accepts. */
function toCentavo(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * The insurance the cashier typed, as release-preview query params, or null
 * when there is none to ask about (no percentage, or 0%): the server then
 * charges no premium.
 *
 * The percentage goes as typed (the field allows two places); the server
 * refuses one above 100. A partial payment with nothing typed yet is 0
 * collected now, which the release has always accepted. The partial amount is
 * rounded to the centavo as an input; the server checks it against its own
 * premium.
 */
export function releaseInsuranceQuery(value: InsurancePremiumValue): ReleasePreviewInsuranceQuery | null {
  const percentage = typedAmount(value.percentage);
  if (percentage === null || percentage <= 0) return null;
  if (value.paymentType === "full") {
    return { insurance_premium_percentage: percentage, insurance_payment_type: "full" };
  }
  const partial = typedAmount(value.partialAmount);
  return {
    insurance_premium_percentage: percentage,
    insurance_payment_type: "partial",
    insurance_partial_amount: partial !== null && partial > 0 ? toCentavo(partial) : 0,
  };
}

/** The release preview as the dialog holds it: being read, refused, or in. */
export type ReleasePreviewRead =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "loaded"; preview: Pick<LoanReleasePreview, "insurance_in_deductions"> };

/**
 * What the Release dialog's insurance section is, from the release preview.
 * - `in_deductions`: the deductions already hold the release's premium
 *   (`insurance_in_deductions`), so the section is one read-only line and
 *   nothing is typed or sent for insurance.
 * - `typed`: no premium in the deductions; the cashier may type one, as before.
 * - `reading` / `unavailable`: the preview isn't in yet, or was refused, so
 *   which of the two applies isn't known and nothing is asked.
 */
export type ReleaseInsuranceMode =
  | { kind: "reading" }
  | { kind: "unavailable" }
  | { kind: "typed" }
  | { kind: "in_deductions"; line: string };

/**
 * The read-only line for a premium already in the deductions, with the
 * server's amount and name: "₱750.00 · Insurance Premium, from Fees settings,
 * collected in full at release".
 */
export function insuranceInDeductionsLine(item: InsuranceInDeductions): string {
  const source = item.fee_id != null ? "from Fees settings" : "from the application";
  return `${formatCurrencyExact(item.amount)} · ${item.name}, ${source}, collected in full at release`;
}

export function releaseInsuranceMode(read: ReleasePreviewRead): ReleaseInsuranceMode {
  if (read.status === "loading") return { kind: "reading" };
  if (read.status === "failed") return { kind: "unavailable" };
  const item = read.preview.insurance_in_deductions;
  return item ? { kind: "in_deductions", line: insuranceInDeductionsLine(item) } : { kind: "typed" };
}

/**
 * The insurance to ask about and send: what was typed, only while the section
 * takes typing. With the premium in the deductions nothing is sent, so the
 * release never carries a second premium.
 */
export function releaseInsuranceQueryFor(
  mode: ReleaseInsuranceMode,
  value: InsurancePremiumValue,
): ReleasePreviewInsuranceQuery | null {
  return mode.kind === "typed" ? releaseInsuranceQuery(value) : null;
}

/**
 * The fee list's word on insurance: where the premium is, once the preview
 * says. Nothing while it is still being read.
 */
export function deductionsInsuranceNote(read: ReleasePreviewRead): string | null {
  if (read.status !== "loaded") return null;
  return read.preview.insurance_in_deductions
    ? "The insurance premium is one of these fees, collected in full at release."
    : "Insurance is shown separately below.";
}

/**
 * The server's sentence when the release refuses the typed percentage (422 on
 * `insurance_premium_percentage`, for instance because the deductions already
 * hold a premium), shown on that field. Null for any other answer.
 */
export function insurancePercentageRefusal(err: unknown): string | null {
  const message = validationErrors(err)?.insurance_premium_percentage?.[0];
  return typeof message === "string" && message.trim() !== "" ? message : null;
}

/** The insurance fields of `PATCH /loans/{id}/release`. */
export type ReleaseInsurancePayload = Omit<ReleaseLoanPayload, "fee_fingerprint" | "method" | "reference_number">;

/**
 * The insurance the release sends: the inputs that were previewed, plus the
 * server's own premium and remaining balance from that preview. The server
 * works the premium out again and refuses (422) one that differs by a
 * centavo, so the figure sent is always the one the cashier was shown. With
 * no insurance, nothing is sent.
 */
export function releaseInsurancePayload(
  query: ReleasePreviewInsuranceQuery | null,
  insurance: LoanReleasePreview["insurance"],
): ReleaseInsurancePayload {
  if (query === null || !insurance) return {};
  return {
    ...query,
    insurance_premium_amount: Number(insurance.premium_amount),
    insurance_remaining_balance: Number(insurance.remaining_balance),
  };
}

/**
 * The partial amount field after it loses focus: cleared when nothing usable
 * is typed, rounded to the centavo, and capped at the server's premium once
 * that is known. An input tidy, not a figure: what is collected and what is
 * left are still the server's.
 */
export function partialAmountOnBlur(raw: string, premiumAmount: string | null | undefined): string {
  const n = typedAmount(raw);
  if (n === null || n <= 0) return "";
  const premium = premiumAmount == null ? null : Number(premiumAmount);
  const capped = premium !== null && Number.isFinite(premium) ? Math.min(premium, n) : n;
  return String(toCentavo(capped));
}

/**
 * The partial amount typed is above the server's premium for this
 * percentage. A comparison only, to say so beside the field; the server
 * refuses such an amount (422) and the field caps it on blur.
 */
export function partialExceedsPremium(raw: string, premiumAmount: string | null | undefined): boolean {
  const n = typedAmount(raw);
  if (n === null || premiumAmount == null) return false;
  const premium = Number(premiumAmount);
  return Number.isFinite(premium) && n > premium;
}

/**
 * Where the insurance preview stands for what is typed now.
 * - `idle`: no insurance to ask about (`releaseInsuranceQuery` gave null).
 * - `loading`: waiting for the answer to exactly these inputs.
 * - `ready`: the server's release preview with this insurance applied.
 * - `error`: the server refused these inputs or could not be reached; no
 *   figures are shown and the release cannot be confirmed.
 */
export type ReleaseInsuranceView =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; preview: LoanReleasePreview }
  | { status: "error"; message: string; refusedPercentage?: string };

/** How one insurance preview request ended, keyed by the query and attempt. */
export interface ReleaseInsuranceOutcome {
  key: string;
  attempt: number;
  view: Extract<ReleaseInsuranceView, { status: "ready" | "error" }>;
}

/** One loan's query as a comparable key: equal loan and query, equal keys. */
export function releaseInsuranceKey(
  loanId: number,
  query: ReleasePreviewInsuranceQuery | null,
): string | null {
  return query ? JSON.stringify([loanId, query]) : null;
}

/**
 * The view for what is typed now. An answer for any other query or attempt is
 * stale, so the dialog shows loading rather than figures for an insurance it
 * no longer has.
 */
export function releaseInsuranceView(
  key: string | null,
  attempt: number,
  outcome: ReleaseInsuranceOutcome | null,
): ReleaseInsuranceView {
  if (key === null) return { status: "idle" };
  if (!outcome || outcome.key !== key || outcome.attempt !== attempt) return { status: "loading" };
  return outcome.view;
}

/**
 * The server answer Confirm Release would stand on.
 * - `ready`: every figure on screen comes from `answer`, and its
 *   `fee_fingerprint` is the one the fee list above was read with.
 * - `waiting`: an answer for what is typed now is not in yet, or was refused.
 * - `stale`: the insurance answer was read against other fees than the fee
 *   list on screen (the fees changed between the two reads). Both are read
 *   again; until they agree nothing may be confirmed.
 * - `no_premium`: insurance is typed but the answer carries no premium, so
 *   there would be nothing to send for it.
 */
export type ReleaseConfirmView =
  | { status: "ready"; answer: LoanReleasePreview }
  | { status: "waiting" }
  | { status: "stale" }
  | { status: "no_premium" };

/**
 * Which server answer the release would be confirmed against. With no
 * insurance it is the release preview itself. With insurance it is the
 * preview asked about that insurance, and only while it was read against the
 * same fees (`fee_fingerprint`) as the release preview whose fee list is on
 * screen: confirming otherwise would send a fingerprint the server refuses
 * (409), or quote a net that disagrees with the fees listed above it.
 */
export function releaseConfirmView(
  base: LoanReleasePreview | null,
  query: ReleasePreviewInsuranceQuery | null,
  insurance: ReleaseInsuranceView,
): ReleaseConfirmView {
  if (base === null) return { status: "waiting" };
  if (query === null) return { status: "ready", answer: base };
  if (insurance.status !== "ready") return { status: "waiting" };
  const answer = insurance.preview;
  if (answer.fee_fingerprint !== base.fee_fingerprint) return { status: "stale" };
  if (!answer.insurance) return { status: "no_premium" };
  return { status: "ready", answer };
}

/**
 * What to do about a `stale` confirm view, given the mismatched pair of
 * fingerprints already re-read in this dialog (null for none).
 *
 * Which preview is out of date cannot be told, so both are read again — once
 * per pair. `pair` is the mismatch as a key (null unless the view is stale);
 * `reread` says to read both again now; `stuck` says the same pair survived a
 * re-read, so it is left to the cashier's Try again rather than asked about
 * forever.
 */
export function staleReread(
  view: ReleaseConfirmView,
  base: LoanReleasePreview | null,
  insurance: ReleaseInsuranceView,
  lastReread: string | null,
): { pair: string | null; reread: boolean; stuck: boolean } {
  const pair =
    view.status === "stale" && base !== null && insurance.status === "ready"
      ? `${base.fee_fingerprint}|${insurance.preview.fee_fingerprint}`
      : null;
  return {
    pair,
    reread: pair !== null && pair !== lastReread,
    stuck: pair !== null && pair === lastReread,
  };
}

/** Why an insurance preview failed, in the server's words where it gave any. */
export function releaseInsuranceFailureMessage(err: unknown): string {
  return getErrorMessage(err, "We couldn't work out the insurance. Please try again.");
}

/**
 * The insurance preview's error for a refused request. A 422 on
 * `insurance_premium_percentage` for a percentage the field takes (above 0,
 * at most 100) means the release takes no typed premium for this loan, for
 * instance because its deductions now hold one (a Settings fee added while
 * the dialog was open). That sentence also goes in `refusedPercentage`, so
 * the dialog keeps it and reads the release preview again without the
 * percentage (`percentageRefusalReread`). Above 100 is the field's own cap,
 * which leaving the field applies.
 */
export function releaseInsuranceFailure(
  err: unknown,
  query: ReleasePreviewInsuranceQuery,
): Extract<ReleaseInsuranceView, { status: "error" }> {
  const message = releaseInsuranceFailureMessage(err);
  const refused = insurancePercentageRefusal(err);
  const percentage = query.insurance_premium_percentage;
  return refused !== null && percentage > 0 && percentage <= 100
    ? { status: "error", message, refusedPercentage: refused }
    : { status: "error", message };
}

/**
 * Whether to read the release preview again without the typed percentage,
 * after the insurance preview for `query` was refused on it
 * (`refusedPercentage`). The new answer turns the section into the read-only
 * premium line, with the server's new fees and net, and `message` is kept on
 * it. Once per query (`rereadFor`, the last one read again for): a refusal
 * that outlives the re-read stays on screen instead of being asked about
 * again and again.
 */
export function percentageRefusalReread(
  insurance: ReleaseInsuranceView,
  query: ReleasePreviewInsuranceQuery | null,
  rereadFor: string | null,
): { reread: false } | { reread: true; key: string; message: string } {
  if (query === null || insurance.status !== "error" || !insurance.refusedPercentage) return { reread: false };
  const key = JSON.stringify(query);
  return key === rereadFor ? { reread: false } : { reread: true, key, message: insurance.refusedPercentage };
}

/**
 * What Confirm Release sends: the insurance previewed, the fingerprint of the
 * fees quoted (a 409 if they changed since), and how the proceeds are paid out
 * with its reference (required unless cash; the dialog says so first).
 */
export function releaseRequest(
  query: ReleasePreviewInsuranceQuery | null,
  answer: LoanReleasePreview,
  method: RecordPaymentMethod,
  reference: string,
): ReleaseLoanPayload {
  return {
    ...releaseInsurancePayload(query, answer.insurance),
    fee_fingerprint: answer.fee_fingerprint,
    ...paymentMethodFields(method, reference),
  };
}

/** One line of the restructure block: the server's figure, or null for a dash. */
export interface RestructureReleaseRow {
  label: string;
  amount: string | number | null;
}

const RESTRUCTURE_ROWS: readonly { key: keyof LoanReleaseRestructure; label: string }[] = [
  { key: "carried_principal", label: "Carried from the old loan" },
  { key: "capitalised_interest", label: "Capitalised interest" },
  { key: "capitalised_penalty", label: "Capitalised penalty" },
  { key: "written_off_principal", label: "Principal written off" },
  { key: "collected_now", label: "Collected from the member now" },
  { key: "paid_out", label: "Paid out" },
];

/**
 * What a restructure's Release dialog shows in place of Net Proceeds: the
 * server's `restructure` block, line by line. A figure it didn't send is null
 * (shown as a dash); nothing is worked out here.
 */
export function restructureReleaseRows(
  block: LoanReleaseRestructure | null | undefined,
): RestructureReleaseRow[] {
  return RESTRUCTURE_ROWS.map(({ key, label }) => {
    const value: unknown = block?.[key];
    return { label, amount: typeof value === "string" || typeof value === "number" ? value : null };
  });
}

const NOT_RECORDED = "Not recorded";

/**
 * How a released loan's proceeds were paid out, in words. Loans released
 * before the method was stored read "Not recorded"; a cash release with no
 * reference shows a dash; a stored key the screen doesn't know reads "Other".
 */
export function releaseMethodDetails(
  loan: Pick<Loan, "release_method" | "release_reference">,
): { method: string; reference: string } {
  const stored = loan.release_method;
  if (stored == null || stored === "") return { method: NOT_RECORDED, reference: NOT_RECORDED };
  const reference = loan.release_reference?.trim();
  return { method: knownPaymentMethodName(stored) ?? "Other", reference: reference ? reference : "—" };
}

/**
 * What the Release dialog shows for this loan. A restructure pays nothing
 * out: its method is how the deductions were collected from the member, and
 * the server's `restructure` block (dashes until it answers) stands in for
 * Net Proceeds. Any other loan shows Net Proceeds and asks how the proceeds
 * are paid out.
 */
export function releaseDialogView(
  isRestructure: boolean | undefined,
  answer: LoanReleasePreview | null,
): {
  restructureRows: RestructureReleaseRow[] | null;
  methodLabel: string;
  referenceSubject: PaymentReferenceSubject;
} {
  if (isRestructure === true) {
    return {
      restructureRows: restructureReleaseRows(answer?.restructure ?? null),
      methodLabel: "Collection Method",
      referenceSubject: "restructure_collection",
    };
  }
  return { restructureRows: null, methodLabel: "Release Method", referenceSubject: "release" };
}
