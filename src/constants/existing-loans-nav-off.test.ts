/**
 * Loans → Existing Loans with NEXT_PUBLIC_ENABLE_EXISTING_LOANS unset: off by
 * default, so the menu has no item for it.
 */
import { test, before } from "node:test";
import assert from "node:assert/strict";

let nav: typeof import("./navigation");

before(async () => {
  delete process.env.NEXT_PUBLIC_ENABLE_EXISTING_LOANS;
  nav = await import("./navigation");
});

test("with the flag off (the default), Loans has no Existing Loans item", () => {
  const children = nav.SIDEBAR_NAV.find((item) => item.href === "/loans")?.children ?? [];
  assert.equal(children.some((child) => child.href === "/loans/existing"), false);
});

test("with the flag off, Settings has no Usage page either", () => {
  const settings = nav.SIDEBAR_NAV.find((item) => item.href === "/settings")?.children ?? [];
  assert.equal(settings.some((child) => child.href === "/settings/usage"), false);
});
