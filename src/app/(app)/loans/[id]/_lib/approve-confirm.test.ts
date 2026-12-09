import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { approveConfirmText } from "./approve-confirm";

const manager = { name: "Manager", kind: "approve" as const };
const release = { name: "Release", kind: "release" as const };

describe("the approve confirm dialog's words", () => {
  test("it names the next step by its name", () => {
    const text = approveConfirmText({ currentStep: { name: "BOD1" }, nextStep: manager, forwardedName: null, hasNote: false });
    assert.equal(text.title, "Approve and forward to Manager?");
    assert.equal(text.description, "This records your approval as BOD1.");
  });

  test("a picked user reads as the card's toast does, Name (Step)", () => {
    const text = approveConfirmText({ currentStep: { name: "BOD1" }, nextStep: manager, forwardedName: "Maria Cruz", hasNote: false });
    assert.equal(text.title, "Approve and forward to Maria Cruz (Manager)?");
  });

  test("the step before Release reads for release", () => {
    const text = approveConfirmText({ currentStep: { name: "Chairwoman" }, nextStep: release, forwardedName: null, hasNote: false });
    assert.equal(text.title, "Approve and forward for release?");
  });

  test("the step before Release names a picked releaser", () => {
    const text = approveConfirmText({ currentStep: { name: "Chairwoman" }, nextStep: release, forwardedName: "Ana Reyes", hasNote: false });
    assert.equal(text.title, "Approve and forward to Ana Reyes for release?");
  });

  test("a last step with nothing after it asks to approve the step", () => {
    const text = approveConfirmText({ currentStep: { name: "Manager" }, nextStep: null, forwardedName: null, hasNote: false });
    assert.equal(text.title, "Approve this step?");
  });

  test("a typed note is said to go with the approval", () => {
    const text = approveConfirmText({ currentStep: { name: "Manager" }, nextStep: release, forwardedName: null, hasNote: true });
    assert.equal(text.description, "This records your approval as Manager. Your note is sent with it.");
  });
});
