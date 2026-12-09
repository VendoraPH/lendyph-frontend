import { test } from "node:test";
import assert from "node:assert/strict";
import { documentPickerLabel } from "./document-picker-label";

test("a valid ID reads as the member page reads it, never its key", () => {
  assert.equal(documentPickerLabel({ label: "tin_id", type: "jpg" }), "TIN ID");
  assert.equal(documentPickerLabel({ label: null, type: "tin_id" }), "TIN ID");
  assert.equal(documentPickerLabel({ label: "", type: "drivers_license" }), "Driver's License");
});

test("any other document keeps its label, else its file type in words", () => {
  assert.equal(documentPickerLabel({ label: "Ledger card 2019.pdf", type: "pdf" }), "Ledger card 2019.pdf");
  assert.equal(documentPickerLabel({ label: null, type: "jfif" }), "JPG");
  assert.equal(documentPickerLabel({ label: null, type: "barangay_clearance" }), "Barangay Clearance");
});
