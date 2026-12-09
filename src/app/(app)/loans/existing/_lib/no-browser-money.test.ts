/**
 * Add Existing Loan shows the server's figures only (product decision: the
 * browser never calculates balances or schedules). Amounts stay the typed text
 * until they go up, and every total, balance, fill-in, deduction and net
 * proceeds comes from `POST /existing-loans/preview`. This reads every file of
 * the page and fails on the names that would work a figure out.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = join(process.cwd(), "src/app/(app)/loans/existing");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.tsx?$/.test(name) && !name.endsWith(".test.ts") ? [path] : [];
  });
}

const sources = files(ROOT).map((path) => ({ path: relative(ROOT, path), text: readFileSync(path, "utf8") }));

test("the guard has the screens to read", () => {
  const names = sources.map((s) => s.path);
  for (const name of [
    join("new", "page.tsx"),
    join("_components", "existing-loan-entry.tsx"),
    join("_components", "preview-panel.tsx"),
    join("_lib", "existing-loan-form.ts"),
  ]) {
    assert.ok(names.includes(name), name);
  }
});

for (const banned of [
  "reduce",
  "parseFloat",
  "parseInt",
  "Number",
  "toFixed",
  "Math.round",
  "Math.floor",
  "Math.ceil",
  "Math.max",
  "Math.min",
]) {
  test(`no Add Existing Loan file works out figures with ${banned}`, () => {
    const pattern = new RegExp(`\\b${banned.replace(".", "\\.")}\\b`);
    assert.deepEqual(
      sources.filter((s) => pattern.test(s.text)).map((s) => s.path),
      [],
    );
  });
}
