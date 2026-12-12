import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DUPLICATE_FALLBACK,
  confirmationHolds,
  confirmedBody,
  duplicateIdentity,
  duplicateRefusal,
  previewDuplicate,
  warningsWithoutDuplicate,
} from "./duplicate";

const SENTENCE = "This member already has a loan released on Jan 15, 2026 for ₱10,000.00 (EXST-00001). Save anyway only if it is a different loan.";

function refusal(status: number, data: unknown) {
  return { response: { status, data } };
}

test("a 422 possible_duplicate reads as the server's sentence and the loan it matches", () => {
  const err = refusal(422, {
    message: SENTENCE,
    code: "possible_duplicate",
    errors: { possible_duplicate: [SENTENCE] },
    duplicate_of: { display_number: "EXST-00001" },
  });
  assert.deepEqual(duplicateRefusal(err), { message: SENTENCE, displayNumber: "EXST-00001" });
});

test("the sentence falls back to the answer's message, then to fixed words", () => {
  assert.equal(duplicateRefusal(refusal(422, { code: "possible_duplicate", message: "Look again." }))?.message, "Look again.");
  assert.deepEqual(duplicateRefusal(refusal(422, { code: "possible_duplicate" })), { message: DUPLICATE_FALLBACK, displayNumber: null });
});

test("any other failure is not a duplicate", () => {
  assert.equal(duplicateRefusal(refusal(422, { errors: { external_loan_no: ["Loan No. X is already on file."] } })), null);
  assert.equal(duplicateRefusal(refusal(409, { code: "possible_duplicate" })), null);
  assert.equal(duplicateRefusal(refusal(500, {})), null);
  assert.equal(duplicateRefusal(new Error("Network Error")), null);
  assert.equal(duplicateRefusal(undefined), null);
});

test("the preview's notice reads from possible_duplicate, and none when it is null", () => {
  assert.deepEqual(previewDuplicate({ possible_duplicate: { code: "possible_duplicate", display_number: "EXST-00001", message: SENTENCE } }), {
    message: SENTENCE,
    displayNumber: "EXST-00001",
  });
  assert.equal(previewDuplicate({ possible_duplicate: null }), null);
  assert.equal(previewDuplicate(null), null);
});

test("the duplicate sentence leaves the warnings list, since the notice above Save shows it", () => {
  const warnings = [
    { field: "possible_duplicate", message: SENTENCE },
    { field: "maturity_date", message: "Maturity date filled in." },
  ];
  assert.deepEqual(warningsWithoutDuplicate(warnings), [warnings[1]]);
});

test("Save anyway resends the same entry, confirmed, without touching the original", () => {
  const body = { borrower_id: 7, principal_amount: "10000" };
  assert.deepEqual(confirmedBody(body), { borrower_id: 7, principal_amount: "10000", confirm_duplicate: true });
  assert.equal("confirm_duplicate" in body, false);
});

const ENTRY = { borrower_id: 7, date_released: "2026-01-15", principal_amount: "10000" };

test("a confirmation holds only for the member, release date and amount it was given for", () => {
  const given = duplicateIdentity(ENTRY);
  assert.equal(confirmationHolds(given, duplicateIdentity({ ...ENTRY })), true);
  assert.equal(confirmationHolds(given, duplicateIdentity({ ...ENTRY, borrower_id: 8 })), false);
  assert.equal(confirmationHolds(given, duplicateIdentity({ ...ENTRY, date_released: "2026-01-16" })), false);
  assert.equal(confirmationHolds(given, duplicateIdentity({ ...ENTRY, principal_amount: "10000.50" })), false);
  assert.equal(confirmationHolds(given, duplicateIdentity({ ...ENTRY, borrower_id: null })), false);
});

test("no confirmation was given: nothing holds, so confirm_duplicate is never sent on its own", () => {
  assert.equal(confirmationHolds(null, duplicateIdentity(ENTRY)), false);
});

test("an unrelated edit leaves a confirmation standing; stray spaces in the amount don't count as a change", () => {
  const given = duplicateIdentity(ENTRY);
  assert.equal(confirmationHolds(given, duplicateIdentity({ ...ENTRY, principal_amount: " 10000 " })), true);
});

test("a refusal naming several matches reads its sentence as sent, naming the first match", () => {
  const sentence = "This member already has a loan released on Jan 15, 2026 for ₱10,000.00 (EXST-00001 and 2 more).";
  const err = refusal(422, {
    code: "possible_duplicate",
    errors: { possible_duplicate: [sentence] },
    duplicate_of: [{ display_number: "EXST-00001" }, { display_number: "EXST-00002" }],
  });
  assert.deepEqual(duplicateRefusal(err), { message: sentence, displayNumber: "EXST-00001" });
});
