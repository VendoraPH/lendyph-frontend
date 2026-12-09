import type { Loan, PaginatedResponse } from "@/types";
import type { LoanSummary } from "@/types/loan";
import { penaltyMonthsNote, type PenaltyMonthsRow } from "@/lib/penalty-months";
import { daysFromToday } from "@/lib/format";
import { rateWithPeriod, readRateFrequency, type RateFrequency } from "@/lib/loan-terms";
import { currencyOrDash, toNumber } from "@/lib/report-format";
import { interestMethodLabel } from "@/app/(app)/loans/new/_lib/loan-preview";
import { dueAmountCell, readAmountDueNow, type AmountDueNow } from "@/lib/payment-figures";
import { isRecoveryPayment } from "@/lib/recovery-payment";
import { loanNumberLabel } from "@/lib/loan-number";

/**
 * The `status` this screen sends: loans that can take a payment.
 *
 * `collectible` is a virtual status the API expands server-side in
 * `Loan::scopeForStatus()`: today released, ongoing and defaulted, since a
 * defaulted loan takes recovery payments. The set of statuses that counts is
 * defined once, on the server, and this screen holds no opinion about it. It
 * used to hold one — a private four-entry set including `current` and
 * `past_due`, neither of which is a member of the `loans.status` enum, so
 * neither ever matched a row.
 *
 * Do NOT replace this with the expansion. Spelling the statuses out here would
 * work today and would be a copy that goes stale the day the set changes — it
 * has already changed twice (`active`, then `collectible`).
 */
export const COLLECTIBLE_STATUS = "collectible";

/**
 * GET /loans `view=summary`: rows without schedules. Draining full rows cost
 * 32 MB raw at 2,000 loans; a loan's full data loads only when it is selected.
 */
export const LOAN_SUMMARY_VIEW = "summary";

/**
 * GET /loans `sort=next_due`: the earliest unpaid due date first, loans with no
 * due date last, so overdue loans lead the queue. `dir` is spelled out because
 * the API's default direction is `desc`.
 */
export const ACTIVE_LOANS_SORT = { sort: "next_due", dir: "asc" } as const;

/** Rows per page, until the cashier picks another size. */
export const ACTIVE_LOANS_PER_PAGE = 25;

/** The page sizes on offer. The API clamps `per_page` to 100. */
export const ACTIVE_LOANS_PER_PAGE_OPTIONS = [25, 50, 100] as const;

/** How long typing has to pause before the server is asked. */
export const ACTIVE_LOAN_SEARCH_DEBOUNCE_MS = 300;

/**
 * The `search` to send for what was typed: trimmed, inner whitespace collapsed,
 * so an extra space doesn't ask the server for a different loan.
 */
export function normaliseLoanSearch(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

/** One page of the table: GET /loans with the search and page in hand. */
export function activeLoanListParams(request: {
  query: string;
  page: number;
  perPage: number;
}): Record<string, unknown> {
  return {
    status: COLLECTIBLE_STATUS,
    view: LOAN_SUMMARY_VIEW,
    ...ACTIVE_LOANS_SORT,
    page: request.page,
    per_page: request.perPage,
    ...(request.query ? { search: request.query } : {}),
  };
}

/**
 * For the cards while a search is on. `meta.total` and `meta.totals` follow the
 * request's search, and the cards describe every loan to collect, so they need an
 * unsearched read of their own; its one row is not used.
 */
export function activeLoanCardParams(): Record<string, unknown> {
  return { status: COLLECTIBLE_STATUS, view: LOAN_SUMMARY_VIEW, per_page: 1 };
}

/**
 * GET /loans `meta.totals`: the server's figures over every row matching the
 * request's filters, not over the page. `total_outstanding` is everything owed
 * (principal, interest, penalty and premium). Each is null when the server
 * did not send a readable figure, so the screen shows a dash rather than 0.
 */
export interface ActiveLoanTotals {
  total_outstanding: number | null;
  overdue_amount: number | null;
  overdue_count: number | null;
}

function pageMeta(response: unknown): PaginatedResponse<Loan>["meta"] | null {
  if (!response || typeof response !== "object" || Array.isArray(response)) {
    return null;
  }
  const meta = (response as { meta?: unknown }).meta;
  return meta && typeof meta === "object"
    ? (meta as PaginatedResponse<Loan>["meta"])
    : null;
}

/** `meta.totals` out of a list response, or null when it carried none. */
export function readLoanListTotals(response: unknown): ActiveLoanTotals | null {
  const totals = (pageMeta(response) as { totals?: unknown } | null)?.totals;
  if (!totals || typeof totals !== "object" || Array.isArray(totals)) return null;
  const t = totals as Record<string, unknown>;
  return {
    total_outstanding: toNumber(t.total_outstanding),
    overdue_amount: toNumber(t.overdue_amount),
    overdue_count: toNumber(t.overdue_count),
  };
}

export interface ActiveLoanPage {
  rows: Loan[];
  /** `meta.total`: how many loans match the request. Null when it wasn't sent. */
  total: number | null;
  lastPage: number;
  /** The server's totals for the same filters. Null when it sent none. */
  totals: ActiveLoanTotals | null;
}

/** A page out of a paginator body, tolerating a missing `data` or `meta`. */
export function readActiveLoanPage(response: unknown): ActiveLoanPage {
  const data = (response as { data?: unknown } | null | undefined)?.data;
  const meta = pageMeta(response);
  const lastPage = meta?.last_page;
  return {
    rows: Array.isArray(data) ? (data as Loan[]) : [],
    // 0 is a real total: "this coop has no loans to collect".
    total: typeof meta?.total === "number" ? meta.total : null,
    lastPage: typeof lastPage === "number" && lastPage > 0 ? lastPage : 1,
    totals: readLoanListTotals(response),
  };
}

/**
 * The page to go to after an answer, or null to stay. A payment can settle the
 * only loan on the last page, which leaves the cashier past the end of the list.
 */
export function pageAfterEmptyAnswer(answer: {
  requested: number;
  lastPage: number;
  rowCount: number;
}): number | null {
  if (answer.rowCount > 0 || answer.requested <= answer.lastPage) return null;
  return answer.lastPage;
}

/**
 * One loan on this screen. The table fills from a summary row; the figures it
 * doesn't carry (rate, amount due now) stay null until the loan's full data
 * loads.
 */
export interface ActiveLoan {
  id: number;
  /** The loan's LN- number as sent; null on an imported loan, which has none. */
  loan_account_number: string | null;
  /** The number the loan is shown by (`loanNumberLabel`): an imported loan's Loan No. from the file. */
  display_number: string;
  application_number: string;
  borrower_name: string;
  borrower_id: number;
  loan_product_name: string;
  interest_rate: number | null;
  /** The period the rate is quoted per; absent on older payloads, which mean monthly. */
  interest_rate_frequency: RateFrequency;
  /**
   * The loan's interest method as the server sends it (`interest_method`, else
   * `interest_type`; "fixed" is the legacy spelling of straight), read in words
   * by `interestMethodLabel`. Null when the loan didn't say.
   */
  interest_type: string | null;
  /** Everything owed (principal, interest, penalty, premium); null when not sent. */
  total_outstanding: number | null;
  status: string;
  next_due_date: string;
  /** The next open period's amount, on summary rows; null when not sent. */
  next_due_amount: number | null;
  overdue_amount: number;
  /** The server's amount due now and its parts; null when it sent none. */
  amount_due_now: AmountDueNow | null;
  /**
   * Each schedule row's penalty and `penalty_months`, for the preview's
   * "Penalty: N month(s) late"; empty on a summary row, which has no schedule.
   */
  schedule_penalties: PenaltyMonthsRow[];
  /** The loan summary's "Penalty: N month(s) late"; null until it is read, or with none. */
  penalty_note: string | null;
  /**
   * Whether the loan can be extended (`is_one_month_term`, the server's rule
   * behind Extend Loan), which decides whether a partial payment asks
   * "Extend loan?" first; null when not sent (a summary row).
   */
  is_one_month_term: boolean | null;
  /**
   * The member's status on the full loan, which decides whether "Yes, extend"
   * may defer; null on a summary row, and for a caller the server sends only
   * the member's name to.
   */
  member_status: string | null;
  /**
   * Whether the loan carries a Share Capital Build-Up (its `scb_amount` above
   * zero), which decides where a payment's excess goes; null when not sent.
   */
  has_build_up: boolean | null;
  /**
   * An imported loan's as-of date (`Y-m-d`): its file counts payments up to
   * this day, so a payment on it or before is refused. Null on any other loan.
   */
  payments_counted_until: string | null;
  /**
   * How the loan entered Lendy (`registration_source`): a registered existing
   * loan's payment-date hint reads the server's own sentence. Null when not
   * sent (a summary row).
   */
  registration_source: string | null;
}

/** The schedule row fields the penalty note reads, as sent. */
function schedulePenalties(raw: unknown): PenaltyMonthsRow[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object")
    .map((row) => ({
      id: row.id,
      period_number: row.period_number,
      penalty_amount: row.penalty_amount,
      penalty_months: row.penalty_months,
    }));
}

/** The loan with the summary's note (`GET /loans/{id}/summary` `penalty_months`). */
export function withSummaryPenaltyNote(
  loan: ActiveLoan,
  summary: Pick<LoanSummary, "penalty_amount" | "penalty_months"> | null,
): ActiveLoan {
  return { ...loan, penalty_note: penaltyMonthsNote(summary?.penalty_amount, summary?.penalty_months) };
}

/** The list row fields this screen reads that `Loan` does not declare. */
type LoanListRow = Loan & {
  total_outstanding?: number | string | null;
  next_due_amount?: number | string | null;
};

export function mapLoanToActiveLoan(loan: Loan): ActiveLoan {
  const l = loan as LoanListRow & Record<string, unknown>;
  // Upon-maturity loans have a single payment due at maturity, so the next due
  // date is the maturity date — never a monthly increment off the release date.
  const isUponMaturity =
    (l.frequency ?? l.payment_frequency) === "upon_maturity" ||
    (l.interest_method ?? l.interest_type) === "upon_maturity";
  const maturityDate = (l.maturity_date as string) || "";
  const interestType = l.interest_method ?? l.interest_type;
  return {
    id: l.id,
    loan_account_number: l.loan_account_number || null,
    display_number: loanNumberLabel(l),
    application_number: l.application_number || `LA-${l.id}`,
    borrower_name: l.borrower?.full_name ?? l.borrower?.name ?? l.borrower_name ?? "—",
    borrower_id: l.borrower?.id ?? l.borrower_id ?? 0,
    loan_product_name: l.loan_product?.name ?? l.loan_product_name ?? "—",
    interest_rate: toNumber(l.interest_rate),
    interest_rate_frequency: readRateFrequency(l.interest_rate_frequency),
    interest_type: interestType || null,
    total_outstanding: toNumber(l.total_outstanding),
    status: l.status,
    next_due_date: isUponMaturity ? maturityDate || l.next_due_date || "" : l.next_due_date || "",
    next_due_amount: toNumber(l.next_due_amount),
    overdue_amount: (l.overdue_amount as number) || 0,
    amount_due_now: readAmountDueNow(l.amount_due_now),
    schedule_penalties: schedulePenalties(l.amortization_schedules),
    penalty_note: null,
    is_one_month_term: typeof l.is_one_month_term === "boolean" ? l.is_one_month_term : null,
    member_status: typeof l.borrower?.status === "string" ? l.borrower.status : null,
    has_build_up: loanHasBuildUp(l.scb_amount),
    payments_counted_until: typeof l.payments_counted_until === "string" ? l.payments_counted_until : null,
    registration_source: typeof l.registration_source === "string" ? l.registration_source : null,
  };
}

/** Whether a row is a defaulted loan, which takes recovery payments. */
export function activeLoanIsDefaulted(loan: Pick<ActiveLoan, "status">): boolean {
  return isRecoveryPayment(loan.status);
}

/** The loan's rate with its period ("18% per year"), or a dash until the full loan loads. */
export function activeLoanRateText(loan: ActiveLoan): string {
  return rateWithPeriod(loan.interest_rate, loan.interest_rate_frequency);
}

/**
 * The dialog's Interest: the rate with its period, then the method
 * ("3% per month · Straight (Fixed)", "5% per month · Upon Maturity"), the
 * rate alone when the loan didn't send its method, or a dash until the full
 * loan loads.
 * A separator rather than brackets, since a method's own label may hold some.
 */
export function activeLoanInterestText(loan: ActiveLoan): string {
  if (loan.interest_rate === null) return "—";
  const rate = activeLoanRateText(loan);
  return loan.interest_type ? `${rate} · ${interestMethodLabel(loan.interest_type)}` : rate;
}

/**
 * Whether a loan carries a Share Capital Build-Up, from its own `scb_amount`:
 * the server credits a payment's excess to share capital only when it is above
 * zero. Null when the loan didn't say.
 */
export function loanHasBuildUp(raw: unknown): boolean | null {
  const amount = typeof raw === "number" || typeof raw === "string" ? toNumber(raw) : null;
  return amount === null ? null : amount > 0;
}

/**
 * The table's Due Amount: the server's amount due now when the row carries it
 * (the figure the dialog shows as Total Due), otherwise a summary row's
 * `next_due_amount`. A dash without either.
 */
export function activeLoanDueCell(loan: ActiveLoan): ReturnType<typeof dueAmountCell> {
  if (loan.amount_due_now !== null) return dueAmountCell(loan.amount_due_now);
  return {
    amount: currencyOrDash(loan.next_due_amount),
    penaltyNote: null,
    insuranceNote: null,
  };
}

/** How many days ahead a next due date reads "Due Soon". */
const DUE_SOON_DAYS = 3;

/**
 * Whether a loan's next due date is close enough to read "Due Soon": within
 * three of Manila's calendar days, or already passed (a loan not yet overdue).
 */
export function isDueSoon(nextDueDate: string): boolean {
  return daysFromToday(nextDueDate) <= DUE_SOON_DAYS;
}
