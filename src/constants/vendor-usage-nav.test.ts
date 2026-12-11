/**
 * Settings → Vendora Billing Link with NEXT_PUBLIC_ENABLE_VENDOR_USAGE on. The
 * flag is read when `@/config/env` loads, so it is set before the menu is
 * imported; each test file runs in its own process. The flag-off case is in
 * vendor-usage-nav-off.test.ts.
 */
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Permission } from "@/types";

let nav: typeof import("./navigation");

before(async () => {
  process.env.NEXT_PUBLIC_ENABLE_VENDOR_USAGE = "true";
  nav = await import("./navigation");
});

const holds = (...held: string[]) => (p: Permission) => held.includes(p);

test("with the flag on, Settings lists the Vendora Billing Link for vendor_usage:manage only", () => {
  const settings = nav.SIDEBAR_NAV.find((i) => i.href === "/settings");
  const link = settings?.children?.find((c) => c.href === "/settings/vendor-usage");
  assert.equal(link, nav.VENDOR_USAGE_SETTINGS_NAV);
  assert.equal(link?.title, "Vendora Billing Link");
  assert.equal(link?.module, undefined, "one of Settings' own pages, with no Menu Visibility switch");
  assert.equal(nav.navChildAllowed(nav.VENDOR_USAGE_SETTINGS_NAV, holds("settings:view", "menu_visibility:manage")), false);
  assert.equal(nav.navChildAllowed(nav.VENDOR_USAGE_SETTINGS_NAV, holds("vendor_usage:manage")), true);
});

test("the page and its layout are guarded by the permission and the flag", () => {
  const dir = resolve(process.cwd(), "src/app/(app)/settings/vendor-usage");
  assert.match(readFileSync(resolve(dir, "page.tsx"), "utf8"), /permission="vendor_usage:manage"/);
  const layout = readFileSync(resolve(dir, "layout.tsx"), "utf8");
  assert.match(layout, /env\.features\.vendorUsage/);
  assert.match(layout, /notFound\(\)/);
  // Only a literal reference reaches the browser bundle.
  assert.match(readFileSync(resolve(process.cwd(), "src/config/env.ts"), "utf8"), /process\.env\.NEXT_PUBLIC_ENABLE_VENDOR_USAGE\b/);
});
