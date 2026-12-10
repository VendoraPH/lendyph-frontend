/**
 * Step 2's co-makers, collateral and officer pickers: what each offers and
 * says. The server checks every pick; these only shape the screen.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { staffListParams, STAFF_PICKER_PURPOSES, CHOOSE_MEMBER_FIRST } from "@/lib/staff-search";
import type { Collateral, CollateralType } from "@/types/collateral";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  COLLATERAL_ON_FILE,
  CO_MAKER_ON_FILE,
  coMakerExclusions,
  coMakerOption,
  collateralChoices,
  reviewCoMakers,
  reviewCollaterals,
  toggleId,
} from "./details-extras";

const TYPES = [{ id: 1, name: "Vehicle" }, { id: 2, name: "Land Title" }] as CollateralType[];

const collateral = (over: Partial<Collateral>): Collateral =>
  ({ id: 1, borrower_id: 9, collateral_type_id: 1, detail_value: "ABC 123", amount: 0, active_loans: [], ...over }) as Collateral;

test("each collateral reads its type and detail; one an active loan holds says which", () => {
  const choices = collateralChoices(
    [
      collateral({ id: 1 }),
      collateral({ id: 2, collateral_type_id: 2, detail_value: "TCT-55", active_loans: [{ id: 40, loan_account_number: "LN-0040" }] }),
    ],
    TYPES,
    [],
  );
  assert.deepEqual(choices, [
    { id: 1, label: "Vehicle: ABC 123", heldBy: null },
    { id: 2, label: "Land Title: TCT-55", heldBy: "Pledged to active loan LN-0040" },
  ]);
});

test("a collateral this draft already picked stays choosable, so it can be taken off", () => {
  const [held] = collateralChoices([collateral({ id: 2, active_loans: [{ id: 40, loan_account_number: "LN-0040" }] })], TYPES, [2]);
  assert.equal(held.heldBy, null);
});

test("ticking adds or takes off a collateral; co-makers never offer the member or a pick again", () => {
  assert.deepEqual(toggleId([1, 2], 3), [1, 2, 3]);
  assert.deepEqual(toggleId([1, 2], 1), [2]);
  assert.deepEqual(coMakerExclusions(9, [12]), [9, 12]);
});

test("saved co-makers are named by the draft, picks by the picker, with no read per co-maker", () => {
  const saved = [
    { id: 12, name: "Ana Cruz", member_code: "BRW-0012" },
    { id: 14, name: "Ben Reyes", member_code: null },
  ];
  assert.deepEqual(coMakerOption(12, {}, saved), { id: 12, full_name: "Ana Cruz", borrower_code: "BRW-0012" });
  assert.deepEqual(coMakerOption(14, {}, saved), { id: 14, full_name: "Ben Reyes" });
  assert.deepEqual(coMakerOption(20, { 20: { id: 20, full_name: "Cora Lim" } }, saved), { id: 20, full_name: "Cora Lim" });
  assert.deepEqual(coMakerOption(30, {}, saved), { id: 30, full_name: CO_MAKER_ON_FILE });
  const step = readFileSync(join(process.cwd(), "src/app/(app)/loans/existing/(wizard)/_components/details-step.tsx"), "utf8");
  assert.doesNotMatch(step, /borrowerService/);
});

test("the officer list asks for the member's branch, and only once a member is chosen", () => {
  assert.deepEqual(staffListParams("existing_loans", "", 9), { for: "existing_loans", borrower_id: 9, per_page: 20 });
  assert.deepEqual(staffListParams("existing_loans", "ana", 9), { for: "existing_loans", borrower_id: 9, search: "ana", per_page: 20 });
  assert.deepEqual(staffListParams("loans", "", 9), { per_page: 20 });
  assert.deepEqual(STAFF_PICKER_PURPOSES.existing_loans.permissions, ["existing_loans:create"]);
  assert.equal(CHOOSE_MEMBER_FIRST, "Choose the member first");
});

test("Review lists the co-makers by the draft's names and the collateral by the register", () => {
  const saved = [{ id: 12, name: "Ana Cruz", member_code: "BRW-0012" }];
  assert.deepEqual(reviewCoMakers([12, 30], saved), ["Ana Cruz (BRW-0012)", CO_MAKER_ON_FILE]);
  assert.deepEqual(reviewCoMakers([], saved), []);
  assert.deepEqual(reviewCollaterals([1, 9], [collateral({ id: 1 })], TYPES), ["Vehicle: ABC 123", COLLATERAL_ON_FILE]);
});

test("the Review step shows them, and reads the replay again when it opens", () => {
  const review = readFileSync(join(process.cwd(), "src/app/(app)/loans/existing/(wizard)/_components/review-step.tsx"), "utf8");
  assert.match(review, /label="Co-makers"/);
  assert.match(review, /label="Collateral"/);
  assert.match(review, /label="Account Officer"/);
  // Its schedule shows only once the re-read answered, never the stale rows.
  assert.match(review, /const fresh = preview !== null && !previewLoading \? preview : null/);
  assert.doesNotMatch(review, /rows=\{preview\./);
  // It lists the replay's periods (after the reconciliation adjustments), never schedule.original or .adjusted.
  assert.match(review, /<PeriodsTable caption="Schedule as it will be saved" periods=\{fresh\.periods\} \/>/);
  assert.doesNotMatch(review, /fresh\.schedule\.|ScheduleTable/);
  const wizard = readFileSync(join(process.cwd(), "src/app/(app)/loans/existing/(wizard)/_components/registration-wizard.tsx"), "utf8");
  assert.match(wizard, /if \(next === "review"\) preview\.retry\(\)/);
});
