import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SERVER_STEPS,
  WIZARD_STEPS,
  isServerStep,
  looseMessages,
  passedStepIds,
  previewReady,
  resumeStepId,
  stepForRefusal,
  stepGate,
} from "./wizard-steps";

test("seven steps: the server's six in its order, then Review", () => {
  assert.deepEqual(
    WIZARD_STEPS.map((s) => s.id),
    [...SERVER_STEPS, "review"],
  );
  assert.equal(isServerStep("payments"), true);
  assert.equal(isServerStep("review"), false);
});

test("a draft opens on the first step the server hasn't saved, else Review", () => {
  assert.equal(resumeStepId([]), "member");
  assert.equal(resumeStepId(["member", "details"]), "fees");
  // A terms change drops the schedule: the draft reopens there.
  assert.equal(resumeStepId(["member", "details", "fees", "payments"]), "schedule");
  assert.equal(resumeStepId([...SERVER_STEPS]), "review");
});

test("only the server's saved steps count as passed on the rail", () => {
  assert.deepEqual(passedStepIds(["fees", "member", "unknown"]), ["member", "fees"]);
});

test("the preview waits for the Member and Original Details steps", () => {
  assert.equal(previewReady(["member"]), false);
  assert.equal(previewReady(["details", "member"]), true);
});

test("the open step always passes; another passes only once saved", () => {
  assert.equal(stepGate("fees", "fees", []), true);
  assert.equal(stepGate("review", "member", []), true);
  assert.equal(stepGate("member", "fees", ["member"]), true);
  assert.deepEqual(stepGate("schedule", "fees", ["member", "details"]), {
    rows: "Continue through the Schedule step first.",
  });
});

test("a refusal opens the step holding its first field", () => {
  assert.equal(stepForRefusal({ "payments.2.payment_date": ["The payment date can't be before…"] }), "payments");
  assert.equal(stepForRefusal({ "rows.0.due_date": ["…"], borrower_id: ["Choose the member…"] }), "member");
  assert.equal(stepForRefusal({ "recorded.principal": ["Principal balance: Lendy works out…"] }), "reconciliation");
  assert.equal(stepForRefusal({ in_opening_balances: ["Answer yes or no…"] }), "review");
});

test("a missing step's refusal opens the step it names", () => {
  assert.equal(stepForRefusal({ step: ["Fill in the Original Details step first."] }), "details");
  assert.equal(stepForRefusal({ step: ["Fill in the Member step first."] }), "member");
  assert.equal(stepForRefusal({ status: ["This draft was discarded."] }), null);
});

test("messages on no step's field are shown on their own, once each", () => {
  assert.deepEqual(
    looseMessages({
      step: ["Fill in the Member step first."],
      status: ["Already registered.", "Already registered."],
      "items.0.amount": ["Enter the fee amount."],
    }),
    ["Fill in the Member step first.", "Already registered."],
  );
});
