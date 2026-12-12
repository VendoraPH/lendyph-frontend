/**
 * Settings → Vendora Link with NEXT_PUBLIC_ENABLE_VENDOR_USAGE on. The flag is
 * read when `@/config/env` loads, so it is set before the menu is imported;
 * each test file runs in its own process. The flag-off case is in
 * vendor-usage-nav-off.test.ts.
 */
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Permission } from "@/types";

let nav: typeof import("./navigation");

before(async () => {
  process.env.NEXT_PUBLIC_ENABLE_VENDOR_USAGE = "true";
  nav = await import("./navigation");
});

const holds = (...held: string[]) => (p: Permission) => held.includes(p);

test("with the flag on, Settings lists Vendora Link for either section's permission", () => {
  const settings = nav.SIDEBAR_NAV.find((i) => i.href === "/settings");
  const link = settings?.children?.find((c) => c.href === "/settings/vendor-usage");
  assert.equal(link, nav.VENDOR_USAGE_SETTINGS_NAV);
  assert.equal(link?.title, "Vendora Link");
  assert.equal(link?.module, undefined, "one of Settings' own pages, with no Menu Visibility switch");
  assert.equal(nav.navChildAllowed(nav.VENDOR_USAGE_SETTINGS_NAV, holds("settings:view", "menu_visibility:manage")), false);
  assert.equal(nav.navChildAllowed(nav.VENDOR_USAGE_SETTINGS_NAV, holds("vendor_usage:manage")), true);
  assert.equal(nav.navChildAllowed(nav.VENDOR_USAGE_SETTINGS_NAV, holds("vendor_settings:manage")), true);
});

test("the page is guarded by the same permissions as its menu entry, and titled as the menu names it", () => {
  const dir = resolve(process.cwd(), "src/app/(app)/settings/vendor-usage");
  const page = readFileSync(resolve(dir, "page.tsx"), "utf8");
  assert.match(page, /permission=\{VENDORA_LINK_PERMISSIONS\}/);
  assert.match(page, /pageName=\{PAGE_TITLE\}/);
  assert.match(readFileSync(resolve(dir, "_lib/vendor-usage-view.ts"), "utf8"), /export const PAGE_TITLE = "Vendora Link";/);
  // The Settings Link has no build flag, so the route no longer answers not found on the Billing Link's.
  assert.equal(existsSync(resolve(dir, "layout.tsx")), false);
  const screen = readFileSync(resolve(dir, "_components/vendor-usage-screen.tsx"), "utf8");
  assert.match(screen, /env\.features\.vendorUsage && can\("vendor_usage:manage"\)/);
  assert.match(screen, /can\("vendor_settings:manage"\)/);
  // Only a literal reference reaches the browser bundle.
  assert.match(readFileSync(resolve(process.cwd(), "src/config/env.ts"), "utf8"), /process\.env\.NEXT_PUBLIC_ENABLE_VENDOR_USAGE\b/);
});
