/**
 * The read-only Loan No.: what the field shows while the preview loads, once it
 * is read, when the read fails and after a save; and that the preview is never
 * part of a request body.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  NUMBER_HINT,
  NUMBER_LOADING,
  numberFieldPlaceholder,
  numberFieldValue,
  numberForReview,
  readNextNumber,
  savedMessage,
  viewFromRead,
} from "./next-number";

test("the endpoint's answer is read flat or wrapped, and trimmed", () => {
  assert.equal(readNextNumber({ next: "EXST-00012" }), "EXST-00012");
  assert.equal(readNextNumber({ success: true, data: { next: " EXST-00001 " } }), "EXST-00001");
});

test("an answer with no usable number reads as none", () => {
  for (const body of [undefined, null, "EXST-00012", {}, { next: "" }, { next: "  " }, { next: 12 }, { data: null }, { data: {} }, { next: "X".repeat(21) }]) {
    assert.equal(readNextNumber(body), null, JSON.stringify(body));
  }
});

test("loading: the field is empty and says loading, with the hint under it", () => {
  assert.deepEqual(NUMBER_LOADING, { status: "loading" });
  assert.equal(numberFieldValue(NUMBER_LOADING), "");
  assert.equal(numberFieldPlaceholder(NUMBER_LOADING), "Loading…");
  assert.equal(NUMBER_HINT, "Assigned when the loan is saved.");
});

test("number shown: the field holds the server's number", () => {
  const view = viewFromRead("EXST-00012");
  assert.equal(numberFieldValue(view), "EXST-00012");
  assert.equal(numberForReview(view), "EXST-00012");
});

test("request failed: no number, no loading text, the hint says it is assigned on save", () => {
  const view = viewFromRead(null);
  assert.deepEqual(view, { status: "unavailable" });
  assert.equal(numberFieldValue(view), "");
  assert.equal(numberFieldPlaceholder(view), "—");
  assert.equal(numberForReview(view), NUMBER_HINT);
  assert.equal(numberForReview(NUMBER_LOADING), NUMBER_HINT);
});

test("after a save the message names the number the server assigned, not the preview", () => {
  const preview = viewFromRead("EXST-00012");
  assert.equal(savedMessage("EXST-00013", "added"), "Loan EXST-00013 added");
  assert.equal(savedMessage("EXST-00013", "registered"), "Loan EXST-00013 registered");
  assert.notEqual(savedMessage("EXST-00013", "added"), `Loan ${numberFieldValue(preview)} added`);
});
