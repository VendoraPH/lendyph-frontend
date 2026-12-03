/**
 * Phase 6's two module switches. AMLA is a side-menu module, on by default
 * like the others (Menu Visibility decides what shows); multi-branch stays off
 * until the backend ships.
 * Read from source: Next inlines only a literal `process.env` read of a flag
 * into the browser bundle.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

const FLAGS = [
  { feature: "amla", name: "NEXT_PUBLIC_ENABLE_AMLA", on: true },
  { feature: "multiBranch", name: "NEXT_PUBLIC_ENABLE_MULTI_BRANCH", on: false },
] as const;

for (const { feature, name, on } of FLAGS) {
  const state = on ? "on" : "off";
  test(`${name} is read literally into env.features.${feature}`, () => {
    assert.match(
      read("src/config/env.ts"),
      new RegExp(`\\b${feature}: parseBoolEnvValue\\(process\\.env\\.${name}${on ? ", MENU_DEFAULT" : ""}\\)`),
    );
  });

  test(`${name} is documented in .env.example and ${state} there`, () => {
    assert.match(read(".env.example"), new RegExp(`^${name}=${on}$`, "m"));
  });

  test(`env.features.${feature} is ${state} when ${name} is unset`, async () => {
    const { env } = await import("./env");
    assert.equal(env.features[feature], on);
  });
}
