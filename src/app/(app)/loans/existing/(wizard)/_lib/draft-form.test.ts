import { test } from "node:test";
import assert from "node:assert/strict";
import type { RegistrationDetails, RegistrationDraft } from "@/types/existing-loan-registration";
import {
  catalogFeePicked,
  catalogFeeRow,
  errorsWithout,
  firstMessages,
  withoutKeys,
  formAfterSave,
  formFromDraft,
  stepBody,
  stepChanged,
} from "./draft-form";

function draft(over: Partial<RegistrationDraft> = {}): RegistrationDraft {
  return {
    id: 4,
    status: "draft",
    status_label: "Draft",
    member: { id: 9, name: "Ana Cruz", borrower_code: "BRW-0009" },
    branch_id: 1,
    steps: {
      member: { borrower_id: 9 },
      details: {
        external_loan_no: "BC-07",
        loan_product_id: 2,
        principal_amount: "10000.00",
        interest_rate: "3",
        term: 6,
        frequency: "monthly",
        date_released: "2026-01-15",
        as_of_date: "2026-06-30",
        purpose: null,
        account_officer_id: null,
        scb_amount: "0.00",
      },
      fees: { items: [{ name: "Processing", type: "processing_fee", amount: "200.00", status: "deducted" }] },
      schedule: { rows: null },
      payments: {
        payments: [{ payment_date: "2026-02-15", amount: "1900.00", method: "cash", reference_number: null, remarks: null }],
        penalties: [],
      },
    },
    completed_steps: ["member", "details", "fees", "schedule", "payments"],
    confirmed: false,
    confirmed_figures: null,
    recorded_figures: null,
    adjustments: [],
    registration_fee: "20.00",
    opening_balances: { answer_required: false, as_of: null },
    in_opening_balances: null,
    loan: null,
    registered_at: null,
    created_at: null,
    updated_at: null,
    ...over,
  };
}

test("the form reads the draft as saved; a ₱0.00 build-up reads blank", () => {
  const form = formFromDraft(draft());
  assert.equal(form.borrower_id, 9);
  assert.equal(form.details.term, "6");
  assert.equal(form.details.scb_amount, "");
  assert.equal(form.schedule.adjusted, false);
  assert.equal(form.fees[0].key, "f0");
  assert.equal(form.payments[0].reference_number, "");
});

test("each step's body carries the typed text, with blanks as null where optional", () => {
  const form = formFromDraft(draft());
  form.details.purpose = "  ";
  assert.equal(stepBody("details", form).purpose, null);
  assert.equal(stepBody("details", form).scb_amount, null);
  assert.deepEqual(stepBody("schedule", form), { rows: null });
  form.schedule = { adjusted: true, rows: [{ period_number: 1, due_date: "2026-02-15", principal_due: " 1666.67", interest_due: "300" }] };
  assert.deepEqual(stepBody("schedule", form), {
    rows: [{ period_number: 1, due_date: "2026-02-15", principal_due: "1666.67", interest_due: "300" }],
  });
  assert.deepEqual(stepBody("payments", form).penalties, []);
  assert.deepEqual(stepBody("reconciliation", form), { recorded: { principal: "", interest: "", penalty: "", insurance: "" } });
});

test("an unchanged saved step isn't sent again, since every save clears the confirmed balances", () => {
  const saved = draft();
  const form = formFromDraft(saved);
  assert.equal(stepChanged("fees", form, saved), false);
  form.fees[0].amount = "250";
  assert.equal(stepChanged("fees", form, saved), true);
});

test("a step the server hasn't saved is always sent", () => {
  const saved = draft({ completed_steps: ["member", "details"] });
  assert.equal(stepChanged("schedule", formFromDraft(saved), saved), true);
});

test("Reconciliation is sent until the balances are confirmed", () => {
  const open = draft();
  assert.equal(stepChanged("reconciliation", formFromDraft(open), open), true);
  const confirmed = draft({
    confirmed: true,
    recorded_figures: { principal: "5000.00", interest: "0.00", penalty: "0.00", insurance: "0.00" },
  });
  const form = formFromDraft(confirmed);
  assert.equal(stepChanged("reconciliation", form, confirmed), false);
  form.recorded.principal = "4999.00";
  assert.equal(stepChanged("reconciliation", form, confirmed), true);
});

test("after a terms save, the details and the re-made schedule read as the server holds them", () => {
  const before = formFromDraft(draft());
  before.details.principal_amount = "12000";
  before.schedule = { adjusted: true, rows: [] };
  before.fees[0].name = "typed, not saved";
  const after = formAfterSave(before, "details", draft());
  assert.equal(after.details.principal_amount, "10000.00");
  assert.equal(after.schedule.adjusted, false);
  assert.equal(after.fees[0].name, "typed, not saved");
});

test("refusals read one message per field, and a saved step's own messages clear", () => {
  const messages = firstMessages({ "items.0.amount": ["Enter the fee amount.", "x"], term: [] });
  assert.deepEqual(messages, { "items.0.amount": "Enter the fee amount." });
  assert.deepEqual(errorsWithout({ "items.0.amount": "a", itemsx: "b", term: "c" }, ["items"]), { itemsx: "b", term: "c" });
});

test("a change clears only its own fields' messages", () => {
  const errors = { "items.0.name": "a", "items.1.name": "b", items: "c" };
  assert.deepEqual(withoutKeys(errors, ["items.0.name", "items"]), { "items.1.name": "b" });
  assert.equal(withoutKeys(errors, ["term"]), errors);
});

test("step 2 sends the first payment date, co-makers and collateral; a blank date goes up as null", () => {
  const form = formFromDraft(draft());
  // A draft saved before Wave 2 has none of them.
  assert.equal(form.details.first_payment_date, "");
  assert.deepEqual(form.details.co_maker_ids, []);
  const body = stepBody("details", form);
  assert.equal(body.first_payment_date, null);
  assert.deepEqual(body.co_maker_ids, []);
  assert.deepEqual(body.collateral_ids, []);

  const saved = draft();
  const details = saved.steps.details as RegistrationDetails;
  saved.steps.details = { ...details, first_payment_date: "2026-02-28", co_maker_ids: [12, 14], collateral_ids: [3] };
  const read = formFromDraft(saved);
  assert.equal(stepBody("details", read).first_payment_date, "2026-02-28");
  assert.deepEqual(stepBody("details", read).co_maker_ids, [12, 14]);
  assert.deepEqual(stepBody("details", read).collateral_ids, [3]);
  assert.equal(stepChanged("details", read, saved), false);
  read.details.co_maker_ids = [12];
  assert.equal(stepChanged("details", read, saved), true);
});

test("a catalog fee goes up as its id and status only; a typed fee as typed", () => {
  const form = formFromDraft(draft());
  form.fees.push(
    catalogFeeRow("c1", {
      fee_id: 5,
      name: "Service Fee",
      type: "service_fee",
      type_label: "Service Fee",
      amount: "150.00",
      calculation: "percent",
      calculation_label: "1.5% of the loan amount",
    }),
  );
  form.fees[1].status = "deducted";
  assert.deepEqual(stepBody("fees", form).items, [
    { name: "Processing", type: "processing_fee", amount: "200.00", status: "deducted" },
    { fee_id: 5, status: "deducted" },
  ]);
  assert.equal(catalogFeePicked(form.fees, 5), true);
  assert.equal(catalogFeePicked(form.fees, 6), false);
});

test("a saved catalog fee reads back with its id, and is unchanged until its status changes", () => {
  const saved = draft();
  saved.steps.fees = { items: [{ fee_id: 5, name: "Service Fee", type: "service_fee", amount: "150.00", status: "deducted" }] };
  const form = formFromDraft(saved);
  assert.equal(form.fees[0].fee_id, 5);
  assert.equal(stepChanged("fees", form, saved), false);
  form.fees[0].status = "paid_separately";
  assert.equal(stepChanged("fees", form, saved), true);
});

test("the previous loan no. is optional and the details body never carries a loan number of the server's own", () => {
  const form = formFromDraft(draft());
  assert.equal(stepBody("details", form).external_loan_no, "BC-07");
  const blank = { ...form, details: { ...form.details, external_loan_no: "  " } };
  const body = stepBody("details", blank);
  assert.equal(body.external_loan_no, null);
  for (const key of ["loan_account_number", "loan_number", "display_number", "next", "number"]) {
    assert.equal(key in body, false, key);
  }
  const noOldNumber = draft();
  noOldNumber.steps.details = { ...(noOldNumber.steps.details as RegistrationDetails), external_loan_no: null };
  assert.equal(formFromDraft(noOldNumber).details.external_loan_no, "");
});
