/**
 * A registered existing loan's history on the Statement of Account (backend
 * Wave 2): the `historical_payment` line, its past penalties and its
 * reconciliation adjustments read in the server's words and are marked
 * "Recorded at registration" where a receipt number would be.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { SOA_HISTORY_MARK, buildStatementOfAccountDoc, soaLineIsHistory, soaLoanIsRegistered } from "./report-builders";

const PAST_PAYMENT = {
  type: "historical_payment",
  kind: "historical_payment",
  historical: true,
  voided: false,
  date: "2026-02-15",
  receipt_number: null,
  payment_method: "Cash",
  reference_number: "OR-118",
  particulars: "Recorded at registration: payment OR-118",
  amount_paid: 1900,
  debit: null,
  credit: 1850,
  principal_applied: 1500,
  interest_applied: 300,
  penalty_applied: 50,
  insurance_applied: 0,
  build_up_applied: 50,
  overpayment_applied: 0,
  principal_balance: 8500,
};

test("history lines are known by their flag or their kind; a Lendy payment isn't one", () => {
  assert.equal(soaLineIsHistory(PAST_PAYMENT), true);
  assert.equal(soaLineIsHistory({ type: "charge", kind: "historical_penalty" }), true);
  assert.equal(soaLineIsHistory({ type: "adjustment", kind: "reconciliation_adjustment" }), true);
  assert.equal(soaLineIsHistory({ type: "repayment", kind: "repayment", receipt_number: "RCP-1" }), false);
  assert.equal(soaLineIsHistory({ type: "charge", kind: "penalty_charge" }), false);
});

test("a past payment reads its words, parts and amount, with the history mark for its reference", () => {
  const doc = buildStatementOfAccountDoc({ loan: { display_number: "OLD-0001" }, schedule: [], transactions: [PAST_PAYMENT] });
  const tables = doc.sections.filter((s) => s.kind === "table");
  const line = tables.flatMap((t) => (t.kind === "table" ? t.rows : [])).find((r) => r.reference === SOA_HISTORY_MARK);
  assert.ok(line, "the past payment is listed");
  assert.equal(line.reference, SOA_HISTORY_MARK);
  assert.equal(line.amount_paid, 1900);
  assert.equal(line.credit, 1850);
  assert.equal(line.principal_applied, 1500);
  assert.equal(line.build_up_applied, 50);
  assert.equal(line.method, "Cash (Ref. OR-118)");
  // Its words read naturally.
  assert.equal(line.particulars, "Payment OR-118 recorded at registration");
});

test("a registered loan's Total Paid says paid before registration; an imported loan's keeps the import", () => {
  const kpis = (doc: ReturnType<typeof buildStatementOfAccountDoc>) =>
    doc.sections.flatMap((s) => (s.kind === "kpi_grid" ? s.items : []));
  const registered = buildStatementOfAccountDoc({
    loan: { display_number: "OLD-0001" },
    summary: { total_paid: 1900, paid_before_import: 1900 },
    schedule: [],
    transactions: [PAST_PAYMENT],
  });
  assert.match(JSON.stringify(kpis(registered)), /paid before registration/);
  assert.doesNotMatch(JSON.stringify(registered), /Before the Import|before the import/);
  const imported = buildStatementOfAccountDoc({
    loan: { external_loan_no: "BC-07" },
    summary: { total_paid: 1900, paid_before_import: 1900 },
    schedule: [],
    transactions: [{ type: "paid_before_import", kind: "adjustment", particulars: "Paid before the loan was imported", credit: 1900 }],
  });
  assert.match(JSON.stringify(imported), /paid before the import/);
});

test("the loan's registration_source decides; history lines only when it isn't sent", () => {
  assert.equal(soaLoanIsRegistered({ registration_source: "existing_loan" }, []), true);
  assert.equal(soaLoanIsRegistered({ registration_source: "csv_import" }, [PAST_PAYMENT]), false);
  assert.equal(soaLoanIsRegistered({ registration_source: "application" }, []), false);
  assert.equal(soaLoanIsRegistered({}, [PAST_PAYMENT]), true);
  assert.equal(soaLoanIsRegistered(null, []), false);
});

test("a registered loan with no history lines still reads paid before registration", () => {
  const doc = buildStatementOfAccountDoc({
    loan: { display_number: "OLD-0002", registration_source: "existing_loan", registration_source_label: "Registered existing loan" },
    summary: { total_paid: 500, paid_before_import: 500 },
    schedule: [],
    transactions: [],
  });
  assert.match(JSON.stringify(doc), /Paid Before Registration/);
  assert.doesNotMatch(JSON.stringify(doc), /Before the Import|before the import/);
});
