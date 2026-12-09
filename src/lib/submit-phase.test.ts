import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  IDLE_SUBMIT_PHASE,
  canStartSubmit,
  nextScopedSubmitPhase,
  nextSubmitPhase,
  phaseInScope,
  type ScopedSubmitPhase,
  type SubmitPhase,
  type SubmitPhaseEvent,
} from "./submit-phase";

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

describe("a save phase scoped to what it acts on", () => {
  function runIn(scope: string, events: SubmitPhaseEvent[], from: ScopedSubmitPhase = IDLE_SUBMIT_PHASE) {
    return events.reduce<ScopedSubmitPhase>((state, event) => nextScopedSubmitPhase(state, scope, event), from);
  }

  test("an approved step stays locked, so a second click can't approve it again", () => {
    const state = runIn("step-7", ["start", "success", "settled"]);
    assert.equal(phaseInScope(state, "step-7"), "saved");
    assert.equal(canStartSubmit(phaseInScope(state, "step-7")), false);
  });

  test("the next step starts idle once the one before it was approved", () => {
    const state = runIn("step-7", ["start", "success", "settled"]);
    assert.equal(phaseInScope(state, "step-8"), "idle");
    assert.equal(phaseInScope(runIn("step-8", ["start"], state), "step-8"), "saving");
  });

  test("a refused approval frees its step", () => {
    const state = runIn("step-7", ["start", "settled"]);
    assert.equal(phaseInScope(state, "step-7"), "idle");
  });

  test("a second start on a step whose approval runs is refused", () => {
    const state = runIn("step-7", ["start"]);
    assert.equal(canStartSubmit(phaseInScope(state, "step-7")), false);
    assert.equal(phaseInScope(runIn("step-7", ["start"], state), "step-7"), "saving");
  });
});
