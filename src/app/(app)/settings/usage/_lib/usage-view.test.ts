/**
 * Settings → Usage: who may open it, the month it opens on, how a reversal
 * reads, and that its figures are the server's (nothing added up here).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { UsageEvent } from "@/types/usage";
import { canViewUsage, exportFileName, isMonth, monthOf, reversalNote, shortRef } from "./usage-view";

const holds =
  (...granted: string[]) =>
  (permission: string) =>
    granted.includes(permission);

const charge: UsageEvent = {
  uuid: "9b2f1c3e-aaaa-bbbb-cccc-000000000001",
  event_type: "existing_loan_registration",
  event_type_label: "Existing loan registration",
  entry: "charge",
  entry_label: "Charge",
  occurred_at: "2026-12-09T10:15:00+08:00",
  billing_period: "2026-12",
  list_amount: "20.00",
  currency: "PHP",
  reverses_uuid: null,
  loan_display_number: "OLD-0001",
};

test("only a usage:view holder who sees every branch may open it", () => {
  assert.equal(canViewUsage(holds("usage:view", "branches:view_all")), true);
  assert.equal(canViewUsage(holds("usage:view")), false);
  assert.equal(canViewUsage(holds("branches:view_all")), false);
  assert.equal(canViewUsage(holds()), false);
});

test("it opens on the Manila month, and asks only for a whole month", () => {
  assert.equal(monthOf("2026-12-09"), "2026-12");
  assert.equal(isMonth("2026-12"), true);
  for (const bad of ["", "2026-13", "2026-1", "2026-12-01"]) assert.equal(isMonth(bad), false, bad);
});

test("a reversal names the charge it undoes; a charge says nothing more", () => {
  const reversal = { ...charge, uuid: "77aa", entry: "reversal", entry_label: "Reversal", reverses_uuid: charge.uuid };
  assert.equal(reversalNote(charge, [charge, reversal]), null);
  assert.equal(reversalNote(reversal, [charge, reversal]), "Reverses the charge for loan OLD-0001");
  assert.equal(reversalNote(reversal, [reversal]), "Reverses charge 9b2f1c3e");
  assert.equal(shortRef(charge.uuid), "9b2f1c3e");
});

test("the export keeps the server's file name, else names the month", () => {
  assert.equal(exportFileName("2026-12", "usage-2026-12-mcc.csv"), "usage-2026-12-mcc.csv");
  assert.equal(exportFileName("2026-12", null), "usage-2026-12.csv");
});

test("the page is guarded by both permissions, and shows the server's amounts and totals", () => {
  const page = readFileSync(join(process.cwd(), "src/app/(app)/settings/usage/page.tsx"), "utf8");
  assert.match(page, /permission="usage:view"/);
  assert.match(page, /permission="branches:view_all"/);
  const tables = readFileSync(join(process.cwd(), "src/app/(app)/settings/usage/_components/usage-tables.tsx"), "utf8");
  assert.match(tables, /list_amount/);
  assert.doesNotMatch(tables, /\.reduce\(|Number\(|parseFloat/);
});
