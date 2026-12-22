export type CivilStatus = "single" | "married" | "widowed" | "separated" | "divorced";
export type Gender = "male" | "female";
export type BorrowerStatus = "active" | "inactive" | "blacklisted";
export type ValidIdType =
  | "philippine_id"
  | "drivers_license"
  | "passport"
  | "sss"
  | "umid"
  | "voters_id"
  | "postal_id"
  | "prc_id"
  | "tin_id";
export type EmploymentType = "employed" | "self_employed" | "ofw" | "unemployed" | "retired";
/** `Borrower::MEMBER_TYPES`; the stored default is regular. */
export type BorrowerMemberType = "regular" | "associate";

/**
 * PATCH /borrowers/{id}/membership (`borrowers:update`): only the fields that
 * change. A null membership number goes back to the member code.
 */
export interface BorrowerMembershipUpdate {
  membership_date?: string;
  member_type?: BorrowerMemberType;
  membership_number?: string | null;
}

/**
 * A member's consent to electronic notices (GET /borrowers/{id}/ecomm-consent).
 * It belongs to the member, portal or not; `has_portal_account` only says
 * whether they also see it in the portal. `consent` is the published consent
 * text, null while none is.
 */
export interface MemberEcommConsent {
  has_portal_account: boolean;
  ecomm_consent: boolean;
  consented_at: string | null;
  can_give: boolean;
  consent: { version: string; body: string } | null;
}

export interface BorrowerBranch {
  id: number;
  name: string;
  code: string;
}

/**
 * GET /borrowers/{id}/loan-summary: the member's loan totals, all from the
 * server. `total_borrowed` counts released loans only and leaves out
 * restructured ones (their successor carries the rolled-over balance).
 * Over released, ongoing and defaulted loans:
 * - `total_outstanding` is everything owed: principal, interest, penalty and
 *   the insurance premium owed (it used to be principal + premium only);
 * - `outstanding_principal` is the principal alone;
 * - `overdue_amount` is only what is past due, not a late loan's whole balance.
 * `total_paid` is everything the member paid, premium included, and
 * `insurance_paid` is the premium part of it; on imported loans it also holds
 * what their files say was paid before the import (`paid_before_import`).
 * `current_loans` is released plus
 * ongoing; `counts` has every status. The newer figures are optional so an
 * older server shows a dash rather than a wrong number.
 */
export interface BorrowerLoanSummary {
  total_borrowed: number;
  total_outstanding: number;
  outstanding_principal?: number;
  overdue_amount?: number;
  total_paid: number;
  paid_before_import?: number;
  insurance_paid?: number;
  current_loans: number;
  counts: Record<string, number>;
}

/** One row of GET /borrowers/{id}/ledger (`BorrowerController::ledger()`). */
export interface BorrowerLedgerEntry {
  id: number;
  date: string;
  description: string;
  /** The loan account number on a release, the receipt number on a payment. */
  reference: string | null;
  /** What this row raised the balance by; 0 when it lowered it. */
  debit: number;
  /** What this row lowered the balance by; 0 when it raised it. */
  credit: number;
  /** The member's running balance after this row, from the server. */
  balance?: number | null;
  loan_id?: number | null;
  loan_account_number?: string | null;
  /** The number the loan is shown by (`loanNumberLabel`): an imported loan's Loan No. */
  display_number?: string | null;
  kind?: string | null;
  repayment_id?: number | null;
  /** Payment rows: what the member handed over, which can exceed the credit. */
  amount_paid?: number | string | null;
  /** Payment rows: the part that went to the insurance premium owed. */
  insurance?: number | null;
  /** Payment rows: the part credited to the Share Capital Build-Up. */
  scb?: number | null;
}

/** `meta.closing` of GET /borrowers/{id}/ledger. */
export interface BorrowerLedgerClosing {
  principal: number;
  interest: number;
  penalty: number;
  balance: number;
}

/** The whole GET /borrowers/{id}/ledger answer. */
export interface BorrowerLedgerResponse {
  data: BorrowerLedgerEntry[];
  meta?: { closing?: BorrowerLedgerClosing | null };
}

export interface Borrower {
  id: number;
  borrower_code: string;
  first_name: string;
  middle_name?: string | null;
  last_name: string;
  suffix?: string | null;
  full_name: string;
  birthdate?: string | null;
  civil_status?: CivilStatus | null;
  gender?: Gender | null;
  address?: string | null;
  contact_number?: string | null;
  email?: string | null;
  employer_or_business?: string | null;
  /** Employment start date, `YYYY-MM-DD`. */
  date_hired?: string | null;
  monthly_income?: number | string | null;
  // The spouse's details, asked for only when the member is married.
  spouse_first_name?: string | null;
  spouse_middle_name?: string | null;
  spouse_last_name?: string | null;
  spouse_contact_number?: string | null;
  spouse_occupation?: string | null;
  photo_url?: string | null;
  // The shared `/borrowers` list also returns applicants who are not members:
  // "pending" (awaiting review) and "rejected" (soft-rejected — reject used to
  // hard-delete, so these rows only started existing with the approve/reject
  // release). Neither is loan-eligible: any picker feeding a loan, collateral
  // or GCash action must request `members_only=1` rather than filter locally.
  // BorrowerStatus itself stays narrow so the members status tabs, which can
  // only ever show the three member states, don't have to grow.
  status: BorrowerStatus | "pending" | "rejected";
  /**
   * CDA membership (design §1): when the person became a member, their type
   * and their membership number (what they sign in to the portal with; the
   * member code until staff give another). Set on approval or staff creation.
   */
  membership_date?: string | null;
  member_type?: BorrowerMemberType | null;
  membership_number?: string | null;
  /** When a withdrawn or deceased member's membership ended (`status` says how). */
  membership_ended_on?: string | null;
  membership_end_reason?: string | null;
  branch?: BorrowerBranch | null;
  // The list endpoint may return only the FK without the nested relation;
  // keep it so the table can resolve the branch name from the branches list.
  branch_id?: number | null;
  // Legacy fields (kept for compatibility with existing components)
  phone?: string;
  photo?: string;
  total_loans?: number;
  total_outstanding?: number;
  created_at: string;
  updated_at: string;
}
