/**
 * The wizard's form as typed, built from the draft the server holds, and each
 * step's request body. Amounts stay the text the user typed: they go up as
 * typed and every figure shown comes back from the server's preview. Pure, so
 * it runs under `tsx --test`.
 */
import type {
  RegistrationDraft,
  RegistrationFeeStatus,
  RegistrationFeeType,
  RegistrationPaymentMethod,
  RegistrationServerStep,
  ReconciliationComponent,
} from "@/types/existing-loan-registration";

export interface DetailsForm {
  external_loan_no: string;
  loan_product_id: number | null;
  principal_amount: string;
  interest_rate: string;
  term: string;
  frequency: string;
  date_released: string;
  as_of_date: string;
  purpose: string;
  account_officer_id: number | null;
  scb_amount: string;
}

export interface FeeRow {
  key: string;
  name: string;
  type: RegistrationFeeType | "";
  amount: string;
  status: RegistrationFeeStatus | "";
}

export interface ScheduleRowForm {
  period_number: number;
  due_date: string;
  principal_due: string;
  interest_due: string;
}

export interface ScheduleForm {
  /** False: the schedule the terms make (`rows: null`). True: the rows below. */
  adjusted: boolean;
  rows: ScheduleRowForm[];
}

export interface PaymentRow {
  key: string;
  payment_date: string;
  amount: string;
  method: RegistrationPaymentMethod | "";
  reference_number: string;
  remarks: string;
}

export interface PenaltyRow {
  key: string;
  period_number: number | null;
  charged_on: string;
  amount: string;
  remarks: string;
}

export type RecordedForm = Record<ReconciliationComponent, string>;

export interface WizardForm {
  borrower_id: number | null;
  details: DetailsForm;
  fees: FeeRow[];
  schedule: ScheduleForm;
  payments: PaymentRow[];
  penalties: PenaltyRow[];
  recorded: RecordedForm;
}

export const RECONCILIATION_COMPONENTS: readonly ReconciliationComponent[] = ["principal", "interest", "penalty", "insurance"];

/** "" for a missing value, the text as is otherwise. */
const text = (value: string | number | null | undefined): string =>
  value === null || value === undefined ? "" : String(value);

/** A blank optional amount the server stored as ₱0.00 reads blank again. */
const optionalAmount = (value: string | null | undefined): string =>
  value === null || value === undefined || value === "0.00" ? "" : value;

export function emptyDetails(): DetailsForm {
  return {
    external_loan_no: "",
    loan_product_id: null,
    principal_amount: "",
    interest_rate: "",
    term: "",
    frequency: "",
    date_released: "",
    as_of_date: "",
    purpose: "",
    account_officer_id: null,
    scb_amount: "",
  };
}

/** The form as the draft holds it: each saved step's entries, blanks elsewhere. */
export function formFromDraft(draft: RegistrationDraft): WizardForm {
  const { steps } = draft;
  const d = steps.details;
  const recorded = draft.recorded_figures ?? {};
  return {
    borrower_id: steps.member?.borrower_id ?? draft.member?.id ?? null,
    details: d
      ? {
          external_loan_no: d.external_loan_no,
          loan_product_id: d.loan_product_id,
          principal_amount: d.principal_amount,
          interest_rate: d.interest_rate,
          term: text(d.term),
          frequency: d.frequency,
          date_released: d.date_released,
          as_of_date: d.as_of_date,
          purpose: text(d.purpose),
          account_officer_id: d.account_officer_id,
          scb_amount: optionalAmount(d.scb_amount),
        }
      : emptyDetails(),
    fees: (steps.fees?.items ?? []).map((item, i) => ({ key: `f${i}`, ...item })),
    schedule: {
      adjusted: Array.isArray(steps.schedule?.rows),
      rows: (steps.schedule?.rows ?? []).map((row) => ({ ...row })),
    },
    payments: (steps.payments?.payments ?? []).map((p, i) => ({
      key: `p${i}`,
      payment_date: p.payment_date,
      amount: p.amount,
      method: p.method,
      reference_number: text(p.reference_number),
      remarks: text(p.remarks),
    })),
    penalties: (steps.payments?.penalties ?? []).map((p, i) => ({
      key: `c${i}`,
      period_number: p.period_number,
      charged_on: p.charged_on,
      amount: p.amount,
      remarks: text(p.remarks),
    })),
    recorded: {
      principal: text(recorded.principal),
      interest: text(recorded.interest),
      penalty: text(recorded.penalty),
      insurance: text(recorded.insurance),
    },
  };
}

const orNull = (value: string): string | null => (value.trim() === "" ? null : value.trim());

/** The body of `PUT …/steps/{step}` for the form as typed. */
export function stepBody(step: RegistrationServerStep, form: WizardForm): Record<string, unknown> {
  switch (step) {
    case "member":
      return { borrower_id: form.borrower_id };
    case "details": {
      const d = form.details;
      return {
        external_loan_no: d.external_loan_no.trim(),
        loan_product_id: d.loan_product_id,
        principal_amount: d.principal_amount.trim(),
        interest_rate: d.interest_rate.trim(),
        term: d.term.trim(),
        frequency: d.frequency,
        date_released: d.date_released,
        as_of_date: d.as_of_date,
        purpose: orNull(d.purpose),
        account_officer_id: d.account_officer_id,
        scb_amount: orNull(d.scb_amount),
      };
    }
    case "fees":
      return {
        items: form.fees.map((f) => ({ name: f.name.trim(), type: f.type, amount: f.amount.trim(), status: f.status })),
      };
    case "schedule":
      return {
        rows: form.schedule.adjusted
          ? form.schedule.rows.map((r) => ({
              period_number: r.period_number,
              due_date: r.due_date,
              principal_due: r.principal_due.trim(),
              interest_due: r.interest_due.trim(),
            }))
          : null,
      };
    case "payments":
      return {
        payments: form.payments.map((p) => ({
          payment_date: p.payment_date,
          amount: p.amount.trim(),
          method: p.method,
          reference_number: orNull(p.reference_number),
          remarks: orNull(p.remarks),
        })),
        penalties: form.penalties.map((p) => ({
          period_number: p.period_number,
          charged_on: p.charged_on,
          amount: p.amount.trim(),
          remarks: orNull(p.remarks),
        })),
      };
    case "reconciliation":
      return {
        recorded: Object.fromEntries(RECONCILIATION_COMPONENTS.map((c) => [c, form.recorded[c].trim()])),
      };
  }
}

/**
 * Whether Continue must save the step: it isn't saved yet, or what's typed
 * differs from what's saved. Every save clears the confirmed balances, so an
 * unchanged step isn't sent again. Reconciliation is sent until it's confirmed.
 */
export function stepChanged(step: RegistrationServerStep, form: WizardForm, draft: RegistrationDraft): boolean {
  if (step === "reconciliation") {
    if (!draft.confirmed) return true;
  } else if (!draft.completed_steps.includes(step)) {
    return true;
  }
  return JSON.stringify(stepBody(step, form)) !== JSON.stringify(stepBody(step, formFromDraft(draft)));
}

/** The form after a save: the saved step (and anything the server re-made, such as the schedule) as the server holds it. */
export function formAfterSave(form: WizardForm, step: RegistrationServerStep, draft: RegistrationDraft): WizardForm {
  const saved = formFromDraft(draft);
  switch (step) {
    case "member":
      return { ...form, borrower_id: saved.borrower_id };
    case "details":
      return { ...form, details: saved.details, schedule: saved.schedule };
    case "fees":
      return { ...form, fees: saved.fees };
    case "schedule":
      return { ...form, schedule: saved.schedule };
    case "payments":
      return { ...form, payments: saved.payments, penalties: saved.penalties };
    case "reconciliation":
      return { ...form, recorded: saved.recorded };
  }
}

/** A 422's `errors` as one message per field, for the inline messages. */
export function firstMessages(errors: Record<string, readonly string[]>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, messages] of Object.entries(errors)) {
    if (messages.length > 0) out[key] = messages[0];
  }
  return out;
}

/** The errors left after a step saves: none of that step's own fields. */
export function errorsWithout(errors: Record<string, string>, fields: readonly string[]): Record<string, string> {
  return Object.fromEntries(
    Object.entries(errors).filter(([key]) => !fields.some((f) => key === f || key.startsWith(`${f}.`))),
  );
}

/** The errors without exactly these keys: what a change to those fields clears. */
export function withoutKeys(errors: Record<string, string>, keys: readonly string[]): Record<string, string> {
  if (!keys.some((k) => k in errors)) return errors;
  return Object.fromEntries(Object.entries(errors).filter(([key]) => !keys.includes(key)));
}
