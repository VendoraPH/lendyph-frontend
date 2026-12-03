/**
 * The Record Payment popup's Total Amount Due (ClickUp 14zfbg0fcda).
 *
 * WHAT THIS PROVES: the panel shows the server's amount due now as sent, with
 * the shared peso format (₱, two decimals, a dash when missing), adds nothing
 * up, stands apart (bold, larger, brand-tinted) and names itself for screen
 * readers; the popup passes it the same `dueNow` figure the breakdown splits.
 * WHAT IT DOES NOT PROVE: how it looks (browser check).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { currencyOrDash } from "@/lib/report-format";

const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");
const panel = read("src/app/(app)/payments/_components/total-amount-due.tsx");
const page = read("src/app/(app)/payments/page.tsx");

test("the amount is the server's figure, in pesos with two decimals, and a dash when missing", () => {
  assert.match(panel, /\{currencyOrDash\(amount\)\}/);
  assert.equal(currencyOrDash(1500), "₱1,500.00");
  assert.equal(currencyOrDash(10.5), "₱10.50");
  assert.equal(currencyOrDash(0), "₱0.00");
  assert.equal(currencyOrDash(null), "—");
});

test("the panel adds nothing up: no arithmetic on money", () => {
  const body = panel.slice(panel.indexOf("export function TotalAmountDue"));
  // `amount` is read twice only: taken from the props, and handed to the formatter.
  const uses = body.match(/(?<![-\w])amount\b(?!-)/g) ?? [];
  assert.equal(uses.length, 2, uses.join(", "));
  assert.doesNotMatch(body, /\breduce\(|Number\(|parseFloat|Math\./);
});

test("the popup passes the server's amount due now, the figure the breakdown splits", () => {
  assert.match(page, /<TotalAmountDue\s+amount=\{dueNow\?\.amount\}/);
  assert.match(page, /periodLabel=\{dueNowPeriodLabel\(dueNow\)\}/);
  assert.match(page, /Total Dues Breakdown/);
});

test("it stands apart and is named for screen readers", () => {
  for (const t of ["font-bold", "text-2xl", "sm:text-3xl", "bg-brand-orange/10", "border-brand-orange/40"]) {
    assert.ok(panel.includes(t), t);
  }
  assert.match(panel, /role="group"\s+aria-labelledby="total-amount-due-label"/);
  assert.match(panel, /id="total-amount-due-label"[\s\S]*Total Amount Due/);
});
