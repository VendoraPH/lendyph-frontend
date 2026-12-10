import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  countedUntilHint,
  firstPaymentDay,
  paymentDateRefusal,
  paymentDayAfterToday,
  paymentDayBlocked,
  paymentDayDisabled,
  paymentDayMalformed,
  paymentsCountedUntil,
} from "./payments-counted-until";

test("the as-of date is read from the loan only when it is a calendar day", () => {
  assert.equal(paymentsCountedUntil({ payments_counted_until: "2026-06-30" }), "2026-06-30");
  for (const loan of [{ payments_counted_until: null }, { payments_counted_until: "" }, { payments_counted_until: "2026-06-30T00:00:00Z" }, {}, null, undefined]) {
    assert.equal(paymentsCountedUntil(loan), null, JSON.stringify(loan));
  }
});

test("the as-of date and every day before it are blocked; the day after is open", () => {
  assert.equal(paymentDayBlocked("2026-06-30", "2026-06-30"), true);
  assert.equal(paymentDayBlocked("2026-01-01", "2026-06-30"), true);
  assert.equal(paymentDayBlocked("2026-07-01", "2026-06-30"), false);
  assert.equal(paymentDayBlocked("2026-06-30", null), false);
  assert.equal(paymentDayBlocked("", "2026-06-30"), false);
});

test("a day after Manila's today is refused; today and earlier days are open", () => {
  assert.equal(paymentDayAfterToday("2026-12-10", "2026-12-09"), true);
  assert.equal(paymentDayAfterToday("2027-01-01", "2026-12-31"), true);
  assert.equal(paymentDayAfterToday("2026-12-09", "2026-12-09"), false);
  assert.equal(paymentDayAfterToday("2026-12-08", "2026-12-09"), false);
  assert.equal(paymentDayAfterToday("", "2026-12-09"), false);
});

test("the Record Payment calendar disables counted days and days after today, and nothing between", () => {
  const today = "2026-12-09";
  assert.equal(paymentDayDisabled("2026-06-30", "2026-06-30", today), true, "the as-of date");
  assert.equal(paymentDayDisabled("2026-07-01", "2026-06-30", today), false, "the day after the as-of date");
  assert.equal(paymentDayDisabled(today, "2026-06-30", today), false, "today");
  assert.equal(paymentDayDisabled("2026-12-10", "2026-06-30", today), true, "tomorrow");
  assert.equal(paymentDayDisabled("2026-12-10", null, today), true, "tomorrow, with no as-of date");
  assert.equal(paymentDayDisabled("2026-01-01", null, today), false, "a past day, with no as-of date");
});

test("the hint names the as-of date in words, the same on any computer", () => {
  assert.equal(countedUntilHint("2026-06-30"), "The imported file counts payments up to Jun 30, 2026");
  assert.equal(countedUntilHint("2026-01-05"), "The imported file counts payments up to Jan 5, 2026");
  // A registered existing loan reads the server's own sentence (ImportedPaymentsCutoff::message()).
  assert.equal(
    countedUntilHint("2026-06-30", true),
    "This loan was registered with its payments up to Jun 30, 2026. Record only payments made after that date.",
  );
  assert.equal(countedUntilHint(null, true), null);
  assert.equal(countedUntilHint(null), null);
});

test("the first open day is the day after, across month and year ends", () => {
  assert.equal(firstPaymentDay("2026-06-30"), "2026-07-01");
  assert.equal(firstPaymentDay("2026-12-31"), "2027-01-01");
  assert.equal(firstPaymentDay("2028-02-28"), "2028-02-29");
  assert.equal(firstPaymentDay(null), null);
});

test("the server's refusal on the payment date is picked out for the field", () => {
  const words = "This loan's imported file already counts payments up to Jun 30, 2026. Record only payments made after that date.";
  assert.equal(paymentDateRefusal({ payment_date: [words] }), words);
  assert.equal(paymentDateRefusal({ amount_paid: ["x"] }), null);
  assert.equal(paymentDateRefusal(null), null);
});

test("Record Payment and Payment Entry block the counted days and days after today, and show the hint and refusal under the date", () => {
  const loanPage = readFileSync(join(process.cwd(), "src/app/(app)/loans/[id]/page.tsx"), "utf8");
  assert.match(loanPage, /disabled=\{\(day\) => paymentDayDisabled\(formatDateISO\(day\), countedUntil, todayISO\(\)\)\}/);
  assert.match(loanPage, /countedUntilHint\(countedUntil, loanIsRegistered\)/);
  assert.match(loanPage, /id="payment-date-error"/);

  const entry = readFileSync(join(process.cwd(), "src/app/(app)/payments/page.tsx"), "utf8");
  assert.match(entry, /min=\{firstPaymentDay\(entryCountedUntil\) \?\? undefined\}/);
  assert.match(entry, /max=\{todayISO\(\)\}/);
  assert.match(entry, /countedUntilHint\(entryCountedUntil, isRegisteredExistingLoan\(selectedLoan\)\)/);
  assert.match(entry, /id="payment-date-error"/);
  assert.match(entry, /const entryDayAfterToday = paymentDayAfterToday\(paymentDate, todayISO\(\)\);/);
  assert.match(entry, /entryDayCounted \|\|\s+entryDayAfterToday \|\|/);
  assert.match(entry, /"Choose another payment date\."/);
  assert.doesNotMatch(entry, /imported file counts\./);
});

test("Payment Entry's loan carries the as-of date from the server's row", async () => {
  const { mapLoanToActiveLoan } = await import("@/app/(app)/payments/_lib/active-loans");
  const row = { id: 4, status: "ongoing", payments_counted_until: "2026-06-30" } as Parameters<typeof mapLoanToActiveLoan>[0];
  assert.equal(paymentsCountedUntil(mapLoanToActiveLoan(row)), "2026-06-30");
  assert.equal(mapLoanToActiveLoan({ id: 5, status: "ongoing" } as Parameters<typeof mapLoanToActiveLoan>[0]).payments_counted_until, null);
});

test("Payment Entry's summary row says a loan is registered, so it reads the registered sentence", async () => {
  const { mapLoanToActiveLoan } = await import("@/app/(app)/payments/_lib/active-loans");
  const { isRegisteredExistingLoan } = await import("./imported-loan");
  type Row = Parameters<typeof mapLoanToActiveLoan>[0];
  const registered = mapLoanToActiveLoan({
    id: 6,
    status: "ongoing",
    payments_counted_until: "2026-06-30",
    registration_source: "existing_loan",
    registration_source_label: "Registered existing loan",
  } as Row);
  assert.equal(registered.registration_source, "existing_loan");
  assert.equal(
    countedUntilHint(paymentsCountedUntil(registered), isRegisteredExistingLoan(registered)),
    "This loan was registered with its payments up to Jun 30, 2026. Record only payments made after that date.",
  );
  const imported = mapLoanToActiveLoan({ id: 7, status: "ongoing", payments_counted_until: "2026-06-30", registration_source: "csv_import" } as Row);
  assert.equal(
    countedUntilHint(paymentsCountedUntil(imported), isRegisteredExistingLoan(imported)),
    "The imported file counts payments up to Jun 30, 2026",
  );
});

test("a typed date that isn't a calendar day (a 5-digit year, say) is malformed; an empty one isn't", () => {
  for (const day of ["20261-12-09", "2026-13-01", "2026-02-30", "2026-1-09", "12/09/2026", "2026-12-09T00:00"]) {
    assert.equal(paymentDayMalformed(day), true, day);
  }
  for (const day of ["", "2026-12-09", "2024-02-29"]) {
    assert.equal(paymentDayMalformed(day), false, day);
  }
});

test("Payment Entry's Post Payment waits for a well-formed date", () => {
  const page = readFileSync(join(process.cwd(), "src/app/(app)/payments/page.tsx"), "utf8");
  assert.match(page, /const entryDayMalformed = paymentDayMalformed\(paymentDate\)/);
  const disabled = /disabled=\{\s*isSubmitting \|\|[\s\S]*?\}\s*onClick=\{handleSubmit\}/.exec(page)?.[0] ?? "";
  assert.match(disabled, /entryDayMalformed/);
});

test("Payment Entry's Post Payment waits while the date is empty or the server refused it", () => {
  const page = readFileSync(join(process.cwd(), "src/app/(app)/payments/page.tsx"), "utf8");
  assert.match(page, /const entryDayMissing = paymentDate === ""/);
  const disabled = /disabled=\{\s*isSubmitting \|\|[\s\S]*?\}\s*onClick=\{handleSubmit\}/.exec(page)?.[0] ?? "";
  assert.match(disabled, /entryDayMissing/);
  assert.match(disabled, /entryDateError !== null/);
});
