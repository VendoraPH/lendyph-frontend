/**
 * Add Existing Loan (quick entry; contract `notes/existing-loans/quick-entry.md`):
 * the form's rules as pure functions. Money stays the text the user typed: it
 * goes up as typed and every figure shown comes back from the server's preview.
 */
import { firstStepWithError, type FormStepDef, type StepErrors } from "@/lib/form-stepper";
import type { ExistingLoanRequest } from "@/types/existing-loan";
import type { LoanProduct } from "@/types/loan";

/** The form as typed. Ids are null until picked; everything else is text. */
export interface ExistingLoanForm {
  borrower_id: number | null;
  loan_product_id: number | null;
  external_loan_no: string;
  purpose: string;
  principal_amount: string;
  interest_rate: string;
  payment_frequency: string;
  term_in_months: string;
  date_released: string;
  maturity_date: string;
  interest_amount: string;
  processing_fee: string;
  service_fee: string;
  other_fee_detail: string;
  other_fee_amount: string;
  as_of_date: string;
  principal_balance: string;
  interest_balance: string;
}

export type ExistingLoanField = keyof ExistingLoanForm;

/** A blank form; "Balances as of" starts at today in Manila (`todayISO()`). */
export function emptyExistingLoanForm(today: string): ExistingLoanForm {
  return {
    borrower_id: null,
    loan_product_id: null,
    external_loan_no: "",
    purpose: "",
    principal_amount: "",
    interest_rate: "",
    payment_frequency: "",
    term_in_months: "",
    date_released: "",
    maturity_date: "",
    interest_amount: "",
    processing_fee: "",
    service_fee: "",
    other_fee_detail: "",
    other_fee_amount: "",
    as_of_date: today,
    principal_balance: "",
    interest_balance: "",
  };
}

/** What "Save and add another" keeps for the next entry (promise 8). */
export const KEPT_FOR_NEXT_ENTRY = ["loan_product_id", "payment_frequency", "term_in_months", "as_of_date"] as const;

/**
 * The form for the next entry after "Save and add another": Loan Product,
 * Payment Frequency, Term and Balances as of stay; everything else is blank.
 */
export function nextEntryForm(saved: ExistingLoanForm, today: string): ExistingLoanForm {
  const next = emptyExistingLoanForm(today);
  return {
    ...next,
    loan_product_id: saved.loan_product_id,
    payment_frequency: saved.payment_frequency,
    term_in_months: saved.term_in_months,
    as_of_date: saved.as_of_date,
  };
}

/** The steps, with the request fields each holds, so a 422 opens the right one. */
export const EXISTING_LOAN_STEPS: readonly FormStepDef[] = [
  {
    id: "member",
    title: "Member and loan",
    description: "Who the loan belongs to and its number in your records.",
    fields: ["borrower_id", "external_loan_no", "loan_product_id", "purpose"],
  },
  {
    id: "terms",
    title: "Terms",
    description: "The loan as it was released, and any fees deducted then.",
    fields: [
      "principal_amount",
      "interest_rate",
      "payment_frequency",
      "term_in_months",
      "date_released",
      "maturity_date",
      "interest_amount",
      "processing_fee",
      "service_fee",
      "other_fee_detail",
      "other_fee_amount",
    ],
  },
  {
    id: "review",
    title: "Balances and review",
    description: "What is still owed as of your record's date, and the schedule Lendy builds from it.",
    fields: ["as_of_date", "principal_balance", "interest_balance"],
  },
];

/** Each field's label, as the form shows it. */
export const FIELD_LABELS: Readonly<Record<ExistingLoanField, string>> = {
  borrower_id: "Member",
  loan_product_id: "Loan Product",
  external_loan_no: "Loan No.",
  purpose: "Purpose",
  principal_amount: "Loan Amount",
  interest_rate: "Interest Rate",
  payment_frequency: "Payment Frequency",
  term_in_months: "Term",
  date_released: "Date Released",
  maturity_date: "Maturity Date",
  interest_amount: "Total Interest",
  processing_fee: "Processing Fee",
  service_fee: "Service Fee",
  other_fee_detail: "Other Fee detail",
  other_fee_amount: "Other Fee amount",
  as_of_date: "Balances as of",
  principal_balance: "Principal Balance",
  interest_balance: "Interest Balance",
};

const REQUIRED: readonly ExistingLoanField[] = [
  "borrower_id",
  "external_loan_no",
  "loan_product_id",
  "principal_amount",
  "interest_rate",
  "payment_frequency",
  "term_in_months",
  "date_released",
  "as_of_date",
  "principal_balance",
  "interest_balance",
];

function blank(value: string | number | null): boolean {
  return value === null || String(value).trim() === "";
}

/** A typed amount that reads as nothing at all ("", "0", "0.00"): text only, no arithmetic. */
function noAmount(value: string): boolean {
  return /^\s*0*(\.0*)?\s*$/.test(value);
}

/**
 * The fields still missing, keyed by field with its label as the message (the
 * stepper lists them). Only presence is checked here: every amount, date and
 * limit is the server's to judge.
 */
export function missingFields(form: ExistingLoanForm): Record<string, string> {
  const out: Record<string, string> = {};
  for (const field of REQUIRED) {
    if (blank(form[field])) out[field] = FIELD_LABELS[field];
  }
  if (!noAmount(form.other_fee_amount) && blank(form.other_fee_detail)) {
    out.other_fee_detail = FIELD_LABELS.other_fee_detail;
  }
  return out;
}

/** Optional text: trimmed, or null when blank. */
function optional(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

/**
 * The request body, or null while a required field is missing (the preview
 * then waits instead of asking for a sure 422).
 */
export function existingLoanRequest(form: ExistingLoanForm): ExistingLoanRequest | null {
  if (Object.keys(missingFields(form)).length > 0) return null;
  if (form.borrower_id === null || form.loan_product_id === null) return null;
  return {
    borrower_id: form.borrower_id,
    loan_product_id: form.loan_product_id,
    external_loan_no: form.external_loan_no.trim(),
    purpose: optional(form.purpose),
    principal_amount: form.principal_amount.trim(),
    interest_rate: form.interest_rate.trim(),
    payment_frequency: form.payment_frequency,
    term_in_months: form.term_in_months.trim(),
    date_released: form.date_released,
    maturity_date: optional(form.maturity_date),
    interest_amount: optional(form.interest_amount),
    processing_fee: optional(form.processing_fee),
    service_fee: optional(form.service_fee),
    other_fee_detail: optional(form.other_fee_detail),
    other_fee_amount: optional(form.other_fee_amount),
    as_of_date: form.as_of_date,
    principal_balance: form.principal_balance.trim(),
    interest_balance: form.interest_balance.trim(),
  };
}

/**
 * The period the rate is quoted per, by payment frequency, as the Data Import
 * reads it: per month for monthly and upon-maturity loans, otherwise per
 * instalment period.
 */
const RATE_PERIOD_BY_FREQUENCY: Readonly<Record<string, string>> = {
  monthly: "per month",
  upon_maturity: "per month",
  daily: "per day",
  weekly: "per week",
  bi_weekly: "per 2 weeks",
  semi_monthly: "per half-month",
};

/**
 * The Interest Rate field's unit: "% per month", "% per week" and so on, from
 * the chosen frequency. The preview's own label wins when it answers for this
 * frequency. Per month before a frequency is chosen.
 */
export function rateLabel(frequency: string, preview?: { payment_frequency: string; interest_rate_period_label: string } | null): string {
  const fromPreview = preview && preview.payment_frequency === frequency ? preview.interest_rate_period_label.trim() : "";
  const period = fromPreview || (Object.hasOwn(RATE_PERIOD_BY_FREQUENCY, frequency) ? RATE_PERIOD_BY_FREQUENCY[frequency] : "per month");
  return `% ${period}`;
}

/**
 * The step a server 422 opens: the one holding the first of `errors`, in step
 * order (the stepper's own rule). Null when none belongs to a step, such as a
 * message about the whole entry.
 */
export function stepForErrors(errors: StepErrors): string | null {
  const index = firstStepWithError(errors, EXISTING_LOAN_STEPS);
  return index === -1 ? null : EXISTING_LOAN_STEPS[index].id;
}

/** A 422's `errors` as one message per field, for the inline messages. */
export function firstMessages(errors: Record<string, readonly string[]>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, messages] of Object.entries(errors)) {
    if (messages.length > 0) out[key] = messages[0];
  }
  return out;
}

/** A product as some API builds send it: a `frequencies` list, a `frequency`, or the typed `payment_frequency`. */
type ProductFrequencies = LoanProduct & { frequencies?: unknown; frequency?: unknown };

/** The product's own payment frequency, the form's default; monthly when it names none. */
export function productDefaultFrequency(product: LoanProduct): string {
  const p = product as ProductFrequencies;
  const raw = p.frequencies ?? p.frequency ?? p.payment_frequency;
  const first = Array.isArray(raw) ? raw[0] : raw;
  return typeof first === "string" && first !== "" ? first : "monthly";
}
