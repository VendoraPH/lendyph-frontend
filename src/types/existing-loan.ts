/**
 * Add Existing Loan (quick entry; ClickUp 14zfbg0fjzv): the bodies and answers
 * of `POST /existing-loans/preview` and `POST /existing-loans`, as the
 * contract (`notes/existing-loans/quick-entry.md`) states them.
 *
 * Money goes up as the typed text and comes back as two-decimal strings: the
 * browser never turns either into a number to work with.
 */

/** The request body. Optional fields left blank go up as null. */
export interface ExistingLoanRequest {
  borrower_id: number;
  loan_product_id: number;
  /** The client's old number, optional. The loan's own number is assigned by the server on save and is never sent. */
  external_loan_no: string | null;
  purpose: string | null;
  principal_amount: string;
  interest_rate: string;
  payment_frequency: string;
  term_in_months: string;
  date_released: string;
  maturity_date: string | null;
  interest_amount: string | null;
  processing_fee: string | null;
  service_fee: string | null;
  other_fee_detail: string | null;
  other_fee_amount: string | null;
  as_of_date: string;
  principal_balance: string;
  interest_balance: string;
  /** Set only on "Save anyway": saves beside a likely duplicate. Never sent to the preview. */
  confirm_duplicate?: true;
}

export interface ExistingLoanPreviewTotals {
  principal: string;
  interest: string;
  principal_paid: string;
  interest_paid: string;
  principal_balance: string;
  interest_balance: string;
  total_outstanding: string;
}

export interface ExistingLoanPreviewDeduction {
  name: string;
  amount: string;
}

export interface ExistingLoanPreviewRow {
  period_number: number;
  due_date: string;
  principal_due: string;
  interest_due: string;
  principal_paid: string;
  interest_paid: string;
  status: string;
  status_label: string;
}

export interface ExistingLoanPreviewWarning {
  field: string | null;
  message: string;
}

export interface ExistingLoanPreviewDuplicate {
  code: string;
  display_number: string | null;
  message: string;
}

/** `POST /existing-loans/preview`'s `data`. */
export interface ExistingLoanPreview {
  interest_method: string;
  interest_method_label: string;
  interest_rate: string;
  interest_rate_period_label: string;
  payment_frequency: string;
  periods: number;
  date_released: string;
  maturity_date: string;
  maturity_date_from_terms: boolean;
  interest_amount: string;
  interest_amount_from_terms: boolean;
  as_of_date: string;
  totals: ExistingLoanPreviewTotals;
  deductions: ExistingLoanPreviewDeduction[];
  total_deductions: string;
  net_proceeds: string;
  schedule: ExistingLoanPreviewRow[];
  warnings: ExistingLoanPreviewWarning[];
  /** The likely duplicate the save would ask to confirm, or null. The same sentence is in `warnings` with field `possible_duplicate`. */
  possible_duplicate: ExistingLoanPreviewDuplicate | null;
}

/** `POST /existing-loans`'s `data` (201). */
export interface ExistingLoanCreated {
  id: number;
  display_number: string;
}
