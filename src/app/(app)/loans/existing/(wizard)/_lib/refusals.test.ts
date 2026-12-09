/**
 * The backend's refusals after its money review (#446, cd0dab32), each placed
 * where the user can act on it: on its field's step, beside the step's
 * buttons, or with "Reload draft".
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { keyAfterFailure, keyForAttempt } from "./confirm-attempt";
import { adjustmentOwnsErrors, isStaleDraft, staleDraftDestination } from "./refusals";
import { looseMessages, stepForRefusal } from "./wizard-steps";

test("a Loan No. another loan took since step 2 sends the user back to Original Details", () => {
  const errors = { external_loan_no: ["Loan No. BC-07 is already on file …"] };
  assert.equal(stepForRefusal(errors), "details");
  assert.deepEqual(looseMessages(errors), []);
});

test("fees above the principal (also after a lower principal) show on Fees", () => {
  assert.equal(stepForRefusal({ items: ["The deductions are more than the original loan amount …"] }), "fees");
});

test("a past penalty on a period due after the as-of date shows on that row's period", () => {
  const errors = {
    "penalties.2.period_number": [
      "Period 11 falls due on Dec 15, 2026, after the balances-as-of date (Dec 9, 2026). Lendy charges its penalties from then on.",
    ],
  };
  assert.equal(stepForRefusal(errors), "payments");
});

test("a used Idempotency-Key is no field's: it shows beside the step's buttons", () => {
  const errors = {
    idempotency_key: ["This Idempotency-Key was already used to register another loan. Save again with a new key."],
  };
  assert.equal(stepForRefusal(errors), null);
  assert.deepEqual(looseMessages(errors), errors.idempotency_key);
  const answer = {
    idempotency_key: ["This Idempotency-Key was already used with a different answer about the opening balances. Save again with a new key."],
  };
  assert.deepEqual(looseMessages(answer), answer.idempotency_key);
});

test("an opening-balances answer the loan can't have shows on the Review answer", () => {
  const errors = {
    in_opening_balances: [
      "This loan was released on Jul 15, 2026, after the opening balances' date (Jun 30, 2026), so its balance can't be in them.",
    ],
  };
  assert.equal(stepForRefusal(errors), "review");
  assert.deepEqual(looseMessages(errors), []);
});

test("a 409 on a draft write means it was registered or discarded meanwhile", () => {
  assert.equal(isStaleDraft({ response: { status: 409, data: { message: "This draft was registered …" } } }), true);
  assert.equal(isStaleDraft({ response: { status: 422 } }), false);
  assert.equal(isStaleDraft(new Error("Network Error")), false);
});

test("Reload draft opens the loan, the list, or stays on a draft still open", () => {
  assert.equal(staleDraftDestination({ status: "registered", loan: { id: 31, display_number: "BC-07" } }), "/loans/31");
  assert.equal(staleDraftDestination({ status: "discarded", loan: null }), "/loans/existing");
  assert.equal(staleDraftDestination({ status: "draft", loan: null }), null);
});

test("an adjustment refused about an earlier step leaves the dialog for that step", () => {
  assert.equal(adjustmentOwnsErrors({ reason: ["…"], document_id: ["…"] }), true);
  assert.equal(adjustmentOwnsErrors({ external_loan_no: ["Loan No. BC-07 is already on file …"] }), false);
  assert.equal(adjustmentOwnsErrors({ items: ["…"] }), false);
});

test("a refused Idempotency-Key is never sent again: the next attempt makes a new one", () => {
  const used = {
    response: {
      status: 422,
      data: { message: "…", errors: { idempotency_key: ["This Idempotency-Key was already used to register another loan. Save again with a new key."] } },
    },
  };
  const kept = keyAfterFailure("key-1", used);
  assert.equal(kept, null);
  assert.equal(keyForAttempt(kept, () => "key-2"), "key-2");
  assert.equal(keyAfterFailure("key-1", { response: { status: 409, data: { message: "…" } } }), null);
});
