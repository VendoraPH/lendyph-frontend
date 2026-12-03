/**
 * Turns every menu-module flag off, for tests of a deployment that builds
 * without them. The menu modules are on by default (`MENU_DEFAULT` in
 * `@/config/env`), and the flags are read when `@/config/env` loads, so import
 * this first, before anything that imports `@/config/env`. Each test file runs
 * in its own process, so it goes no further than the file that imports it.
 */
for (const name of [
  "NEXT_PUBLIC_ENABLE_LINDA",
  "NEXT_PUBLIC_ENABLE_SAVINGS",
  "NEXT_PUBLIC_ENABLE_CDA",
  "NEXT_PUBLIC_ENABLE_MEMBER_PORTAL",
  "NEXT_PUBLIC_ENABLE_CREDIT_SCORING",
  "NEXT_PUBLIC_ENABLE_CIC",
  "NEXT_PUBLIC_ENABLE_LOAN_ORIGINATION",
  "NEXT_PUBLIC_ENABLE_EXECUTIVE_DASHBOARD",
  "NEXT_PUBLIC_ENABLE_AMLA",
]) {
  process.env[name] = "false";
}

export {};
