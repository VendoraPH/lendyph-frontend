import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  CASH_REFERENCE_PATTERN,
  PAYMENT_CASH_SERIES,
  TIME_DEPOSIT_CASH_SERIES,
  cashAutoReference,
  cashReferencePattern,
  cashReferenceParams,
  paymentCashAutoReference,
  savedReferencesText,
  seriesAutoReference,
} from "./cash-reference";

describe("a cash entry's automatic reference number", () => {
  test("cash shows the server's next CSH number, read-only", () => {
    const field = cashAutoReference(true, "cash", "CSH-1002325-2026-0006");
    assert.equal(field?.value, "CSH-1002325-2026-0006");
    assert.match(field?.hint ?? "", /confirmed when the entry saves/);
  });

  test("without a preview the field still locks and says the number comes on save", () => {
    const field = cashAutoReference(true, "cash", null);
    assert.equal(field?.value, "");
    assert.match(field?.hint ?? "", /when saved/);
  });

  test("anything that isn't a CSH number is not shown", () => {
    assert.equal(cashAutoReference(true, "cash", "SC-20261121-000001")?.value, "");
    assert.equal(cashAutoReference(true, "cash", "")?.value, "");
  });

  test("other methods keep the typed field", () => {
    for (const method of ["gcash", "maya", "bank_transfer", "online"] as const) {
      assert.equal(cashAutoReference(true, method, "CSH-1-2026-0001"), null);
    }
  });

  test("a build without the feature keeps today's optional cash field", () => {
    assert.equal(cashAutoReference(false, "cash", "CSH-1-2026-0001"), null);
  });

  test("the format: CSH, the admin id, the year and a 4-digit (or longer) sequence", () => {
    assert.match("CSH-1002325-2026-0001", CASH_REFERENCE_PATTERN);
    assert.match("CSH-7-2027-10000", CASH_REFERENCE_PATTERN);
    assert.doesNotMatch("CSH-1002325-26-0001", CASH_REFERENCE_PATTERN);
    assert.doesNotMatch("CSH-1002325-2026-001", CASH_REFERENCE_PATTERN);
  });
});

describe("a cash time deposit placement's automatic reference number", () => {
  test("cash shows the server's next TD number, read-only", () => {
    const field = seriesAutoReference(TIME_DEPOSIT_CASH_SERIES, true, "cash", "TD-0012-2026-0006");
    assert.equal(field?.value, "TD-0012-2026-0006");
    assert.match(field?.hint ?? "", /next TD reference number\. It is confirmed when the placement saves/);
  });

  test("with no preview, or a number from another series, the field locks empty", () => {
    const empty = seriesAutoReference(TIME_DEPOSIT_CASH_SERIES, true, "cash", null);
    assert.equal(empty?.value, "");
    assert.match(empty?.hint ?? "", /Cash placements get the next TD reference number when saved/);
    assert.equal(seriesAutoReference(TIME_DEPOSIT_CASH_SERIES, true, "cash", "CSH-1-2026-0001")?.value, "");
  });

  test("other methods, paying from savings, and a build without the feature keep the typed field", () => {
    for (const method of ["gcash", "maya", "bank_transfer", "savings"]) {
      assert.equal(seriesAutoReference(TIME_DEPOSIT_CASH_SERIES, true, method, "TD-1-2026-0001"), null);
    }
    assert.equal(seriesAutoReference(TIME_DEPOSIT_CASH_SERIES, false, "cash", "TD-1-2026-0001"), null);
  });
});

describe("a cash loan payment's automatic reference number (LLMP-4)", () => {
  test("cash shows the server's next PYMT number, read-only", () => {
    const field = paymentCashAutoReference("cash", "PYMT-2026-0007");
    assert.equal(field?.value, "PYMT-2026-0007");
    assert.match(field?.hint ?? "", /next PYMT reference number\. It is confirmed when the payment saves/);
  });

  test("with no preview (no payments:create, or a failed request) the field locks empty", () => {
    const field = paymentCashAutoReference("cash", null);
    assert.equal(field?.value, "");
    assert.match(field?.hint ?? "", /Cash payments get the next PYMT reference number when saved/);
  });

  test("a number from another series is not shown", () => {
    assert.equal(paymentCashAutoReference("cash", "CSH-0001-2026-0001")?.value, "");
    assert.equal(paymentCashAutoReference("cash", "PYMT-0001-2026-0001")?.value, "");
  });

  test("every other method keeps the typed field", () => {
    for (const method of ["gcash", "maya", "bank_transfer", "online"]) {
      assert.equal(paymentCashAutoReference(method, "PYMT-2026-0001"), null);
    }
  });

  test("the format: PYMT, the year and a 4-digit (or longer) sequence, no id part", () => {
    const pattern = cashReferencePattern(PAYMENT_CASH_SERIES);
    assert.equal(pattern.source, String.raw`^PYMT-\d{4}-\d{4,}$`);
    assert.match("PYMT-2026-0001", pattern);
    assert.match("PYMT-2027-12345", pattern);
    assert.doesNotMatch("PYMT-26-0001", pattern);
    assert.doesNotMatch("PYMT-2026-001", pattern);
    assert.doesNotMatch("PYMT-0012-2026-0001", pattern);
  });

  test("the series with an id part keep their own format", () => {
    assert.equal(cashReferencePattern(TIME_DEPOSIT_CASH_SERIES).source, String.raw`^TD-\d+-\d{4}-\d{4,}$`);
  });
});

describe("a bulk batch of cash entries", () => {
  test("each entry gets its own number, starting with the preview", () => {
    const field = cashAutoReference(true, "cash", "CSH-0001-2026-0004", 3);
    assert.equal(field?.value, "CSH-0001-2026-0004");
    assert.equal(field?.hint, "Each entry gets its own CSH reference number when saved, starting with this one.");
  });

  test("with no preview yet it still says each entry is numbered on save", () => {
    assert.equal(
      cashAutoReference(true, "cash", null, 2)?.hint,
      "Each cash entry gets its own CSH reference number when saved.",
    );
  });

  test("one selected row reads as a single entry", () => {
    assert.match(cashAutoReference(true, "cash", "CSH-0001-2026-0004", 1)?.hint ?? "", /confirmed when the entry saves/);
  });

  test("other methods keep the typed field whatever the batch size", () => {
    assert.equal(cashAutoReference(true, "gcash", "CSH-0001-2026-0004", 3), null);
  });
});

describe("the numbers a save got back, for its success message", () => {
  test("a batch reads as its first and last number", () => {
    assert.equal(
      savedReferencesText(["CSH-0001-2026-0004", "CSH-0001-2026-0005", "CSH-0001-2026-0006"]),
      "CSH-0001-2026-0004 to CSH-0001-2026-0006",
    );
  });

  test("one number reads as itself, and none as nothing", () => {
    assert.equal(savedReferencesText(["CSH-0001-2026-0004"]), "CSH-0001-2026-0004");
    assert.equal(savedReferencesText([]), "");
    assert.equal(savedReferencesText([null, undefined, ""]), "");
  });
});

describe("the preview asks for the date the record will carry", () => {
  test("a calendar date goes with the request", () => {
    assert.deepEqual(cashReferenceParams("2026-12-31"), { date: "2026-12-31" });
  });

  test("no date, a date still being typed or one that isn't a real day asks for today's", () => {
    for (const value of [null, undefined, "", "2026-12", "20261231", "2026-02-30"]) {
      assert.equal(cashReferenceParams(value), undefined, String(value));
    }
  });
});
