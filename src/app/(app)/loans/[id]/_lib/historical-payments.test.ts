/**
 * A registered existing loan's past payments beside its receipts: read from
 * `historical_payments` as sent, marked "Recorded at registration", with no
 * receipt, Void or share action.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { RECORDED_AT_REGISTRATION, historyShowsBuildUp, readHistoricalPayments } from "./historical-payments";

const PAST = {
  id: 3,
  historical: true,
  label: "Recorded at registration",
  sequence: 1,
  payment_date: "2026-02-15",
  amount: "1900.00",
  method: "cash",
  method_label: "Cash",
  reference_number: "OR-118",
  remarks: null,
  principal_applied: "1500.00",
  interest_applied: "300.00",
  penalty_applied: "50.00",
  insurance_applied: "0.00",
  build_up: "50.00",
  overpayment: "0.00",
  allocations: [],
};

test("each past payment reads as the server sends it, figures untouched", () => {
  const [row] = readHistoricalPayments({ data: [], historical_payments: [PAST] });
  assert.deepEqual(row, {
    id: 3,
    label: "Recorded at registration",
    date: "2026-02-15",
    amount: "1900.00",
    method: "Cash",
    reference: "OR-118",
    remarks: null,
    principal: "1500.00",
    interest: "300.00",
    penalty: "50.00",
    insurance: "0.00",
    buildUp: "50.00",
    overpayment: "0.00",
  });
});

test("a loan that wasn't registered, or an answer without the list, has none", () => {
  assert.deepEqual(readHistoricalPayments({ data: [], historical_payments: [] }), []);
  assert.deepEqual(readHistoricalPayments({ data: [] }), []);
  assert.deepEqual(readHistoricalPayments(null), []);
  assert.deepEqual(readHistoricalPayments({ historical_payments: [{ amount: "1.00" }] }), []);
});

test("a missing label still reads Recorded at registration", () => {
  const [row] = readHistoricalPayments({ historical_payments: [{ ...PAST, label: undefined }] });
  assert.equal(row.label, RECORDED_AT_REGISTRATION);
});

test("the build-up column shows only when a past payment recorded some", () => {
  const rows = readHistoricalPayments({ historical_payments: [PAST] });
  assert.equal(historyShowsBuildUp(rows), true);
  assert.equal(historyShowsBuildUp(readHistoricalPayments({ historical_payments: [{ ...PAST, build_up: "0.00" }] })), false);
});

test("the list has no receipt, Void or share action", () => {
  const component = readFileSync(join(process.cwd(), "src/app/(app)/loans/[id]/_components/historical-payments.tsx"), "utf8");
  assert.doesNotMatch(component, /onVoid|PermissionButton|ShareReceipt|share-link|receipt_number/);
  assert.match(component, /row\.label/);
});
