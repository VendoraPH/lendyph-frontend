import { test } from "node:test";
import assert from "node:assert/strict";
import { isUuidV4, mintIdempotencyKey } from "@/lib/idempotency-key";
import { canStartSubmit, nextSubmitPhase, type SubmitPhase } from "@/lib/submit-phase";
import {
  OPENING_ANSWER_MISSING,
  confirmBlocker,
  confirmBody,
  defaultOpeningAnswer,
  keyAfterFailure,
  keyForAttempt,
  chargeDisclosure,
} from "./confirm-attempt";

const refused = (status: number) => ({ response: { status } });

/** One Confirm & Save attempt, as the review step runs it. */
function attempt(state: { key: string | null; phase: SubmitPhase }, mint: () => string | null, outcome: "ok" | unknown) {
  if (!canStartSubmit(state.phase)) return { ...state, sent: null as string | null };
  const key = keyForAttempt(state.key, mint);
  let phase = nextSubmitPhase(state.phase, "start");
  let next: string | null;
  if (outcome === "ok") {
    phase = nextSubmitPhase(phase, "success");
    next = null;
  } else {
    next = keyAfterFailure(key, outcome);
  }
  phase = nextSubmitPhase(phase, "settled");
  return { key: next, phase, sent: key };
}

test("each attempt sends a v4 UUID", () => {
  const key = keyForAttempt(null, () => mintIdempotencyKey());
  assert.equal(isUuidV4(key), true);
});

test("a refusal (409 or 422) frees the lock, and the next attempt takes a new key", () => {
  let n = 0;
  const mint = () => `key-${++n}`;
  const first = attempt({ key: null, phase: "idle" }, mint, refused(409));
  assert.equal(first.sent, "key-1");
  assert.equal(first.phase, "idle");
  const second = attempt(first, mint, refused(422));
  assert.equal(second.sent, "key-2");
  assert.equal(second.phase, "idle");
});

test("a lost answer or a 5xx keeps the key, so the retry replays the first save", () => {
  let n = 0;
  const mint = () => `key-${++n}`;
  const lost = attempt({ key: null, phase: "idle" }, mint, new Error("Network Error"));
  assert.equal(lost.phase, "idle");
  const retry = attempt(lost, mint, refused(503));
  assert.equal(retry.sent, "key-1");
  const last = attempt(retry, mint, "ok");
  assert.equal(last.sent, "key-1");
});

test("a saved registration stays locked: no second attempt goes out", () => {
  let n = 0;
  const mint = () => `key-${++n}`;
  const saved = attempt({ key: null, phase: "idle" }, mint, "ok");
  assert.equal(saved.phase, "saved");
  assert.equal(attempt(saved, mint, "ok").sent, null);
  assert.equal(n, 1);
});

test("no CSPRNG: no key is sent, never a weak one", () => {
  assert.equal(keyForAttempt(null, () => mintIdempotencyKey(null)), null);
});

test("the opening-balances answer defaults to Yes only for a loan released by their date", () => {
  const asked = { answer_required: true, as_of: "2026-06-30" };
  assert.equal(defaultOpeningAnswer(asked, "2026-06-30"), true);
  assert.equal(defaultOpeningAnswer(asked, "2026-07-01"), null);
  assert.equal(defaultOpeningAnswer({ answer_required: false, as_of: null }, "2026-01-01"), null);
});

test("Confirm & Save says why it can't go, and sends the answer only where asked", () => {
  const ready = { canRegister: true, reconciled: true, answerRequired: true, answer: false };
  assert.equal(confirmBlocker(ready), null);
  assert.equal(confirmBlocker({ ...ready, answer: null }), OPENING_ANSWER_MISSING);
  assert.match(confirmBlocker({ ...ready, reconciled: false }) ?? "", /Reconciliation step/);
  assert.match(confirmBlocker({ ...ready, canRegister: false }) ?? "", /create loans and to view members/);
  assert.deepEqual(confirmBody(true, false), { in_opening_balances: false });
  assert.deepEqual(confirmBody(false, true), {});
});

test("the disclosure names the server's fee, and says no charge applies at ₱0.00", () => {
  const peso = (v: string) => `₱${v}`;
  assert.equal(
    chargeDisclosure("20.00", peso),
    "This creates an active loan record and one ₱20.00 billable registration event. No money is released.",
  );
  assert.equal(chargeDisclosure("0.00", peso), "No registration charge applies to this site.");
  assert.equal(chargeDisclosure("0", peso), "No registration charge applies to this site.");
  assert.equal(chargeDisclosure("0.50", peso).includes("₱0.50"), true);
});

test("Save anyway adds confirm_duplicate to the confirm body, with or without the opening answer", () => {
  assert.deepEqual(confirmBody(false, null), {});
  assert.deepEqual(confirmBody(false, null, true), { confirm_duplicate: true });
  assert.deepEqual(confirmBody(true, false, true), { in_opening_balances: false, confirm_duplicate: true });
});
