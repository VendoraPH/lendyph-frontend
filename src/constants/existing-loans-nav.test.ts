/**
 * Loans → Existing Loans with NEXT_PUBLIC_ENABLE_EXISTING_LOANS on. The flag
 * is read when `@/config/env` loads, so it is set before the menu is
 * imported; each test file runs in its own process. The flag-off case is in
 * existing-loans-nav-off.test.ts.
 */
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Permission } from "@/types";

let nav: typeof import("./navigation");

before(async () => {
  process.env.NEXT_PUBLIC_ENABLE_EXISTING_LOANS = "true";
  nav = await import("./navigation");
});

const holds = (...held: string[]) => (p: Permission) => held.includes(p);
const loansChildren = () => nav.SIDEBAR_NAV.find((item) => item.href === "/loans")?.children ?? [];

test("with the flag on, Loans lists Existing Loans right under New Application", () => {
  const hrefs = loansChildren().map((child) => child.href);
  assert.equal(hrefs.indexOf("/loans/existing"), hrefs.indexOf("/loans/new") + 1);
  assert.equal(loansChildren().find((c) => c.href === "/loans/existing"), nav.EXISTING_LOANS_NAV);
  assert.equal(nav.EXISTING_LOANS_NAV.title, "Existing Loans");
});

test("Existing Loans needs existing_loans:view and has its own Menu Visibility switch", () => {
  const item = nav.EXISTING_LOANS_NAV;
  assert.equal(nav.navChildAllowed(item, holds("loans:view")), false);
  assert.equal(nav.navChildAllowed(item, holds("existing_loans:view")), true);
  assert.equal(item.module, "loans.existing_loans");
});

test("Settings → Usage needs usage:view and every branch, and has no Menu Visibility switch", () => {
  const settings = nav.SIDEBAR_NAV.find((i) => i.href === "/settings");
  const usage = settings?.children?.find((c) => c.href === "/settings/usage");
  assert.equal(usage, nav.USAGE_SETTINGS_NAV);
  assert.equal(usage?.title, "Usage");
  assert.equal(usage?.module, undefined);
  assert.equal(nav.navChildAllowed(nav.USAGE_SETTINGS_NAV, holds("usage:view")), false);
  assert.equal(nav.navChildAllowed(nav.USAGE_SETTINGS_NAV, holds("branches:view_all")), false);
  assert.equal(nav.navChildAllowed(nav.USAGE_SETTINGS_NAV, holds("usage:view", "branches:view_all")), true);
});

test("the flag is read literally, so the browser build sees it", () => {
  const env = readFileSync(resolve(process.cwd(), "src/config/env.ts"), "utf8");
  assert.match(env, /existingLoans: parseBoolEnvValue\(process\.env\.NEXT_PUBLIC_ENABLE_EXISTING_LOANS\)/);
});

test("the list and the wizard answer not found while the flag is off; the quick entry stays outside the gate", () => {
  const layout = readFileSync(resolve(process.cwd(), "src/app/(app)/loans/existing/(wizard)/layout.tsx"), "utf8");
  assert.match(layout, /if \(!env\.features\.existingLoans\) \{\s*notFound\(\);/);
  assert.equal(existsSync(resolve(process.cwd(), "src/app/(app)/loans/existing/new/page.tsx")), true);
  assert.equal(existsSync(resolve(process.cwd(), "src/app/(app)/loans/existing/(wizard)/new")), false);
});
