/**
 * Menu module build flags (ClickUp 14zfbg0fb7b): every module is on by default,
 * so Menu Visibility decides what each site shows, except the three production
 * holds off until the owner's sign-offs (promotion 7, 2026-11-30): CIC, the
 * Member Portal and Loan Origination. Production's deploy scripts leave those
 * three unset, so their default decides production.
 * Read from source as well: Next inlines only a literal `process.env` read.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

const ON = [
  { feature: "linda", name: "NEXT_PUBLIC_ENABLE_LINDA" },
  { feature: "savings", name: "NEXT_PUBLIC_ENABLE_SAVINGS" },
  { feature: "cda", name: "NEXT_PUBLIC_ENABLE_CDA" },
  { feature: "creditScoring", name: "NEXT_PUBLIC_ENABLE_CREDIT_SCORING" },
  { feature: "executiveDashboard", name: "NEXT_PUBLIC_ENABLE_EXECUTIVE_DASHBOARD" },
  { feature: "amla", name: "NEXT_PUBLIC_ENABLE_AMLA" },
] as const;

const HELD = [
  { feature: "cic", name: "NEXT_PUBLIC_ENABLE_CIC" },
  { feature: "memberPortal", name: "NEXT_PUBLIC_ENABLE_MEMBER_PORTAL" },
  { feature: "loanOrigination", name: "NEXT_PUBLIC_ENABLE_LOAN_ORIGINATION" },
] as const;

test("the ready modules are on by default, the held three off", async () => {
  const source = read("src/config/env.ts");
  const example = read(".env.example");
  const { env } = await import("./env");
  for (const { feature, name } of ON) {
    assert.match(source, new RegExp(`\\b${feature}: parseBoolEnvValue\\(process\\.env\\.${name}, MENU_DEFAULT\\)`), feature);
    assert.match(example, new RegExp(`^${name}=true$`, "m"), name);
    assert.equal(env.features[feature], true, feature);
  }
  for (const { feature, name } of HELD) {
    assert.match(source, new RegExp(`\\b${feature}: parseBoolEnvValue\\(process\\.env\\.${name}, MENU_HELD\\)`), feature);
    assert.match(example, new RegExp(`^${name}=false$`, "m"), name);
    assert.equal(env.features[feature], false, feature);
  }
  assert.match(source, /const MENU_DEFAULT = true;/);
  assert.match(source, /const MENU_HELD = false;/);
});
