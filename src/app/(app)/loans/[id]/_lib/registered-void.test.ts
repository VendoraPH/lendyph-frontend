/**
 * Voiding a registered existing loan through the loan page's void: offered
 * only on a registered loan still being repaid, to a `loans:void` holder, and
 * every refusal reads the server's sentence.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { VOID_LOAN_FALLBACK, offersRegisteredVoid, registeredVoidConfirm, voidLoanRefusal } from "./registered-void";

const httpError = (status: number, data: unknown) => ({ isAxiosError: true, request: {}, response: { status, data } });

test("Void shows on a registered loan still being repaid, for loans:void only", () => {
  const registered = { registration_source: "existing_loan", status: "ongoing" };
  assert.equal(offersRegisteredVoid(registered, true), true);
  assert.equal(offersRegisteredVoid({ ...registered, status: "released" }, true), true);
  assert.equal(offersRegisteredVoid(registered, false), false);
  for (const status of ["completed", "void", "defaulted", "restructured"]) {
    assert.equal(offersRegisteredVoid({ ...registered, status }, true), false, status);
  }
  assert.equal(offersRegisteredVoid({ registration_source: "csv_import", status: "ongoing" }, true), false);
  assert.equal(offersRegisteredVoid({ status: "ongoing" }, true), false);
});

test("each refusal reads the server's words", () => {
  const activity =
    "Existing loan OLD-0001 already has a payment and an adjustment recorded in Lendy, so it can't be voided. Correct it with a balance adjustment instead.";
  assert.equal(voidLoanRefusal(httpError(422, { message: activity, errors: { loan: [activity] } })), activity);
  const notRepaid = "Only a registered existing loan that is still being repaid can be voided.";
  assert.equal(voidLoanRefusal(httpError(422, { message: notRepaid, errors: { loan: [notRepaid] } })), notRepaid);
  const closed = "The void would post on Nov 30, 2026, in a closed month. Reopen the month first.";
  assert.equal(voidLoanRefusal(httpError(422, { message: closed, errors: { date: [closed] } })), closed);
  const collision = "Another change to this loan was saved at the same time. Reload and try again.";
  assert.equal(voidLoanRefusal(httpError(409, { message: collision })), collision);
  assert.equal(voidLoanRefusal(new Error("boom")), VOID_LOAN_FALLBACK);
});

test("the confirm names the loan and what voiding undoes", () => {
  const confirm = registeredVoidConfirm("OLD-0001");
  assert.equal(confirm.title, "Void registered loan OLD-0001?");
  assert.match(confirm.description, /opening position is reversed/);
  assert.match(confirm.description, /reversal/);
});

test("the loan page asks first and shows the server's words for any void", () => {
  const page = readFileSync(join(process.cwd(), "src/app/(app)/loans/[id]/page.tsx"), "utf8");
  assert.match(page, /offersRegisteredVoid\(loan, canVoidLoan\)/);
  assert.match(page, /toast\.error\(voidLoanRefusal\(err\)\)/);
  assert.doesNotMatch(page, /toast\.error\("We couldn't void the loan\. Please try again\."\)/);
  assert.match(page, /registeredVoidConfirm\(loanNumber\)/);
});
