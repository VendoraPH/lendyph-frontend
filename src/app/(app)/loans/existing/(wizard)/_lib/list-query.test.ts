import { test } from "node:test";
import assert from "node:assert/strict";
import { listParams, readTab, registrationHref, rowActions, rowLoanNumber, rowOutstanding, rowStatusLabel } from "./list-query";

test("each tab sends its status; All sends none, so drafts and registered loans both list", () => {
  assert.deepEqual(listParams("all", "", 1, 25), { page: 1, per_page: 25 });
  assert.deepEqual(listParams("drafts", "", 2, 25), { status: "draft", page: 2, per_page: 25 });
  assert.equal(listParams("registered", "", 1, 25).status, "registered");
  // Voided registrations show only on their own tab (?status=voided).
  assert.equal(listParams("voided", "", 1, 25).status, "voided");
  assert.equal(readTab("voided"), "voided");
});

test("the search goes up trimmed, with single spaces", () => {
  assert.equal(listParams("all", "  BC   07 ", 1, 25).search, "BC 07");
  assert.equal("search" in listParams("all", "   ", 1, 25), false);
});

test("an unknown tab reads All", () => {
  assert.equal(readTab("drafts"), "drafts");
  assert.equal(readTab("discarded"), "all");
  assert.equal(readTab(null), "all");
});

test("a draft can be continued or discarded by a creator; a registered loan opens", () => {
  assert.deepEqual(rowActions({ status: "draft", loan: null }, true), { openLoan: false, continueDraft: true, discard: true });
  assert.deepEqual(rowActions({ status: "draft", loan: null }, false), { openLoan: false, continueDraft: false, discard: false });
  assert.deepEqual(rowActions({ status: "registered", loan: { id: 7, display_number: "BC-07" } }, true), {
    openLoan: true,
    continueDraft: false,
    discard: false,
  });
});

test("a voided registration opens its loan, and can't be continued or discarded", () => {
  assert.deepEqual(rowActions({ status: "voided", loan: { id: 7, display_number: "BC-07" } }, true), {
    openLoan: true,
    continueDraft: false,
    discard: false,
  });
});

test("a registered loan's status is its status now; a draft reads Draft", () => {
  assert.equal(rowStatusLabel({ status: "registered", status_label: "Registered", display_status_label: "Past Due" }), "Past Due");
  assert.equal(rowStatusLabel({ status: "draft", status_label: "Draft", display_status_label: null }), "Draft");
  assert.equal(registrationHref(12), "/loans/existing/12");
});

test("a voided row's Total Outstanding reads a dash, never its old figure; so does any null", () => {
  assert.equal(rowOutstanding({ status: "voided", total_outstanding: "12500.00" }), null);
  assert.equal(rowOutstanding({ status: "voided", total_outstanding: null }), null);
  assert.equal(rowOutstanding({ status: "registered", total_outstanding: null }), null);
  assert.equal(rowOutstanding({ status: "registered", total_outstanding: "12500.00" }), "12500.00");
});

test("a draft's Loan No. says it is assigned on save; other rows read the server's number", () => {
  assert.equal(rowLoanNumber({ status: "draft", loan_number: null }), "Assigned on save");
  assert.equal(rowLoanNumber({ status: "draft", loan_number: "BC-07" }), "Assigned on save");
  assert.equal(rowLoanNumber({ status: "registered", loan_number: "EXST-00002" }), "EXST-00002");
  assert.equal(rowLoanNumber({ status: "voided", loan_number: null }), "—");
});
