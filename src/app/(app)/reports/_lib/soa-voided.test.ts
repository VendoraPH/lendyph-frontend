/**
 * A voided loan's Statement of Account ("A voided loan owes nothing", #450 and
 * #742): a notice near the top says nothing is owed, and every figure and line
 * stays as the server sent it, because the statement is the loan's history.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { SOA_VOIDED_NOTICE, buildStatementOfAccountDoc } from "./report-builders";

const statement = (status: string) => ({
  as_of: "2026-12-10",
  loan: { id: 7, display_number: "LN-000007", status, principal_amount: 10000 },
  borrower: { full_name: "Juan Dela Cruz" },
  summary: { total_paid: 1500, outstanding_balance: null, overdue_amount: null },
  schedule: [{ period_number: 1, due_date: "2026-11-15", principal_due: 1000, interest_due: 300, total_due: 1300 }],
  schedule_totals: { principal_due: 1000, interest_due: 300, total_due: 1300 },
  transactions: [{ date: "2026-11-10", particulars: "Payment RCP-1", amount_paid: 1500, credit: 1500 }],
  transaction_totals: { amount_paid: 1500, credit: 1500 },
});

test("a voided loan's statement opens with the notice, before the particulars", () => {
  const doc = buildStatementOfAccountDoc(statement("void"));
  assert.deepEqual(doc.sections[0], { kind: "note", text: SOA_VOIDED_NOTICE });
  assert.equal(SOA_VOIDED_NOTICE, "Voided: nothing is owed on this loan.");
});

test("the voided statement keeps every section, figure and line the server sent", () => {
  const voided = buildStatementOfAccountDoc(statement("void"));
  const current = buildStatementOfAccountDoc(statement("ongoing"));
  // Only the notice is added; the status row reads the loan's own status.
  assert.deepEqual(
    voided.sections.slice(1).map((s) => s.kind),
    current.sections.map((s) => s.kind),
  );
  const tables = voided.sections.filter((s) => s.kind === "table");
  assert.equal(tables.length, 2);
  for (const table of tables) assert.equal(table.kind === "table" && table.rows.length, 1);
});

test("a statement for any other loan has no voided notice", () => {
  for (const status of ["ongoing", "released", "completed", "defaulted", "restructured"]) {
    const doc = buildStatementOfAccountDoc(statement(status));
    assert.equal(
      doc.sections.some((s) => s.kind === "note" && s.text === SOA_VOIDED_NOTICE),
      false,
      status,
    );
  }
});
