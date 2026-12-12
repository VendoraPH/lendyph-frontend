/**
 * Settings → Vendora Link with NEXT_PUBLIC_ENABLE_VENDOR_USAGE unset (the
 * default): the Billing Link isn't in the build, so the entry is there only
 * for the Settings Link's `vendor_settings:manage`.
 */
import { test, before } from "node:test";
import assert from "node:assert/strict";
import type { Permission } from "@/types";

let nav: typeof import("./navigation");

before(async () => {
  delete process.env.NEXT_PUBLIC_ENABLE_VENDOR_USAGE;
  nav = await import("./navigation");
});

const holds = (...held: string[]) => (p: Permission) => held.includes(p);

test("with the flag off, Vendora Link shows for vendor_settings:manage only, never for vendor_usage:manage alone", () => {
  const settings = nav.SIDEBAR_NAV.find((item) => item.href === "/settings")?.children ?? [];
  const link = settings.find((child) => child.href === "/settings/vendor-usage");
  assert.equal(link?.title, "Vendora Link");
  assert.deepEqual(nav.VENDORA_LINK_PERMISSIONS, ["vendor_settings:manage"]);
  assert.equal(nav.navChildAllowed(nav.VENDOR_USAGE_SETTINGS_NAV, holds("vendor_usage:manage")), false);
  assert.equal(nav.navChildAllowed(nav.VENDOR_USAGE_SETTINGS_NAV, holds("vendor_settings:manage")), true);
});
