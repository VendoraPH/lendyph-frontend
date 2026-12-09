import { api } from "@/lib/api-client";
import { API_ENDPOINTS } from "@/config/api-endpoints";
import { idempotencyHeaders } from "@/lib/idempotency-key";
import { fetchAllPages, type DrainResult } from "@/lib/paginate";
import type { LoanLedger, LoanSummary } from "@/types/loan";
import type { AmortizationPreviewResponse, AmortizationCalculatorRequest, AmortizationCalculatorResult, Loan, LoanAmortizationBalances, LoanApprovalEditState, LoanCoMaker, LoanExtensionPreview, ExtensionInterestOption, LoanFormPreview, LoanFormPreviewRequest, LoanReleasePreview, LoanSchedule, LoanLedgerEntry, PaginatedResponse, AutoPayToggleData, AutoPaySettings } from "@/types";
import type { ApiAmortizationSchedule } from "@/lib/amortization";
import type { CreateCoMakerData } from "./co-maker.service";
import type { LoanDeduction as LoanDeductionInput } from "@/lib/loan-restructure";
import type { RecordPaymentMethod } from "@/constants/payment-methods";

/**
 * `POST /loans` and `PUT /loans/{id}`. `deductions` go up as rates and pesos
 * and the API works out each item's amount, so they are not the stored items
 * a `Loan` reads back.
 */
export type LoanApplicationPayload = Omit<Partial<Loan>, "deductions"> & {
  deductions?: LoanDeductionInput[];
  /**
   * `PUT /loans/{id}` only: the loan's full collateral list. The server
   * detaches the unlisted ones, attaches the new ones at its own valuation,
   * and leaves the ones already attached untouched with their original
   * snapshot. `[]` detaches everything. Absent, the loan's collaterals are
   * not touched. Sending it needs `collaterals:update`.
   */
  collaterals?: LoanCollateralInput[];
};

/**
 * `PATCH /loans/{id}/approval-edit`: the Chairman/Chairwoman's edit at their
 * approval step. The loan form's fields with the term and frequency, but not
 * the member, product or policy exception, which stay as they are, and the
 * `version` read when the edit opened.
 */
export type LoanApprovalEditPayload = Omit<
  LoanApplicationPayload,
  "borrower_id" | "loan_product_id" | "policy_exception" | "policy_exception_details" | "purpose"
> & {
  version: string;
  /** Null clears it. */
  purpose?: string | null;
  /** Member ids, as the loan form's co-maker picker sends them; only when they changed. */
  co_maker_ids?: number[];
};

/** One collateral in an edit's `collaterals` list: by id only, never a value. */
export type LoanCollateralInput = {
  collateral_id: number;
};

export type ReleaseLoanPayload = {
  insurance_premium_percentage?: number;
  insurance_premium_amount?: number;
  insurance_payment_type?: "full" | "partial";
  insurance_partial_amount?: number;
  insurance_remaining_balance?: number | null;
  /**
   * The `fee_fingerprint` of the release preview the figures on screen came
   * from. The release is refused with a 409, and nothing written, if the fee
   * configuration has changed since.
   */
  fee_fingerprint?: string;
  /** How the proceeds are paid out; the server takes cash when it is left out. */
  method?: RecordPaymentMethod;
  /** Required unless the method is cash, at most 100 characters. */
  reference_number?: string;
};

/**
 * `POST /loans/{id}/extend`. On "pay" the collection takes `method` (cash when
 * left out) and `reference_number` (required unless cash); "defer" collects
 * nothing and sends neither.
 */
export type ExtendLoanPayload = {
  remarks?: string;
  interest_option: ExtensionInterestOption;
  method?: RecordPaymentMethod;
  reference_number?: string;
};

/**
 * The insurance `GET /loans/{id}/release-preview` is asked about, as the
 * release would send it. Validated as the release validates it: a partial
 * amount above the server's premium is a 422 on `insurance_partial_amount`.
 */
export type ReleasePreviewInsuranceQuery = {
  insurance_premium_percentage: number;
  insurance_payment_type: "full" | "partial";
  insurance_partial_amount?: number;
};

/**
 * `POST /loans/{id}/co-makers`: link one of the borrower's registered
 * co-makers by its co-maker record id, or send a new co-maker's details to
 * create it on the borrower and link it in the same request.
 */
export type AddLoanCoMakerPayload = { co_maker_id: number } | CreateCoMakerData;

/**
 * The statuses that count as "this borrower already owes us something", as one
 * `?status=` value.
 *
 * Sent to the server rather than filtered in the client, because the two are
 * not interchangeable: the endpoint orders by `created_at DESC` and paginates,
 * so a client-side filter only ever sees the newest page. A member whose most
 * recent loans are all `completed` pushed every live loan off that page, and the
 * approval screen told the approver they had none — a credit decision made on a
 * truncated set.
 *
 * Deliberately NOT `?status=active`, even though that shorthand exists and
 * `LoanController::index()` recommends it. `Loan::ACTIVE_STATUSES` is
 * `['released', 'ongoing']` — money already out the door. An approver assessing
 * new exposure also has to see what is already committed but not yet released
 * (`approved`) and what is queued behind this application (`for_review`);
 * `active` silently drops both. Verified against the sibling repo, not guessed:
 * `Loan::ACTIVE_STATUSES` (app/Models/Loan.php:74) and `Loan::scopeForStatus()`
 * (:400), which splits on ",", expands the virtual `active`, and resolves the
 * rest as a `whereIn`.
 *
 * A STRING, not an array, and that is load-bearing: `index()` validates
 * `'status' => ['nullable', 'string']`, so axios serialising an array into
 * `status[]=released&status[]=ongoing` is a 422 and an empty screen — the same
 * blank list this exists to fix, with a different cause.
 */
export const BORROWER_OBLIGATION_STATUSES = [
  "released",
  "ongoing",
  "for_review",
  "approved",
] as const;

/** `BORROWER_OBLIGATION_STATUSES` in the comma-separated form `?status=` wants. */
export const BORROWER_OBLIGATION_STATUS_PARAM =
  BORROWER_OBLIGATION_STATUSES.join(",");

export const loanService = {
  /**
   * `/loans` answers with a raw Laravel paginator (`{ data, links, meta }`),
   * not the `{ success, data, message }` envelope, so it has to use `getRaw`.
   * `api.get` unwraps one level and hands back the rows alone, discarding
   * `meta.total`, `meta.last_page` and `meta.stats` — so callers could not tell
   * a complete list from a clamped first page. That is what forced the loans
   * list screen to paginate, filter and count client-side over one 15-row page,
   * and what let the payments screen ask for 500 loans, receive 100, and have
   * no way to notice.
   *
   * The static type does not change: `api.get` and `api.getRaw` share a
   * signature, and both were already declared `PaginatedResponse<Loan>` even
   * though `api.get` returned a bare array at runtime. TypeScript therefore
   * flags nothing here, so all seven call sites were checked by hand — every
   * one already normalises both shapes (`Array.isArray(res) ? res : res.data`),
   * so they took the array branch before and take the `.data` branch now.
   *
   * Accepted params (`LoanController::index()`): `page`, `per_page` (silently
   * clamped to 100 — asking for more does not fail, it just returns less),
   * `search`, `status` (one status, a comma-separated list, or the virtual
   * `active`), `branch_id`, `borrower_id`, `loan_product_id`,
   * `date_from`/`date_to` (inclusive whole-day on `created_at`), `sort` and
   * `dir`. `sort` accepts columns only — there is no key for the
   * schedule-derived `next_due_date` or `overdue_amount`. `awaiting_me=1`
   * keeps only loans waiting on the signed-in user (the badge's count is
   * `loanApprovalService.countAwaitingMe`).
   */
  list: (params?: Record<string, unknown>) =>
    api.getRaw<PaginatedResponse<Loan>>(API_ENDPOINTS.LOANS.LIST, { params }),

  /**
   * Every loan matching `params`, across as many pages as it takes.
   *
   * For the screens that have to hold the whole set rather than a page of it —
   * the ones filtering or aggregating on something `?status=` cannot express.
   * The restructure form is the case in hand: "eligible for restructure" is a
   * guard inside `LoanService::assertRestructureInvariants()`, not a query
   * parameter, so the filter has to run client-side and therefore has to see
   * every row. It asked for `per_page: 200`, which `LoanController::index()`
   * clamps to `min(max(per_page, 1), 100)` in silence, so a member past their
   * hundredth loan had loans that could not be restructured from that screen at
   * all — presented as "this member has nothing to restructure".
   *
   * Prefer a server-side filter where one exists. `?status=active` and
   * `?status=past_due` both exist and both agree with their `meta.stats` entry,
   * so a screen wanting either should page normally and read the badge rather
   * than drain and count.
   *
   * Returns a `DrainResult`, NOT a row array, for the reason spelled out on
   * `borrowerService.listAll`: `truncated` is part of the answer, and handing
   * back a bare array would let a screen render an incomplete list as if it
   * were whole.
   *
   * `page` and `per_page` are set by the drain — passing them in `params` has
   * no effect.
   */
  listAll: (params?: Record<string, unknown>): Promise<DrainResult<Loan>> =>
    fetchAllPages<Loan>(({ page, per_page }) =>
      loanService.list({ ...params, page, per_page }),
    ),

  /**
   * Every loan on which `borrowerId` still owes something — the borrower's
   * existing obligations, for the approver looking at a new application.
   *
   * A DRAIN rather than a page, chosen rather than defaulted. Once
   * `BORROWER_OBLIGATION_STATUSES` is applied server-side the result is a
   * member's concurrent obligations, which is single digits in practice and
   * bounded by the co-op's own multiple-loan policy — so this costs exactly one
   * request until someone holds more than `MAX_PER_PAGE` live loans at once, and
   * stays correct if they ever do. The alternative is a page size, and any page
   * size here is a number nobody can justify: too small silently hides debt,
   * "big enough" is the guess that produced this bug and the four before it.
   *
   * Returns `DrainResult`, not `Loan[]`, for the reason on
   * `borrowerService.listAll`: `truncated` is part of the answer. On a credit
   * screen especially, an incomplete list of someone's debts that does not
   * admit it is worse than no list — the caller must render it.
   */
  obligationsForBorrower: (borrowerId: number): Promise<DrainResult<Loan>> =>
    loanService.listAll({
      borrower_id: borrowerId,
      status: BORROWER_OBLIGATION_STATUS_PARAM,
    }),

  detail: (id: number) =>
    api.get<Loan>(API_ENDPOINTS.LOANS.DETAIL(id)),

  /**
   * `POST /loans`. `idempotencyKey` is the submit attempt's key
   * (`useSubmitGuard`): a retry after a lost answer or a 5xx sends the same
   * one, and the server answers with the loan the first try created (201,
   * `Idempotent-Replayed: true`) instead of creating a second.
   */
  create: (data: LoanApplicationPayload, idempotencyKey: string | null = null) =>
    api.post<Loan>(API_ENDPOINTS.LOANS.CREATE, data, idempotencyHeaders(idempotencyKey)),

  /**
   * `POST /loans/preview` for the loan form and the restructure page: the
   * collateral total, security status, "Short by", deductions, schedule and,
   * for a restructure (`source_loan_id`), the shortfall, all worked out by the
   * server for the terms entered so far. Writes nothing. Needs `loans:create`
   * or `loans:update` (403 otherwise); malformed input, or a share capital
   * collateral the role may not value, is a 422. `signal` lets a superseded
   * preview be cancelled.
   */
  preview: (data: LoanFormPreviewRequest, signal?: AbortSignal) =>
    api.post<LoanFormPreview>(API_ENDPOINTS.LOANS.PREVIEW, data, { signal }),

  /**
   * `POST /loans/amortization-calculator`: the Amortization Calculator's
   * schedule for a what-if loan with no product, built by the server with the
   * code a release writes the real schedule with. `compare: true` adds every
   * method's schedule. Writes nothing; needs `loans:view`; bad input is a 422.
   */
  amortizationCalculator: (data: AmortizationCalculatorRequest) =>
    api.post<AmortizationCalculatorResult>(API_ENDPOINTS.LOANS.AMORTIZATION_CALCULATOR, data),

  update: (id: number, data: LoanApplicationPayload) =>
    api.put<Loan>(API_ENDPOINTS.LOANS.UPDATE(id), data),

  /**
   * `GET /loans/{id}/approval-edit`: whether the signed-in user may edit the
   * loan at its approval step now, why not in words, and the `version` the
   * save sends back. Needs `loans:edit_in_approval` (403 otherwise).
   */
  approvalEditState: (id: number) =>
    api.get<LoanApprovalEditState>(API_ENDPOINTS.LOANS.APPROVAL_EDIT(id)),

  /**
   * `POST /loans/{id}/approval-edit/preview`: the loan form's preview for the
   * Chairman/Chairwoman's edit, answered as `preview` answers. Writes nothing.
   * `signal` lets a superseded preview be cancelled.
   */
  approvalEditPreview: (id: number, data: LoanFormPreviewRequest, signal?: AbortSignal) =>
    api.post<LoanFormPreview>(API_ENDPOINTS.LOANS.APPROVAL_EDIT_PREVIEW(id), data, { signal }),

  /**
   * `PATCH /loans/{id}/approval-edit`: save the Chairman/Chairwoman's edit.
   * The loan stays at their step, to approve or forward. A loan changed since
   * `version` was read answers 409; a figure outside the product's limits, or
   * a field that can't change, 422; another user's step 403. Each in words.
   */
  approvalEdit: (id: number, data: LoanApprovalEditPayload) =>
    api.patch<Loan>(API_ENDPOINTS.LOANS.APPROVAL_EDIT(id), data),

  delete: (id: number) =>
    api.delete(API_ENDPOINTS.LOANS.DELETE(id)),

  release: (id: number, payload?: ReleaseLoanPayload) =>
    api.patch<Loan>(API_ENDPOINTS.LOANS.RELEASE(id), payload),

  /**
   * Sends an approved, unreleased restructure back into review, with a reason
   * (required, at most 1000 characters), so its figures are taken again on
   * re-submit and approval. Answers the loan, now `for_review`. Offered only
   * when the loan's `can_send_back_approved` is true; the server refuses
   * anything else (409 when the loan changed meanwhile, 422 on `status` or
   * `reason`).
   */
  sendBackApproved: (id: number, data: { reason: string }) =>
    api.patch<Loan>(API_ENDPOINTS.LOANS.SEND_BACK_APPROVED(id), data),

  /**
   * What releasing the loan would withhold and pay out. With `insurance`, the
   * server also works out the premium and the deductions and net after it.
   * Needs `loans:release`, and 422s unless the loan is `approved`, when the
   * fees would exceed the principal (with a message naming the figures), or
   * when the insurance fails the release's own validation. `signal` lets a
   * superseded insurance preview be cancelled.
   */
  releasePreview: (id: number, insurance?: ReleasePreviewInsuranceQuery | null, signal?: AbortSignal) =>
    api.get<LoanReleasePreview>(API_ENDPOINTS.LOANS.RELEASE_PREVIEW(id), {
      ...(insurance && { params: insurance }),
      signal,
    }),

  submit: (id: number) =>
    api.patch<Loan>(API_ENDPOINTS.LOANS.SUBMIT(id)),

  void: (id: number) =>
    api.patch<Loan>(API_ENDPOINTS.LOANS.VOID(id)),

  /**
   * The schedule release would store, read whole: its `totals` sit beside
   * `data`, which `get` would drop.
   */
  amortizationPreview: (id: number) =>
    api.getRaw<AmortizationPreviewResponse>(API_ENDPOINTS.LOANS.AMORTIZATION_PREVIEW(id)),

  amortizationSchedule: (id: number) =>
    api.get<ApiAmortizationSchedule>(API_ENDPOINTS.LOANS.AMORTIZATION_SCHEDULE(id)),

  /** What is still owed on each period, per component, as the server works it out. */
  amortizationBalances: (id: number) =>
    api.get<LoanAmortizationBalances>(API_ENDPOINTS.LOANS.AMORTIZATION_BALANCES(id)),

  /** Loan balance summary (replaces the old /schedule endpoint) */
  summary: (id: number) =>
    api.get<LoanSummary>(API_ENDPOINTS.LOANS.SUMMARY(id)),

  /** Alias — maps to amortization-schedule for backward compat */
  schedule: (id: number) =>
    api.get<LoanSchedule[]>(API_ENDPOINTS.LOANS.AMORTIZATION_SCHEDULE(id)),

  /**
   * `interest_option` is required by the API — it decides whether the
   * outstanding interest is collected as a repayment before the loan extends
   * ("pay") or carries into the new period on top of the fresh cycle
   * ("defer"). The API performs the collection itself, in the same
   * transaction as the extension.
   */
  extend: (id: number, data: ExtendLoanPayload) =>
    api.post<Loan>(API_ENDPOINTS.LOANS.EXTEND(id), data),

  /**
   * What `extend` would collect now and store for `interestOption`, worked
   * out by the server. Writes nothing. Needs `loans:extend`, and answers 422
   * wherever the extension itself would be refused. `signal` lets a preview
   * for an option since switched away from be cancelled.
   */
  extensionPreview: (id: number, interestOption: ExtensionInterestOption, signal?: AbortSignal) =>
    api.get<LoanExtensionPreview>(API_ENDPOINTS.LOANS.EXTENSION_PREVIEW(id), {
      params: { interest_option: interestOption },
      signal,
    }),

  restructure: (id: number, data: Record<string, unknown>) =>
    api.post<Loan>(API_ENDPOINTS.LOANS.RESTRUCTURE(id), data),

  /** The Ledger: every row and running balance from the server — see `LoanLedger`. */
  ledger: (id: number) =>
    api.get<LoanLedger>(API_ENDPOINTS.LOANS.LEDGER(id)),

  /** Debit/credit postings against the loan's interest — see `LoanLedgerEntry`. */
  ledgerEntries: (id: number) =>
    api.get<PaginatedResponse<LoanLedgerEntry>>(API_ENDPOINTS.LOANS.LEDGER_ENTRIES(id)),

  toggleAutoPay: (id: number, data: AutoPayToggleData) =>
    api.patch<AutoPaySettings>(API_ENDPOINTS.LOANS.TOGGLE_AUTO_PAY(id), data),

  /** Works at any status, unlike `update`, which refuses a loan past for_review. */
  assignAccountOfficer: (id: number, accountOfficerId: number) =>
    api.patch<Loan>(API_ENDPOINTS.LOANS.ACCOUNT_OFFICER(id), { account_officer_id: accountOfficerId }),

  /**
   * Link a co-maker to the loan, answering with the linked co-maker. Needs
   * `loans:release`, and only while the loan is `approved`: past release the
   * API refuses with a 422 whose message says so, which the caller should show.
   * `POST /borrowers/{id}/co-makers` is not a substitute, it links to no loan.
   */
  addCoMaker: (id: number, payload: AddLoanCoMakerPayload) =>
    api.post<LoanCoMaker>(API_ENDPOINTS.LOANS.CO_MAKERS(id), payload),
};
