/**
 * Runtime feature switches (Vendora Settings Link): build flag AND the site's
 * switch, with the build flag standing until the site answers.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import {
  FEATURE_PATHS,
  RUNTIME_FEATURE_KEYS,
  featureForPath,
  featureOn,
  readModulesAnswer,
  validIdOptional,
  type RuntimeFeatureKey,
} from "./runtime-features";

const allBuilt = Object.fromEntries(RUNTIME_FEATURE_KEYS.map((k) => [k, true])) as Record<RuntimeFeatureKey, boolean>;
const noneBuilt = Object.fromEntries(RUNTIME_FEATURE_KEYS.map((k) => [k, false])) as Record<RuntimeFeatureKey, boolean>;

test("the nine editable feature keys, as the contract lists them", () => {
  assert.deepEqual([...RUNTIME_FEATURE_KEYS].sort(), [
    "amla_monitoring",
    "binhs_amortization",
    "cash_pledge_reference",
    "fee_formulas",
    "linda_open_questions",
    "multi_branch",
    "penalty_configs",
    "receipt_share_links",
    "td_cash_reference",
  ]);
});

test("before the site answers, each build flag stands", () => {
  assert.equal(featureOn("fee_formulas", null, allBuilt), true);
  assert.equal(featureOn("fee_formulas", null, noneBuilt), false);
});

test("the site's switch turns a built feature off, and back on", () => {
  assert.equal(featureOn("multi_branch", { multi_branch: false }, allBuilt), false);
  assert.equal(featureOn("multi_branch", { multi_branch: true }, allBuilt), true);
});

test("the site can never switch on a feature the build leaves out", () => {
  assert.equal(featureOn("penalty_configs", { penalty_configs: true }, noneBuilt), false);
});

test("a key the answer leaves out keeps its build flag", () => {
  assert.equal(featureOn("binhs_amortization", { fee_formulas: false }, allBuilt), true);
  // `/modules` no longer sends AMLA monitoring (contract §9): its build flag decides.
  assert.equal(featureOn("amla_monitoring", { fee_formulas: false, multi_branch: true }, allBuilt), true);
  assert.equal(featureOn("amla_monitoring", { fee_formulas: false }, noneBuilt), false);
});

test("the answer is read bare or in the data envelope, keeping only known true/false keys", () => {
  assert.deepEqual(readModulesAnswer({ features: { fee_formulas: false, multi_branch: true } }), {
    fee_formulas: false,
    multi_branch: true,
  });
  assert.deepEqual(readModulesAnswer({ data: { features: { penalty_configs: false } } }), { penalty_configs: false });
  assert.deepEqual(
    readModulesAnswer({ features: { fee_formulas: "false", unknown_key: false, td_cash_reference: 0, amla_monitoring: true } }),
    { amla_monitoring: true },
  );
});

test("Add Member needs a valid ID unless the site answers member_valid_id_optional true (LLMP-5, MCC only)", () => {
  assert.deepEqual(readModulesAnswer({ features: { member_valid_id_optional: true } }), { member_valid_id_optional: true });
  assert.deepEqual(readModulesAnswer({ features: { member_valid_id_optional: "true" } }), {});
  assert.equal(validIdOptional(null), false);
  assert.equal(validIdOptional({}), false);
  assert.equal(validIdOptional({ member_valid_id_optional: false }), false);
  assert.equal(validIdOptional(readModulesAnswer({ features: { member_valid_id_optional: true } })), true);
});

test("an answer with no features object is refused, so the last good one is kept", () => {
  assert.throws(() => readModulesAnswer({}));
  assert.throws(() => readModulesAnswer(null));
  assert.throws(() => readModulesAnswer({ features: [] }));
});

test("each feature's pages, and pages under them, belong to it", () => {
  assert.equal(featureForPath("/settings/penalties"), "penalty_configs");
  assert.equal(featureForPath("/accounting/interbranch-transfers/12"), "multi_branch");
  assert.equal(featureForPath("/loans/amortization-binhs"), "binhs_amortization");
  assert.equal(featureForPath("/loans/amortization"), null);
  assert.equal(featureForPath("/settings/penalties-old"), null);
  for (const paths of Object.values(FEATURE_PATHS)) {
    for (const path of paths ?? []) assert.ok(path.startsWith("/"));
  }
});

// The guard: a frontend-flag feature is read through useFeature (build flag AND
// the site's switch), never straight from its build flag. Only the ceilings
// stay: env itself, this file's build-flag table, the menu's build-time list,
// the route layouts that keep the code out of a build without the flag, and the
// public receipt page (no sign-in, so no site switches to read; the server
// refuses it while its switch is off).
const DIRECT = /env\.features\.(feeFormulas|penaltyConfigs|timeDepositCashReference|cashPledgeReference|multiBranch|binhsAmortization|receiptShareLinks)\b/;
const CEILINGS = new Set([
  "src/config/env.ts",
  "src/lib/runtime-features.ts",
  "src/constants/navigation.ts",
  "src/app/(app)/settings/penalties/layout.tsx",
  "src/app/(app)/accounting/interbranch-transfers/layout.tsx",
  "src/app/(app)/loans/amortization-binhs/page.tsx",
  "src/app/(public)/r/[token]/layout.tsx",
]);

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

test("no screen reads one of these build flags directly: they go through useFeature", () => {
  const root = process.cwd();
  const offenders = sources(resolve(root, "src"))
    .map((path) => relative(root, path))
    .filter((path) => !CEILINGS.has(path) && DIRECT.test(readFileSync(resolve(root, path), "utf8")));
  assert.deepEqual(offenders, []);
});

test("the (app) shell loads the switches, and the gate and the menu read them", () => {
  const read = (p: string) => readFileSync(resolve(process.cwd(), p), "utf8");
  assert.match(read("src/app/(app)/layout.tsx"), /<RuntimeFeaturesProvider>/);
  const provider = read("src/components/providers/runtime-features-provider.tsx");
  assert.match(provider, /addEventListener\("focus"/);
  const visibility = read("src/hooks/use-menu-visibility.ts");
  assert.match(visibility, /featureForPath\(pathname\)/);
  assert.match(visibility, /visibleNav\(SIDEBAR_NAV, isHidden, featureOn\)/);
});
