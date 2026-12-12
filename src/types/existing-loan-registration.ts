/**
 * The Existing Loans Registration wizard (ClickUp 14zfbg0fjzv; plan
 * `notes/existing-loans/plan.md` §5; backend PR #446). Every amount is the
 * server's two-decimal string, every status and type also comes in words, and
 * a member reads by id, name and code only. The browser works out none of it.
 */

/** The six steps the server saves, in order (`ExistingLoanRegistration::STEPS`). */
export type RegistrationServerStep = "member" | "details" | "fees" | "schedule" | "payments" | "reconciliation";

export type RegistrationStatus = "draft" | "registered" | "discarded" | "voided";

export interface RegistrationMember {
  id: number;
  name: string;
  borrower_code: string | null;
}

export interface RegistrationLoanRef {
  id: number;
  display_number: string;
}

export type RegistrationFeeType =
  | "processing_fee"
  | "service_fee"
  | "notarial_fee"
  | "insurance_premium"
  | "share_capital"
  | "tax"
  | "other";

export type RegistrationFeeStatus = "deducted" | "paid_separately" | "unpaid";

export type RegistrationPaymentMethod = "cash" | "gcash" | "maya" | "bank_transfer" | "online";

export type ReconciliationComponent = "principal" | "interest" | "penalty" | "insurance";

/** Step 2 as saved (`RegistrationRegistrar::details()`). */
export interface RegistrationDetails {
  /** The client's old number, optional; the loan's own number is assigned when it is saved. */
  external_loan_no: string | null;
  loan_product_id: number;
  principal_amount: string;
  interest_rate: string;
  term: number;
  frequency: string;
  date_released: string;
  as_of_date: string;
  purpose: string | null;
  account_officer_id: number | null;
  scb_amount: string;
  /** The first instalment's due date (`Y-m-d`), when the record's differs from the engine's; absent on a draft saved before Wave 2. */
  first_payment_date?: string | null;
  /** The co-makers' member ids, as saved (names come from the member pickers). */
  co_maker_ids?: number[];
  /** The member's own collaterals pledged to the loan, by id. */
  collateral_ids?: number[];
}

export interface RegistrationFeeItem {
  /** Set on a Settings → Fees (catalog) fee: its name, type and amount are the server's. */
  fee_id?: number | null;
  name: string;
  type: RegistrationFeeType;
  amount: string;
  status: RegistrationFeeStatus;
}

export interface RegistrationScheduleRow {
  period_number: number;
  due_date: string;
  principal_due: string;
  interest_due: string;
}

export interface RegistrationPayment {
  payment_date: string;
  amount: string;
  method: RegistrationPaymentMethod;
  reference_number?: string | null;
  remarks?: string | null;
}

export interface RegistrationPenalty {
  period_number: number;
  charged_on: string;
  amount: string;
  remarks?: string | null;
}

/** Each step's entries as the draft holds them; a step not saved yet is absent. */
export interface RegistrationSteps {
  member?: { borrower_id: number };
  details?: RegistrationDetails;
  fees?: { items: RegistrationFeeItem[] };
  schedule?: { rows: RegistrationScheduleRow[] | null };
  payments?: { payments: RegistrationPayment[]; penalties: RegistrationPenalty[] };
}

export interface RegistrationAdjustment {
  id: number;
  component: ReconciliationComponent;
  label: string;
  computed: string;
  recorded: string;
  difference: string;
  reason: string;
  document_id: number | null;
  approved_by: number | null;
  created_at: string | null;
}

export interface OpeningBalancesQuestion {
  /** True when finalised opening balances exist, so Confirm & Save needs the answer. */
  answer_required: boolean;
  as_of: string | null;
}

/**
 * A Settings → Fees fee the draft's product can take (`catalog_fees[]`), as the
 * server works it out for the saved terms. Picked as `{fee_id, status}`: the
 * amount is never sent.
 */
/** A saved co-maker, named by the server beside `co_maker_ids`. */
export interface RegistrationCoMaker {
  id: number;
  name: string;
  member_code: string | null;
}

export interface RegistrationCatalogFee {
  fee_id: number;
  name: string;
  type: RegistrationFeeType;
  type_label: string;
  amount: string;
  calculation: string;
  calculation_label: string;
}

/** `GET /existing-loans/registrations/{id}` and the `data` of every step save. */
export interface RegistrationDraft {
  id: number;
  status: RegistrationStatus;
  status_label: string;
  member: RegistrationMember | null;
  branch_id: number | null;
  /** The saved account officer, by name; null when none is chosen. */
  account_officer?: { id: number; name: string } | null;
  /** The catalog fees the saved product and terms take; empty until step 2 is saved, and on a registered draft. */
  catalog_fees?: RegistrationCatalogFee[];
  /** The saved co-makers by name (`co_maker_ids` order); absent on an older draft. */
  co_makers?: RegistrationCoMaker[];
  steps: RegistrationSteps;
  completed_steps: RegistrationServerStep[];
  confirmed: boolean;
  confirmed_figures: Record<string, string | null> | null;
  recorded_figures: Partial<Record<ReconciliationComponent, string>> | null;
  adjustments: RegistrationAdjustment[];
  /** The ₱ list amount of the one billable registration event. */
  registration_fee: string;
  opening_balances: OpeningBalancesQuestion;
  in_opening_balances: boolean | null;
  loan: RegistrationLoanRef | null;
  registered_at: string | null;
  created_at: string | null;
  updated_at: string | null;
}

/** One row of `GET /existing-loans/registrations`. */
export interface RegistrationRow {
  id: number;
  status: RegistrationStatus;
  status_label: string;
  loan_number: string | null;
  member: RegistrationMember | null;
  original_release_date: string | null;
  original_loan_amount: string | null;
  as_of_date: string | null;
  /** The registered loan's figure now, from its summary; null on a draft. */
  total_outstanding: string | null;
  loan: RegistrationLoanRef | null;
  display_status?: string | null;
  display_status_label: string | null;
  registered_at: string | null;
  updated_at: string | null;
}

export interface RegistrationNotice {
  code: string;
  message: string;
  adjusted_rows_discarded?: boolean;
  payments_reallocated?: number;
}

/** `PUT …/steps/{step}`. */
export interface RegistrationStepSaved {
  message: string;
  data: RegistrationDraft;
  notices: RegistrationNotice[];
}

export interface PreviewScheduleRow extends RegistrationScheduleRow {
  total_due: string;
}

export interface PreviewFeeItem extends RegistrationFeeItem {
  type_label: string;
  status_label: string;
}

export interface PreviewAllocation {
  period_number: number;
  principal: string;
  interest: string;
  penalty: string;
}

export interface PreviewPayment {
  sequence: number;
  payment_date: string;
  amount: string;
  method: RegistrationPaymentMethod;
  method_label: string;
  reference_number: string | null;
  remarks: string | null;
  principal_applied: string;
  interest_applied: string;
  penalty_applied: string;
  insurance_applied: string;
  overpayment: string;
  allocations: PreviewAllocation[];
}

export interface PreviewPeriod {
  period_number: number;
  due_date: string;
  principal_due: string;
  interest_due: string;
  penalty_due: string;
  principal_paid: string;
  interest_paid: string;
  penalty_paid: string;
  remaining_balance: string;
  status: string;
  status_label: string;
}

/** The replay's opening figures (`RegistrationReplay::CONFIRMED_KEYS`). */
export interface RegistrationFigures {
  principal_paid: string | null;
  interest_paid: string | null;
  penalty_paid: string | null;
  outstanding_principal: string | null;
  outstanding_interest: string | null;
  outstanding_penalty: string | null;
  insurance_owed: string | null;
  total_outstanding: string | null;
  next_due_date: string | null;
  next_due_amount: string | null;
}

export interface ReconciliationLine {
  component: ReconciliationComponent;
  label: string;
  computed: string;
  recorded: string | null;
  difference: string | null;
}

/** `POST /existing-loans/registrations/{id}/preview`: the replay, rolled back. */
export interface RegistrationPreview {
  schedule: {
    original: PreviewScheduleRow[];
    /** Null when the schedule wasn't adjusted. */
    adjusted: PreviewScheduleRow[] | null;
    totals: { principal_due: string; interest_due: string; total_due: string };
  };
  fees: { items: PreviewFeeItem[]; total_deductions: string; net_proceeds: string };
  payments: PreviewPayment[];
  periods: PreviewPeriod[];
  figures: RegistrationFigures;
  computed_before_adjustments: RegistrationFigures;
  reconciliation: {
    confirmed: boolean;
    components: ReconciliationLine[];
    adjustments: RegistrationAdjustment[];
  };
  registration_fee: string;
  opening_balances: OpeningBalancesQuestion;
}

export interface RegistrationAdjustmentRequest {
  component: ReconciliationComponent;
  recorded: string;
  reason: string;
  document_id: number;
}

/** `POST …/confirm` (201). */
export interface RegistrationConfirmed {
  message: string;
  data: { id: number; display_number: string; registration_id: number };
}
