import { test } from "node:test";
import assert from "node:assert/strict";
import type { RegistrationDraft } from "@/types/existing-loan-registration";
import { errorsWithout, firstMessages, withoutKeys, formAfterSave, formFromDraft, stepBody, stepChanged } from "./draft-form";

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
