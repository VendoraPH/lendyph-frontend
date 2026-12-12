/**
 * The menu with the runtime features' build flags on: each feature's page is in
 * the build's menu, and `visibleNav` drops it while the site switches it off.
 * The flags are read when `@/config/env` loads, so they are set before import.
 */
import { test, before } from "node:test";
import assert from "node:assert/strict";
import type { RuntimeFeatureKey } from "@/lib/runtime-features";

let nav: typeof import("./navigation");

before(async () => {
  process.env.NEXT_PUBLIC_ENABLE_PENALTY_CONFIGS = "true";
  process.env.NEXT_PUBLIC_ENABLE_MULTI_BRANCH = "true";
  process.env.NEXT_PUBLIC_ENABLE_BINHS_AMORTIZATION = "true";
  nav = await import("./navigation");
});

const childrenOf = (menu: readonly { href: string; children?: { href: string }[] }[], section: string) =>
  (menu.find((item) => item.href === section)?.children ?? []).map((child) => child.href);

const off = (...keys: RuntimeFeatureKey[]) => (key: RuntimeFeatureKey) => !keys.includes(key);

test("each feature's page carries its key", () => {
  assert.equal(nav.PENALTIES_SETTINGS_NAV.feature, "penalty_configs");
  assert.equal(nav.INTERBRANCH_TRANSFERS_NAV.feature, "multi_branch");
  const binhs = nav.SIDEBAR_NAV.find((i) => i.href === "/loans")?.children?.find((c) => c.href === "/loans/amortization-binhs");
  assert.equal(binhs?.feature, "binhs_amortization");
});

test("with every switch on (or before the site answers), the menu is the build's", () => {
  const menu = nav.visibleNav(nav.SIDEBAR_NAV, () => false, () => true);
  assert.ok(childrenOf(menu, "/settings").includes("/settings/penalties"));
  assert.ok(childrenOf(menu, "/accounting").includes("/accounting/interbranch-transfers"));
  assert.ok(childrenOf(menu, "/loans").includes("/loans/amortization-binhs"));
  assert.deepEqual(nav.visibleNav(nav.SIDEBAR_NAV, () => false), menu, "featureOn defaults to on");
});

test("a feature the site switches off leaves the menu, and only it", () => {
  const menu = nav.visibleNav(nav.SIDEBAR_NAV, () => false, off("penalty_configs", "binhs_amortization"));
  assert.equal(childrenOf(menu, "/settings").includes("/settings/penalties"), false);
  assert.equal(childrenOf(menu, "/loans").includes("/loans/amortization-binhs"), false);
  assert.ok(childrenOf(menu, "/accounting").includes("/accounting/interbranch-transfers"));
  assert.ok(childrenOf(menu, "/loans").includes("/loans/amortization"));

  const noBranches = nav.visibleNav(nav.SIDEBAR_NAV, () => false, off("multi_branch"));
  assert.equal(childrenOf(noBranches, "/accounting").includes("/accounting/interbranch-transfers"), false);
});
