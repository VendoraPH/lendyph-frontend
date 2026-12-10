/**
 * A registered existing loan's history on the Ledger (backend Wave 2): the
 * new kinds read in words, sit in the column their kind says, are marked as
 * recorded at registration, and a past payment shows its own reference and
 * amount with no Void.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { historyDescription, ledgerKindLabel, ledgerRowPayment, readLoanLedger } from "./loan-ledger";

const zero = { principal: 0, interest: 0, penalty: 0, scb: 0 };

const ledger = readLoanLedger({
  rows: [
    {
      date: "2026-03-20",
      kind: "historical_penalty",
      historical: true,
      repayment_id: null,
      description: "Recorded at registration: late penalty, period 2",
      penalty: 50,
      balances: zero,
    },
    {
      date: "2026-04-15",
      kind: "historical_payment",
      historical: true,
      repayment_id: null,
      description: "Recorded at registration: payment OR-118",
      reference_number: "OR-118",
      amount_paid: 1900,
      principal: 1500,
      interest: 300,
      penalty: 50,
      insurance: 0,
      scb: 50,
      balances: zero,
    },
    {
      date: "2026-06-30",
      kind: "reconciliation_adjustment",
      historical: true,
      repayment_id: null,
      description: "Reconciliation adjustment at registration: Principal Balance",
      principal: -10,
      balances: zero,
    },
    { date: "2026-07-02", kind: "repayment", repayment_id: 7, description: "Payment", principal: 100, balances: zero },
  ],
  closing: zero,
});

test("each history kind reads in words", () => {
  assert.equal(ledgerKindLabel("historical_penalty"), "Penalty charged before Lendy");
  assert.equal(ledgerKindLabel("historical_payment"), "Payment before Lendy");
  assert.equal(ledgerKindLabel("reconciliation_adjustment"), "Reconciliation adjustment");
  for (const row of ledger?.rows ?? []) assert.doesNotMatch(row.label, /_/);
});

test("a past penalty raises what is owed, a past payment lowers it, a reconciliation by its sign", () => {
  const [penalty, payment, reconciliation] = ledger?.rows ?? [];
  assert.deepEqual(penalty.penalty, { debit: 50, credit: null });
  assert.deepEqual(payment.principal, { debit: null, credit: 1500 });
  assert.deepEqual(payment.scb, { debit: null, credit: 50 });
  assert.deepEqual(reconciliation.principal, { debit: null, credit: 10 });
});

test("history rows are marked; a Lendy payment isn't", () => {
  const rows = ledger?.rows ?? [];
  assert.deepEqual(
    rows.map((r) => r.historical),
    [true, true, true, false],
  );
  // History rows read naturally, never "Recorded at registration: payment".
  assert.equal(historyDescription(rows[0].description), "Late penalty for period 2 recorded at registration");
  assert.equal(historyDescription(rows[1].description), "Payment OR-118 recorded at registration");
  assert.equal(historyDescription(rows[2].description), "Principal Balance reconciled at registration");
  assert.equal(historyDescription("Recorded at registration: payment"), "Payment recorded at registration");
  assert.equal(historyDescription("Loan released"), "Loan released");
});

test("a past payment shows its own reference and amount, and never Void", () => {
  const payment = ledger?.rows[1];
  assert.ok(payment);
  assert.deepEqual(ledgerRowPayment(payment, undefined, "ongoing"), {
    refNo: "OR-118",
    amountPaid: 1900,
    voided: false,
    canVoid: false,
  });
  const penalty = ledger?.rows[0];
  assert.ok(penalty);
  assert.equal(ledgerRowPayment(penalty, undefined, "ongoing").refNo, "—");
});
