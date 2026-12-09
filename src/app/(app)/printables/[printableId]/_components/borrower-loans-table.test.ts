import { test } from "node:test";
import assert from "node:assert/strict";
import type { Loan } from "@/types";
import { outstandingCell } from "./borrower-loans-table";

const loan = (total_outstanding: unknown) => ({ id: 1, status: "ongoing", total_outstanding }) as unknown as Loan;

test("a voided loan's null outstanding prints a dash, never ₱0.00", () => {
  assert.equal(outstandingCell(loan(null)), "—");
  assert.equal(outstandingCell({ id: 2, status: "void" } as unknown as Loan), "—");
});

test("the outstanding the server sent prints as it is, zero included", () => {
  assert.equal(outstandingCell(loan("12500.50")), "₱12,500.50");
  assert.equal(outstandingCell(loan(0)), "₱0.00");
});
