/**
 * Save waits for the preview: both buttons open only on a preview ready for
 * exactly the inputs on screen, and a preview's 422 shows on its fields.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { ExistingLoanPreview } from "@/types/existing-loan";
import {
  failedPreview,
  previewView,
  saveGate,
  shownFieldErrors,
  type ExistingLoanPreviewOutcome,
} from "./preview-state";

const PREVIEW = { periods: 12 } as ExistingLoanPreview;
const ready = (key: string, attempt = 0): ExistingLoanPreviewOutcome => ({
  key,
  attempt,
  view: { status: "ready", preview: PREVIEW },
});

function refusal(errors: Record<string, string[]>) {
  return { isAxiosError: true, response: { status: 422, data: { message: "Invalid.", errors } } };
}

test("ready: the preview answered for these inputs, and nothing newer was asked", () => {
  const view = previewView("A", 0, { key: "A", attempt: 0 }, ready("A"));
  assert.equal(view.status, "ready");
  assert.deepEqual(saveGate(view), { enabled: true, reason: null });
});

test("debouncing: the inputs changed and the request hasn't gone out", () => {
  const view = previewView("B", 0, { key: "A", attempt: 0 }, ready("A"));
  assert.equal(view.status, "debouncing");
  assert.deepEqual(saveGate(view), { enabled: false, reason: "Waiting for the preview…" });
  assert.equal(previewView("A", 0, null, null).status, "debouncing");
});

test("loading: the request for these inputs is out", () => {
  const view = previewView("B", 0, { key: "B", attempt: 0 }, ready("A"));
  assert.equal(view.status, "loading");
  assert.deepEqual(saveGate(view), { enabled: false, reason: "Waiting for the preview…" });
});

test("stale: an answer for earlier inputs, or an earlier attempt, never opens Save", () => {
  assert.equal(saveGate(previewView("B", 0, { key: "B", attempt: 0 }, ready("A"))).enabled, false);
  // A Retry asks again: the answer to the attempt before it no longer counts.
  assert.equal(saveGate(previewView("A", 1, { key: "A", attempt: 0 }, ready("A", 0))).enabled, false);
  assert.equal(saveGate(previewView("A", 1, { key: "A", attempt: 1 }, ready("A", 0))).enabled, false);
  // A newer request went out after this answer (A, then B asked, then back to A).
  assert.equal(saveGate(previewView("A", 0, { key: "B", attempt: 0 }, ready("A"))).enabled, false);
});

test("failed: a refusal in words names its fields; any other failure asks for a retry", () => {
  const refused = failedPreview(
    refusal({
      principal_amount: ["Enter the amount in figures, like 12500 or 12500.50."],
      interest_balance: ["The interest balance can't be more than the interest."],
    }),
  );
  assert.deepEqual(refused.fieldErrors, {
    principal_amount: "Enter the amount in figures, like 12500 or 12500.50.",
    interest_balance: "The interest balance can't be more than the interest.",
  });
  const view = previewView("A", 0, { key: "A", attempt: 0 }, { key: "A", attempt: 0, view: refused });
  assert.deepEqual(saveGate(view), { enabled: false, reason: "Fix the highlighted fields first." });

  const broken = failedPreview({ isAxiosError: true, response: { status: 500, data: {} } });
  assert.equal(broken.fieldErrors, null);
  assert.equal(broken.messages.length, 1);
  assert.deepEqual(saveGate(broken), { enabled: false, reason: "The preview couldn't be built. Retry it first." });
});

test("idle: nothing to preview, so nothing to save", () => {
  const view = previewView(null, 0, null, null);
  assert.equal(view.status, "idle");
  assert.deepEqual(saveGate(view), { enabled: false, reason: "Fill in the required fields first." });
});

test("each field shows the preview's message, and a refused save's wins until it is typed over", () => {
  const view = failedPreview(refusal({ principal_amount: ["From the preview."], as_of_date: ["Preview date."] }));
  assert.deepEqual(shownFieldErrors({}, view), { principal_amount: "From the preview.", as_of_date: "Preview date." });
  assert.deepEqual(shownFieldErrors({ principal_amount: "From the save.", purpose: "" }, view), {
    principal_amount: "From the save.",
    as_of_date: "Preview date.",
  });
  assert.deepEqual(shownFieldErrors({ principal_amount: "" }, { status: "loading" }), {});
});
