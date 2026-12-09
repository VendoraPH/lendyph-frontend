import { test } from "node:test";
import assert from "node:assert/strict";
import type { SubmitPhase } from "@/lib/submit-phase";
import { memberSubmitLock } from "./member-submit";

function tracked() {
  const phases: SubmitPhase[] = [];
  const lock = memberSubmitLock((phase) => phases.push(phase));
  return { lock, phases };
}

test("a second click while the save runs is refused before any render", async () => {
  const { lock, phases } = tracked();
  let release!: () => void;
  let saves = 0;
  const save = async () => {
    saves++;
    await new Promise<void>((resolve) => (release = resolve));
    lock.succeed();
  };

  const first = lock.run(save);
  assert.equal(lock.phase, "saving");
  assert.equal(await lock.run(save), false);
  release();
  assert.equal(await first, true);
  assert.equal(saves, 1);
  assert.deepEqual(phases, ["saving", "saved"]);
});

test("a saved member stays locked until the page changes: no second create", async () => {
  const { lock } = tracked();
  let saves = 0;
  await lock.run(async () => {
    saves++;
    lock.succeed();
  });
  assert.equal(lock.phase, "saved");
  assert.equal(await lock.run(async () => void saves++), false);
  assert.equal(lock.tryStart(), false);
  assert.equal(saves, 1);
});

test("a refused or failed save frees the form for another try", async () => {
  const { lock, phases } = tracked();
  // Refused (a 422 the handler catches): it never calls succeed().
  await lock.run(async () => {});
  assert.equal(lock.phase, "idle");
  // Failed (an error the handler lets through): still freed.
  await assert.rejects(lock.run(async () => Promise.reject(new Error("network"))));
  assert.equal(lock.phase, "idle");
  assert.equal(await lock.run(async () => lock.succeed()), true);
  assert.deepEqual(phases, ["saving", "idle", "saving", "idle", "saving", "saved"]);
});

test("Add Member: the duplicate warning frees the form, then Create Anyway saves once", async () => {
  const { lock } = tracked();
  // Create: the pre-check finds a likely duplicate and opens the dialog.
  await lock.run(async () => {});
  assert.equal(lock.phase, "idle");
  // Create Anyway, clicked twice.
  let creates = 0;
  const createAnyway = async () => {
    creates++;
    lock.succeed();
  };
  const first = lock.run(createAnyway);
  assert.equal(await lock.run(createAnyway), false);
  await first;
  assert.equal(creates, 1);
  assert.equal(lock.phase, "saved");
});

test("Edit Member: a failed upload keeps the page and frees Save; a full save locks it", async () => {
  const { lock } = tracked();
  // Details saved, an ID upload failed: the page stays, so no succeed().
  await lock.run(async () => {});
  assert.equal(lock.phase, "idle");
  await lock.run(async () => lock.succeed());
  assert.equal(lock.phase, "saved");
});
