import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { canStartSubmit, nextSubmitPhase, type SubmitPhase, type SubmitPhaseEvent } from "./submit-phase";

function run(events: SubmitPhaseEvent[]): SubmitPhase {
  return events.reduce<SubmitPhase>((phase, event) => nextSubmitPhase(phase, event), "idle");
}

describe("a form's save phase", () => {
  test("a saved form stays locked once its save settles, so a second click can't save it again", () => {
    // 14zfbg0fydb: the New Loan form freed its button in `finally`, and a
    // second click before the loan page opened created a second, identical loan.
    const phase = run(["start", "success", "settled"]);
    assert.equal(phase, "saved");
    assert.equal(canStartSubmit(phase), false);
  });

  test("a save that failed or was refused frees the form", () => {
    const phase = run(["start", "settled"]);
    assert.equal(phase, "idle");
    assert.equal(canStartSubmit(phase), true);
  });

  test("a second start while a save runs is refused", () => {
    const phase = run(["start"]);
    assert.equal(canStartSubmit(phase), false);
    assert.equal(nextSubmitPhase(phase, "start"), "saving");
  });

  test("nothing unlocks a saved form", () => {
    assert.equal(nextSubmitPhase("saved", "start"), "saved");
    assert.equal(nextSubmitPhase("saved", "settled"), "saved");
    assert.equal(nextSubmitPhase("saved", "success"), "saved");
  });

  test("success counts only for a save that is running", () => {
    assert.equal(nextSubmitPhase("idle", "success"), "idle");
    assert.equal(nextSubmitPhase("idle", "settled"), "idle");
  });
});
