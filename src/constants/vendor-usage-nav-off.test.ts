/**
 * Settings → Vendora Billing Link with NEXT_PUBLIC_ENABLE_VENDOR_USAGE unset:
 * off by default, so the menu has no item for it.
 */
import { test, before } from "node:test";
import assert from "node:assert/strict";

let nav: typeof import("./navigation");

before(async () => {
  delete process.env.NEXT_PUBLIC_ENABLE_VENDOR_USAGE;
  nav = await import("./navigation");
});

test("with the flag off (the default), Settings has no Vendora Billing Link", () => {
  const settings = nav.SIDEBAR_NAV.find((item) => item.href === "/settings")?.children ?? [];
  assert.equal(settings.some((child) => child.href === "/settings/vendor-usage"), false);
});
