/**
 * The runtime feature source: build flags until the site answers, its
 * switches after, and the last good answer kept through a failed read.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRuntimeFeaturesStore } from "./runtime-features-store";
import type { ServerFeatures } from "@/lib/runtime-features";

function harness() {
  const answers: { resolve: (f: ServerFeatures) => void; reject: (err: unknown) => void }[] = [];
  const fetch = () =>
    new Promise<ServerFeatures>((resolve, reject) => {
      answers.push({ resolve, reject });
    });
  return { store: createRuntimeFeaturesStore(fetch), answers };
}

test("nothing is known until the first answer", () => {
  const { store } = harness();
  assert.equal(store.getState().server, null);
});

test("an answer sets the switches", async () => {
  const { store, answers } = harness();
  const done = store.getState().load();
  answers[0].resolve({ fee_formulas: false });
  await done;
  assert.deepEqual(store.getState().server, { fee_formulas: false });
});

test("a failed first read leaves the build flags standing", async () => {
  const { store, answers } = harness();
  const done = store.getState().load();
  answers[0].reject(new Error("offline"));
  await done;
  assert.equal(store.getState().server, null);
});

test("a failed refetch (on focus) keeps the last answer", async () => {
  const { store, answers } = harness();
  const first = store.getState().load();
  answers[0].resolve({ multi_branch: false });
  await first;
  const again = store.getState().load();
  answers[1].reject(new Error("offline"));
  await again;
  assert.deepEqual(store.getState().server, { multi_branch: false });
});

test("reads asked for while one is on its way share it", async () => {
  const { store, answers } = harness();
  const a = store.getState().load();
  const b = store.getState().load();
  assert.equal(a, b);
  assert.equal(answers.length, 1);
  answers[0].resolve({});
  await a;
  void store.getState().load();
  assert.equal(answers.length, 2);
});
