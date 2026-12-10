/**
 * Settings → Vendora Billing Link: the words for each key, the month it reads,
 * the allow-list's working copy and refusals, the shown-once token, and that
 * the page keeps no token and does no money arithmetic.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  ENDPOINT_LABELS,
  ENTRY_LABELS,
  KIND_LABELS,
  KIND_ORDER,
  MAX_ALLOWED_IPS,
  allowedIpErrors,
  allowedIpsChanged,
  allowedIpsPayload,
  countRows,
  countText,
  downloadLabel,
  endpointLabel,
  entryLabel,
  exportFileName,
  isMonth,
  kindLabel,
  monthOf,
  monthWords,
  shortRef,
  monthEnded,
  overrideState,
  switchConfirm,
  tokenRevealReducer,
  windowText,
} from "./vendor-usage-view";

const refusal = (errors: Record<string, string[]>) => ({
  response: { status: 422, data: { message: Object.values(errors)[0][0], errors } },
});

test("kinds, entries and endpoints read in words, the kinds in the feed's order", () => {
  assert.deepEqual(KIND_LABELS, {
    new_release: "New loan release",
    restructure_release: "Restructure release",
    existing_loan_registration: "Existing loan registration",
  });
  assert.deepEqual(ENTRY_LABELS, { charge: "Charge", reversal: "Reversal" });
  assert.deepEqual(ENDPOINT_LABELS, { events: "Usage events", "daily-totals": "Daily totals", key: "Public key" });
  assert.deepEqual(KIND_ORDER, ["new_release", "restructure_release", "existing_loan_registration"]);
  assert.equal(kindLabel("restructure_release"), "Restructure release");
  assert.equal(entryLabel("reversal"), "Reversal");
  assert.equal(endpointLabel("daily-totals"), "Daily totals");
});

test("a key the page doesn't know yet still reads in words, never raw", () => {
  assert.equal(kindLabel("term_extension"), "Term extension");
  assert.equal(endpointLabel("monthly-totals"), "Monthly totals");
  assert.equal(entryLabel(""), "Unknown");
  assert.equal(kindLabel("toString"), "ToString");
});

test("counts list every kind as meta.counts sends them, 0 where it sends none", () => {
  assert.deepEqual(countRows({ restructure_release: { charge: 2, reversal: 1 } }), [
    { kind: "new_release", label: "New loan release", charge: 0, reversal: 0 },
    { kind: "restructure_release", label: "Restructure release", charge: 2, reversal: 1 },
    { kind: "existing_loan_registration", label: "Existing loan registration", charge: 0, reversal: 0 },
  ]);
  assert.equal(countText(1, 0), "1 charge, 0 reversals");
  assert.equal(countText(3, 1), "3 charges, 1 reversal");
});

test("the month: opens on the Manila month, asks only for a whole one, and reads in words", () => {
  assert.equal(monthOf("2026-12-10"), "2026-12");
  assert.equal(isMonth("2026-12"), true);
  for (const bad of ["", "2026-13", "2026-1", "2026-12-01"]) assert.equal(isMonth(bad), false, bad);
  assert.equal(monthWords("2026-01"), "January 2026");
  assert.equal(monthWords("2026-12"), "December 2026");
  assert.equal(downloadLabel("2026-12"), "Download usage for December 2026");
  assert.equal(exportFileName("2026-12", "vendora-usage-mcc.lendyph.com-2026-12.csv"), "vendora-usage-mcc.lendyph.com-2026-12.csv");
  assert.equal(exportFileName("2026-12", null), "vendora-usage-2026-12.csv");
});

test("a reference is shortened on screen; a pull's window reads in words", () => {
  const ref = "9f2c".repeat(16);
  assert.equal(shortRef(ref), "9f2c9f2c9f2c…");
  assert.equal(shortRef("abc"), "abc");
  assert.equal(shortRef(null), "—", "no keys yet: a dash, never a crash");
  assert.equal(windowText(null, null), "—");
  assert.equal(windowText("2026-12-01", "2026-12-31"), "Dec 1, 2026 to Dec 31, 2026");
  assert.equal(windowText("2026-12-10", "2026-12-10"), "Dec 10, 2026");
  assert.equal(windowText("2026-12-01", null), "From Dec 1, 2026");
});

test("each switch asks first, in words that say what changes", () => {
  assert.equal(switchConfirm("enabled", true).action, "Turn on");
  assert.equal(switchConfirm("enabled", false).action, "Turn off");
  assert.match(switchConfirm("amounts_shared", true).body, /never sent/);
  assert.equal(switchConfirm("amounts_shared", false).title, "Stop sharing loan amounts?");
});

test("the allow-list sends trimmed addresses without blank rows, and knows when it changed", () => {
  assert.equal(MAX_ALLOWED_IPS, 20);
  assert.deepEqual(allowedIpsPayload([" 203.0.113.4 ", "", "  ", "2001:db8::/32"]), ["203.0.113.4", "2001:db8::/32"]);
  assert.equal(allowedIpsChanged(["203.0.113.4"], ["203.0.113.4", ""]), false);
  assert.equal(allowedIpsChanged(["203.0.113.4"], ["203.0.113.5"]), true);
  assert.equal(allowedIpsChanged([], [""]), false);
});

test("the server's refusals land under the row they name, counting only the rows sent", () => {
  const rows = ["203.0.113.4", "", "not-an-ip"];
  // The server saw ["203.0.113.4", "not-an-ip"]: its index 1 is the page's row 2.
  const placed = allowedIpErrors(refusal({ "allowed_ips.1": ["Enter an IPv4 or IPv6 address or a CIDR range."] }), rows);
  assert.deepEqual(placed, { list: null, rows: { 2: "Enter an IPv4 or IPv6 address or a CIDR range." } });
  assert.deepEqual(allowedIpErrors(refusal({ allowed_ips: ["At most 20 addresses."] }), rows), {
    list: "At most 20 addresses.",
    rows: {},
  });
  assert.equal(allowedIpErrors({ response: { status: 403, data: {} } }, rows), null);
});

test("the token is held only while its dialog is open: closing forgets it", () => {
  const shown = tokenRevealReducer(null, { type: "issued", token: "vu_secret_value" });
  assert.deepEqual(shown, { token: "vu_secret_value" });
  const closed = tokenRevealReducer(shown, { type: "closed" });
  assert.equal(closed, null);
  assert.doesNotMatch(JSON.stringify({ closed }), /vu_secret_value/);
  // A second issue replaces the first; nothing accumulates.
  assert.deepEqual(tokenRevealReducer(shown, { type: "issued", token: "vu_next" }), { token: "vu_next" });
});

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(path) && !path.endsWith(".test.ts") ? [path] : [];
  });
}

const PAGE_FILES = [
  ...sources(resolve(process.cwd(), "src/app/(app)/settings/vendor-usage")),
  resolve(process.cwd(), "src/services/vendor-usage.service.ts"),
];

test("the page and its client keep no token in storage", () => {
  for (const file of PAGE_FILES) {
    const text = readFileSync(file, "utf8");
    assert.doesNotMatch(text, /localStorage|sessionStorage|indexedDB|document\.cookie/, file);
  }
});

test("every figure is the server's: no money arithmetic in the page", () => {
  for (const file of PAGE_FILES) {
    const text = readFileSync(file, "utf8");
    assert.doesNotMatch(text, /\.reduce\(|parseFloat|toFixed\(|Math\.round/, file);
    assert.doesNotMatch(text, /principal\s*[-+*/]/, file);
  }
});

test("the override reads open only until its end time, from this page or the server", () => {
  const now = Date.parse("2026-12-10T10:00:00+08:00");
  const open = { override_open: true, override_expires_at: "2026-12-10T10:10:00+08:00" };
  assert.deepEqual(overrideState(open, null, now), { open: true, until: "2026-12-10T10:10:00+08:00" });
  assert.deepEqual(overrideState(open, "2026-12-10T10:12:00+08:00", now), { open: true, until: "2026-12-10T10:12:00+08:00" });
  assert.deepEqual(overrideState({ ...open, override_expires_at: "2026-12-10T09:59:00+08:00" }, null, now), { open: false, until: null });
  assert.deepEqual(overrideState({ override_open: false, override_expires_at: null }, null, now), { open: false, until: null });
  assert.deepEqual(overrideState({ override_open: true }, null, now), { open: true, until: null });
  assert.deepEqual(overrideState(null, null, now), { open: false, until: null });
});

test("only a month that has ended can be downloaded, by the Manila day", () => {
  assert.equal(monthEnded("2026-11", "2026-12-10"), true);
  assert.equal(monthEnded("2026-12", "2026-12-31"), false, "the current month isn't signed");
  assert.equal(monthEnded("2027-01", "2026-12-10"), false, "nor a future one");
  assert.equal(monthEnded("2026-12", "2027-01-01"), true);
  assert.equal(monthEnded("", "2026-12-10"), false);
});
