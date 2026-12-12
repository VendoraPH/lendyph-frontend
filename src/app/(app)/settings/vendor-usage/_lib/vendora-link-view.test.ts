/**
 * Settings → Vendora Link: which sections show, the override across both, the
 * Settings Link's words and its allowed addresses checked in words.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { tokenRevealReducer } from "./vendor-usage-view";
import {
  SETTINGS_REVOKE_CONFIRM,
  TAB_LABELS,
  checkAllowedAddresses,
  isAllowedAddress,
  sectionStatusFromError,
  settingsIssueConfirm,
  settingsSwitchConfirm,
  vendoraLinkOverride,
  vendoraLinkView,
} from "./vendora-link-view";

const httpError = (status: number) => ({ isAxiosError: true, response: { status, data: {} } });

test("a read's failure: 404 is the switch off, 403 a refusal, anything else an error", () => {
  assert.equal(sectionStatusFromError(httpError(404)), "off");
  assert.equal(sectionStatusFromError(httpError(403)), "denied");
  assert.equal(sectionStatusFromError(httpError(500)), "error");
  assert.equal(sectionStatusFromError(new Error("offline")), "error");
});

test("the page waits for both sections, so a switched-off one never flashes", () => {
  assert.deepEqual(vendoraLinkView("loading", "ready"), { kind: "loading" });
  assert.deepEqual(vendoraLinkView("ready", "loading"), { kind: "loading" });
});

test("both sections on: the Billing Link's three tabs, then the Settings Link", () => {
  assert.deepEqual(vendoraLinkView("ready", "ready"), { kind: "ready", tabs: ["billing", "pulls", "billed", "settings"] });
});

test("no permission, or a 404, leaves a section out", () => {
  assert.deepEqual(vendoraLinkView("ready", "off"), { kind: "ready", tabs: ["billing", "pulls", "billed"] });
  assert.deepEqual(vendoraLinkView("off", "ready"), { kind: "ready", tabs: ["settings"] });
});

test("a section that failed to load keeps its tab, to try again; the billing lists wait for its settings", () => {
  assert.deepEqual(vendoraLinkView("error", "off"), { kind: "ready", tabs: ["billing"] });
  assert.deepEqual(vendoraLinkView("off", "error"), { kind: "ready", tabs: ["settings"] });
});

test("with neither section, the page reads Access denied when refused, else not found", () => {
  assert.deepEqual(vendoraLinkView("off", "off"), { kind: "not_found" });
  assert.deepEqual(vendoraLinkView("denied", "off"), { kind: "denied" });
  assert.deepEqual(vendoraLinkView("off", "denied"), { kind: "denied" });
  assert.deepEqual(vendoraLinkView("denied", "ready"), { kind: "ready", tabs: ["settings"] });
});

test("tabs read in words", () => {
  assert.deepEqual(Object.values(TAB_LABELS), ["Billing Link", "Billing pull log", "Billed events", "Settings Link"]);
});

const NOW = Date.parse("2026-12-12T10:00:00+08:00");
const LATER = "2026-12-12T10:15:00+08:00";
const EARLIER = "2026-12-12T09:45:00+08:00";

test("the override: typed here counts until it ends, even with no Billing Link on the page", () => {
  assert.deepEqual(vendoraLinkOverride(null, LATER, false, NOW), { open: true, until: LATER });
  assert.deepEqual(vendoraLinkOverride(null, EARLIER, false, NOW), { open: false, until: null });
  assert.deepEqual(vendoraLinkOverride(null, null, false, NOW), { open: false, until: null });
});

test("the override: otherwise the Billing Link's answer says, and Lock pressed here closes it", () => {
  const open = { override_open: true, override_expires_at: LATER };
  assert.deepEqual(vendoraLinkOverride(open, null, false, NOW), { open: true, until: LATER });
  assert.deepEqual(vendoraLinkOverride(open, null, true, NOW), { open: false, until: null });
  assert.deepEqual(vendoraLinkOverride({ override_open: false }, null, false, NOW), { open: false, until: null });
});

test("the Settings Link's switch asks first, in words", () => {
  assert.equal(settingsSwitchConfirm(true).action, "Turn on");
  assert.match(settingsSwitchConfirm(true).body, /never moves money/);
  assert.equal(settingsSwitchConfirm(false).action, "Turn off");
  assert.match(settingsSwitchConfirm(false).body, /token and the allowed addresses are kept/);
});

test("issuing again warns that it revokes the current token; revoking asks too", () => {
  assert.equal(settingsIssueConfirm(false).action, "Issue token");
  assert.match(settingsIssueConfirm(false).body, /shown once/);
  assert.equal(settingsIssueConfirm(true).action, "Issue new token");
  assert.match(settingsIssueConfirm(true).body, /revokes the current token/);
  assert.equal(SETTINGS_REVOKE_CONFIRM.action, "Revoke token");
  assert.match(SETTINGS_REVOKE_CONFIRM.body, /stops working at once/);
});

test("the issued token is shown once: closing its dialog forgets it", () => {
  const shown = tokenRevealReducer(null, { type: "issued", token: `vs_${"a".repeat(43)}` });
  assert.deepEqual(shown, { token: `vs_${"a".repeat(43)}` });
  assert.equal(tokenRevealReducer(shown, { type: "closed" }), null);
});

test("addresses and ranges, IPv4 and IPv6", () => {
  for (const ok of ["203.0.113.4", "203.0.113.0/24", "0.0.0.0/0", "10.0.0.1/32", "2001:db8::1", "2001:db8::/32", "::1", "::", "fe80::1/128", "::ffff:203.0.113.4", "2001:0db8:0000:0000:0000:ff00:0042:8329"]) {
    assert.equal(isAllowedAddress(ok), true, ok);
  }
  for (const bad of ["", "203.0.113", "256.1.1.1", "203.0.113.4/33", "203.0.113.4/", "2001:db8::/129", "2001:db8:::1", "1::2::3", "gggg::1", "example.com", "203.0.113.4/24/1", "1:2:3:4:5:6:7:8:9", "1:2:3:4:5:6:7"]) {
    assert.equal(isAllowedAddress(bad), false, bad);
  }
});

test("the list is checked in words before it's sent: bad rows, repeats and more than 20", () => {
  assert.equal(checkAllowedAddresses(["203.0.113.4", "", "2001:db8::/32"], 20), null);
  assert.equal(checkAllowedAddresses([], 20), null);
  assert.deepEqual(checkAllowedAddresses(["203.0.113.4", "nope", "203.0.113.4"], 20), {
    list: null,
    rows: {
      1: "Enter an IPv4 or IPv6 address, or a range such as 203.0.113.0/24.",
      2: "This address is already listed.",
    },
  });
  const many = Array.from({ length: 21 }, (_, i) => `10.0.0.${i}`);
  assert.deepEqual(checkAllowedAddresses(many, 20), { list: "List at most 20 addresses.", rows: {} });
});

const read = (p: string) => readFileSync(resolve(process.cwd(), p), "utf8");
const DIR = "src/app/(app)/settings/vendor-usage";

test("each section reads only for its permission's holders, and the Billing Link only in a build with its flag", () => {
  const screen = read(`${DIR}/_components/vendor-usage-screen.tsx`);
  assert.match(screen, /useVendorUsageSettings\(env\.features\.vendorUsage && can\("vendor_usage:manage"\), override\)/);
  assert.match(screen, /useVendorSettingsLink\(can\("vendor_settings:manage"\), override\)/);
  for (const hook of ["use-vendor-usage-settings.ts", "use-vendor-settings-link.ts"]) {
    const source = read(`${DIR}/_hooks/${hook}`);
    assert.match(source, /useState<SectionStatus>\(allowed \? "loading" : "off"\)/, hook);
    assert.match(source, /if \(!allowed\) return;/, hook);
    assert.match(source, /sectionStatusFromError\(err\)/, hook);
  }
});

test("both sections' writes go through the one administrator override", () => {
  const settings = read(`${DIR}/_hooks/use-vendor-settings-link.ts`);
  assert.equal(settings.match(/override\.change\(/g)?.length, 3);
  const billing = read(`${DIR}/_hooks/use-vendor-usage-settings.ts`);
  assert.equal(billing.match(/override\.change\(/g)?.length, 3);
  const override = read(`${DIR}/_hooks/use-admin-override.ts`);
  assert.match(override, /if \(isOverrideRequired\(err\)\)/);
});

test("the Settings Link panel: switch, token with Last used, allowed addresses checked first, and the latest changes", () => {
  const panel = read(`${DIR}/_components/settings-link-panel.tsx`);
  assert.match(panel, /settingsIssueConfirm\(token !== null\)/);
  assert.match(panel, /SETTINGS_REVOKE_CONFIRM, destructive: true/);
  assert.match(panel, /"Not used yet"/);
  assert.match(panel, /check=\{checkAddresses\}/);
  assert.match(panel, /No changes made through Vendora CRM yet\./);
  assert.match(panel, /formatDateTime\(change\.at\)/);
  // The PUT carries both fields.
  assert.match(panel, /\{ enabled: next, allowed_ips: link\.allowed_ips \}/);
  assert.match(panel, /\{ enabled: link\.enabled, allowed_ips: allowedIps \}/);
  // Never the token itself: only its hint.
  assert.doesNotMatch(panel, /token\.token/);
});

test("at phone width the tab row scrolls in its own box, never the page, and a picked tab scrolls into view", () => {
  const screen = read(`${DIR}/_components/vendor-usage-screen.tsx`);
  // The house tab row for long lists of tabs (AMLA settings, statements): capped at the page's width.
  assert.match(screen, /<TabsList className="max-w-full shrink-0 justify-start overflow-x-auto">/);
  assert.match(screen, /onFocus=\{\(e\) => e\.currentTarget\.scrollIntoView\(\{ block: "nearest", inline: "nearest" \}\)\}/);
});
