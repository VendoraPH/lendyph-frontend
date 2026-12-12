import { test } from "node:test";
import assert from "node:assert/strict";
import { attemptAfterFailure, keyForSave } from "./save-attempt";
import { confirmedBody } from "./duplicate";

const unknown = new Error("Network Error");
const refused = (status: number) => ({ response: { status } });

function minter() {
  let n = 0;
  return () => `key-${++n}`;
}

test("a first save mints a key", () => {
  assert.deepEqual(keyForSave(null, { a: 1 }, minter()), { key: "key-1", body: '{"a":1}' });
});

test("a retry of the same entry after an unknown outcome reuses the key", () => {
  const mint = minter();
  const first = keyForSave(null, { a: 1 }, mint);
  const kept = attemptAfterFailure(first, unknown);
  assert.equal(keyForSave(kept, { a: 1 }, mint)?.key, "key-1");
  assert.equal(attemptAfterFailure(first, refused(502)), first);
  assert.equal(attemptAfterFailure(first, refused(500)), first);
});

test("a definite refusal drops the key, so the next attempt gets a new one", () => {
  const mint = minter();
  const first = keyForSave(null, { a: 1 }, mint);
  for (const status of [409, 422, 403, 404]) {
    assert.equal(attemptAfterFailure(first, refused(status)), null, String(status));
  }
  assert.equal(keyForSave(null, { a: 1 }, mint)?.key, "key-2");
});

test("an entry edited after a lost answer takes a new key, never the old one with a new body", () => {
  const mint = minter();
  const first = keyForSave(null, { a: 1 }, mint);
  assert.equal(keyForSave(first, { a: 2 }, mint)?.key, "key-2");
});

test("no key can be minted: no attempt, so no header", () => {
  assert.equal(keyForSave(null, { a: 1 }, () => null), null);
});

test("Save anyway sends a different body, so it takes a new key; a retry of it replays that key", () => {
  const mint = minter();
  const first = keyForSave(null, { a: 1 }, mint);
  assert.equal(attemptAfterFailure(first, refused(422)), null);
  const confirmed = keyForSave(null, confirmedBody({ a: 1 }), mint);
  assert.equal(confirmed?.key, "key-2");
  assert.equal(keyForSave(attemptAfterFailure(confirmed, unknown), confirmedBody({ a: 1 }), mint)?.key, "key-2");
});
