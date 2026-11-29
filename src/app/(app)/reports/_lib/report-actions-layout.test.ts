/**
 * The report page's date and action row (`REPORT_ACTIONS_LAYOUT`).
 *
 * WHAT THIS PROVES: on phones the row wraps, the date fields fill the width
 * instead of keeping 160 px each, and Generate Preview takes a line of its own,
 * so none of them can run off a 390 px screen; from `sm` the fields keep their
 * 160 px width; the page uses these classes for every date field and the button.
 * WHAT IT DOES NOT PROVE: the rendered layout (browser check).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { REPORT_ACTIONS_LAYOUT } from "./report-actions-layout";

const tokens = (classes: string) => classes.split(/\s+/).filter(Boolean);
const has = (classes: string, token: string) => tokens(classes).includes(token);

test("on phones the row wraps, so no control runs off the screen", () => {
  assert.ok(has(REPORT_ACTIONS_LAYOUT.row, "flex-wrap"));
  assert.ok(has(REPORT_ACTIONS_LAYOUT.row, "items-end"), "the button stays on the fields' baseline");
});

test("on phones the date fields share the width, and from sm keep 160 px", () => {
  for (const t of ["flex-1", "min-w-0", "sm:flex-none"]) assert.ok(has(REPORT_ACTIONS_LAYOUT.field, t), t);
  for (const t of ["w-full", "sm:w-40"]) assert.ok(has(REPORT_ACTIONS_LAYOUT.dateInput, t), t);
  assert.ok(!has(REPORT_ACTIONS_LAYOUT.dateInput, "w-40"), "no fixed 160 px on phones");
});

test("on phones Generate Preview takes its own full-width line", () => {
  assert.ok(has(REPORT_ACTIONS_LAYOUT.phoneGenerate, "w-full"));
});

test("widths only: the row sets no field height (field-height.test.ts)", () => {
  for (const classes of Object.values(REPORT_ACTIONS_LAYOUT)) {
    assert.ok(!tokens(classes).some((t) => /(^|:)h-/.test(t)), classes);
  }
});

test("the report page lays out every date field and the button with these classes", () => {
  const page = readFileSync(resolve(process.cwd(), "src/app/(app)/reports/[reportId]/page.tsx"), "utf8");
  const dates = page.match(/type="date"/g)?.length ?? 0;
  assert.equal(dates, 3, "Cutoff Date, From and To");
  assert.equal(page.match(/REPORT_ACTIONS_LAYOUT\.field\b/g)?.length, dates);
  assert.equal(page.match(/REPORT_ACTIONS_LAYOUT\.dateInput\b/g)?.length, dates);
  assert.equal(page.match(/REPORT_ACTIONS_LAYOUT\.row\b/g)?.length, 1);
  assert.equal(page.match(/REPORT_ACTIONS_LAYOUT\.phoneGenerate\b/g)?.length, 1);
});

test("on phones the filters come first and Generate Preview last, in the page's order too", () => {
  // Arvin's QA follow-up, 2026-11-29: Branch sat below the button on phones.
  // The button moves in the markup, not only on screen, so Tab follows the
  // order the user sees.
  const page = readFileSync(resolve(process.cwd(), "src/app/(app)/reports/[reportId]/page.tsx"), "utf8");
  const buttons = [...page.matchAll(/<GenerateButton\b/g)].map((m) => m.index ?? -1);
  assert.equal(buttons.length, 2, "one place for desktop, one for phones");
  const [desktop, phone] = buttons;
  const scope = page.indexOf("{/* Scope row");
  const branch = page.indexOf("htmlFor={branchFieldId}");
  assert.ok(desktop < scope, "desktop: the button stays beside the dates");
  assert.ok(scope < branch && branch < phone, "phones: Branch and the other filters, then the button");
  assert.match(page.slice(desktop - 40, desktop), /\{!isMobile && \(\s*$/);
  assert.match(page.slice(phone - 200, phone), /\{isMobile && \(/);
  assert.ok(page.slice(phone).indexOf("</CardContent>") > 0, "the phone button is the card's last line");
});
