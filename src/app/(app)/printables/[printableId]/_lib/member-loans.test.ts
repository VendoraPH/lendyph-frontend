import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { isActiveLoanStatus, isCollectibleLoanStatus } from "@/constants";
import { LOAN_STATUS_COLORS } from "@/constants";
import type { Loan } from "@/types";
import {
  LOAN_PICKER_TABS,
  loanPickerCounts,
  loanPickerStatus,
  loanPickerTab,
  loansForPrintable,
  memberLoanParams,
} from "./member-loans";

describe("one member's loans on the printable picker", () => {
  test("reads the summary rows, which hold every figure the table shows", () => {
    assert.deepEqual(memberLoanParams(12), { borrower_id: 12, view: "summary" });
  });
});

describe("the picker's tabs", () => {
  test("a loan still for approval, a draft and an approved loan are not released, never Closed", () => {
    for (const status of ["draft", "for_review", "approved"]) {
      assert.equal(loanPickerTab(status), "not_released", status);
    }
  });

  test("released loans are Active, under every spelling", () => {
    for (const status of ["released", "ongoing", "current", "past_due"]) {
      assert.equal(loanPickerTab(status), "active", status);
    }
  });

  test("a defaulted loan is still collectible, so it is listed under Active, never Closed", () => {
    // The usual subject of a demand letter. The picker's Active tab is the
    // collectible loans; the shared active-loan rule (current loans) still
    // reads it as not active.
    assert.equal(loanPickerTab("defaulted"), "active");
    assert.equal(isCollectibleLoanStatus("defaulted"), true);
    assert.equal(isActiveLoanStatus("defaulted"), false);
  });

  test("finished and never-released loans are Closed", () => {
    for (const status of ["completed", "closed", "restructured", "rejected", "void"]) {
      assert.equal(loanPickerTab(status), "closed", status);
    }
  });

  test("the tabs read in words, in order, and every loan counts once under All", () => {
    assert.deepEqual(
      LOAN_PICKER_TABS.map((tab) => [tab.key, tab.label]),
      [
        ["active", "Active"],
        ["not_released", "Not yet released"],
        ["closed", "Closed"],
        ["all", "All"],
      ],
    );
    const counts = loanPickerCounts([
      { status: "for_review" },
      { status: "ongoing" },
      { status: "completed" },
      { status: "draft" },
      { status: "defaulted" },
    ]);
    assert.deepEqual(counts, { active: 2, not_released: 2, closed: 1, all: 5 });
  });
});

const row = (fields: Partial<Loan>) => ({ id: 1, status: "ongoing", ...fields }) as Loan;

describe("the picker's status label", () => {
  test("a loan past grace reads Past Due, as the Loans list reads it (display_status)", () => {
    const loan = row({ status: "ongoing", display_status: "past_due" });
    assert.deepEqual(loanPickerStatus(loan), { label: "Past Due", className: LOAN_STATUS_COLORS.past_due });
  });

  test("without display_status a loan reads its own status", () => {
    assert.equal(loanPickerStatus(row({ status: "ongoing" })).label, "Current");
    assert.equal(loanPickerStatus(row({ status: "void" })).label, "Voided");
    assert.equal(loanPickerStatus(row({ status: "defaulted", display_status: "defaulted" })).label, "Defaulted");
  });

  test("a loan for approval names its step, as on the Loans list", () => {
    const loan = row({ status: "for_review", current_status_label: "Credit Check" });
    assert.equal(loanPickerStatus(loan).label, "For Approval - Credit Check");
  });
});

describe("the loans a document can be printed for", () => {
  const loans = [row({ id: 1, status: "ongoing" }), row({ id: 2, status: "void" }), row({ id: 3, status: "completed" })];

  test("the demand letter leaves voided loans out: nothing is owed on them", () => {
    assert.deepEqual(loansForPrintable(loans, "demand_letter").map((l) => l.id), [1, 3]);
    assert.deepEqual(loanPickerCounts(loansForPrintable(loans, "demand_letter")).closed, 1);
  });

  test("every other loan document still lists them (the Statement is history)", () => {
    for (const id of ["disclosure_statement", "promissory_note", "amortization_schedule", "release_voucher"]) {
      assert.deepEqual(loansForPrintable(loans, id).map((l) => l.id), [1, 2, 3], id);
    }
  });
});
