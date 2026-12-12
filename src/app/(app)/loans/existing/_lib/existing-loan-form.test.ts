/**
 * Add Existing Loan's form rules: the rate's unit, what "Save and add another"
 * keeps, which step a server error opens, and the body that goes up.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { LoanProduct } from "@/types/loan";
import {
  EXISTING_LOAN_STEPS,
  KEPT_FOR_NEXT_ENTRY,
  emptyExistingLoanForm,
  existingLoanRequest,
  firstMessages,
  missingFields,
  nextEntryForm,
  productDefaultFrequency,
  rateLabel,
  stepForErrors,
  type ExistingLoanForm,
} from "./existing-loan-form";

const TODAY = "2026-12-09";

function filled(): ExistingLoanForm {
  return {
    ...emptyExistingLoanForm(TODAY),
    borrower_id: 7,
    loan_product_id: 3,
    external_loan_no: "  MCC-0001 ",
    purpose: "  ",
    principal_amount: "10000",
    interest_rate: "3.25",
    payment_frequency: "monthly",
    term_in_months: "12",
    date_released: "2026-01-15",
    maturity_date: "",
    interest_amount: "",
    processing_fee: "100",
    service_fee: "",
    other_fee_detail: "",
    other_fee_amount: "",
    as_of_date: "2026-11-30",
    principal_balance: "1666.70",
    interest_balance: "300",
  };
}

test("the rate's unit follows the payment frequency", () => {
  assert.equal(rateLabel("monthly"), "% per month");
  assert.equal(rateLabel("upon_maturity"), "% per month");
  assert.equal(rateLabel("daily"), "% per day");
  assert.equal(rateLabel("weekly"), "% per week");
  assert.equal(rateLabel("bi_weekly"), "% per 2 weeks");
  assert.equal(rateLabel("semi_monthly"), "% per half-month");
  // Before a frequency is chosen, and for one the form doesn't know: per month.
  assert.equal(rateLabel(""), "% per month");
  assert.equal(rateLabel("toString"), "% per month");
});

test("the preview's own label wins, but only when it answers for the chosen frequency", () => {
  const preview = { payment_frequency: "weekly", interest_rate_period_label: "per weekly period" };
  assert.equal(rateLabel("weekly", preview), "% per weekly period");
  assert.equal(rateLabel("monthly", preview), "% per month");
  assert.equal(rateLabel("weekly", { payment_frequency: "weekly", interest_rate_period_label: " " }), "% per week");
  assert.equal(rateLabel("weekly", null), "% per week");
});

test("Save and add another keeps the product, frequency, term and as-of date, and clears the rest", () => {
  const saved = filled();
  const next = nextEntryForm(saved, TODAY);
  assert.deepEqual([...KEPT_FOR_NEXT_ENTRY], ["loan_product_id", "payment_frequency", "term_in_months", "as_of_date"]);
  assert.equal(next.loan_product_id, 3);
  assert.equal(next.payment_frequency, "monthly");
  assert.equal(next.term_in_months, "12");
  assert.equal(next.as_of_date, "2026-11-30");
  const kept = new Set<string>(KEPT_FOR_NEXT_ENTRY);
  const blank = emptyExistingLoanForm(TODAY);
  for (const key of Object.keys(blank) as (keyof ExistingLoanForm)[]) {
    if (!kept.has(key)) assert.equal(next[key], blank[key], key);
  }
  assert.equal(next.borrower_id, null);
  assert.equal(next.external_loan_no, "");
  assert.equal(next.principal_balance, "");
});

test("a new form's as-of date is today", () => {
  assert.equal(emptyExistingLoanForm(TODAY).as_of_date, TODAY);
});

test("a server error opens the step that holds its field, the earliest step first", () => {
  assert.equal(stepForErrors({ external_loan_no: ["Loan No. X is already on file."] }), "member");
  assert.equal(stepForErrors({ borrower_id: ["This member has withdrawn."] }), "member");
  assert.equal(stepForErrors({ maturity_date: ["…"] }), "terms");
  assert.equal(stepForErrors({ other_fee_detail: ["…"] }), "terms");
  assert.equal(stepForErrors({ principal_balance: ["…"], interest_balance: ["…"] }), "review");
  assert.equal(stepForErrors({ as_of_date: ["…"], principal_amount: ["…"] }), "terms");
  assert.equal(stepForErrors({ interest_balance: ["…"], loan_product_id: ["…"] }), "member");
  // No field of the form, or no message: no step opens.
  assert.equal(stepForErrors({ loan: ["Something about the whole entry."] }), null);
  assert.equal(stepForErrors({ principal_amount: [] }), null);
});

test("every request field belongs to exactly one step", () => {
  const all = EXISTING_LOAN_STEPS.flatMap((s) => s.fields ?? []);
  assert.equal(new Set(all).size, all.length);
  const request = existingLoanRequest(filled());
  assert.ok(request);
  assert.deepEqual(Object.keys(request).sort(), [...all].sort());
});

test("a 422 shows one message per field", () => {
  assert.deepEqual(firstMessages({ principal_balance: ["First.", "Second."], purpose: [] }), {
    principal_balance: "First.",
  });
});

test("missing fields are named by label, and the other fee needs its detail", () => {
  assert.deepEqual(missingFields(filled()), {});
  const blank = missingFields(emptyExistingLoanForm(TODAY));
  assert.equal(blank.borrower_id, "Member");
  assert.equal(blank.principal_balance, "Principal Balance");
  assert.equal(blank.as_of_date, undefined);
  assert.equal(blank.maturity_date, undefined);
  assert.equal(missingFields({ ...filled(), other_fee_amount: "50" }).other_fee_detail, "Other Fee detail");
  assert.equal(missingFields({ ...filled(), other_fee_amount: "0.00" }).other_fee_detail, undefined);
});

test("the body goes up as typed, trimmed, with blank optional fields as null", () => {
  assert.equal(existingLoanRequest(emptyExistingLoanForm(TODAY)), null);
  assert.deepEqual(existingLoanRequest(filled()), {
    borrower_id: 7,
    loan_product_id: 3,
    external_loan_no: "MCC-0001",
    purpose: null,
    principal_amount: "10000",
    interest_rate: "3.25",
    payment_frequency: "monthly",
    term_in_months: "12",
    date_released: "2026-01-15",
    maturity_date: null,
    interest_amount: null,
    processing_fee: "100",
    service_fee: null,
    other_fee_detail: null,
    other_fee_amount: null,
    as_of_date: "2026-11-30",
    principal_balance: "1666.70",
    interest_balance: "300",
  });
});

test("the frequency defaults to the product's own", () => {
  const product = (extra: Record<string, unknown>) => ({ id: 1, payment_frequency: "weekly", ...extra }) as unknown as LoanProduct;
  assert.equal(productDefaultFrequency(product({})), "weekly");
  assert.equal(productDefaultFrequency(product({ frequencies: ["daily", "monthly"] })), "daily");
  assert.equal(productDefaultFrequency(product({ payment_frequency: undefined })), "monthly");
});

test("the previous loan no. is optional: blank goes up as null and never blocks the save", () => {
  const blankNo = { ...filled(), external_loan_no: "   " };
  assert.deepEqual(missingFields(blankNo), {});
  assert.equal(existingLoanRequest(blankNo)?.external_loan_no, null);
  assert.equal(missingFields(emptyExistingLoanForm(TODAY)).external_loan_no, undefined);
});

test("the body never carries a loan number of the server's own", () => {
  const body = existingLoanRequest(filled());
  assert.ok(body);
  for (const key of ["loan_account_number", "loan_number", "display_number", "next", "number"]) {
    assert.equal(key in body, false, key);
  }
});
