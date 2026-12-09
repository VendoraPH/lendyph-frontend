/**
 * Step 2's co-makers, collateral and officer pickers: what each offers and
 * says. The server checks every pick; these only shape the screen.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { staffListParams, STAFF_PICKER_PURPOSES, CHOOSE_MEMBER_FIRST } from "@/lib/staff-search";
import type { Collateral, CollateralType } from "@/types/collateral";
import { coMakerExclusions, collateralChoices, toggleId, unnamedIds } from "./details-extras";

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
  assert.deepEqual(unnamedIds([12, 14], { 12: {} }), [14]);
});

test("the officer list asks for the member's branch, and only once a member is chosen", () => {
  assert.deepEqual(staffListParams("existing_loans", "", 9), { for: "existing_loans", borrower_id: 9, per_page: 20 });
  assert.deepEqual(staffListParams("existing_loans", "ana", 9), { for: "existing_loans", borrower_id: 9, search: "ana", per_page: 20 });
  assert.deepEqual(staffListParams("loans", "", 9), { per_page: 20 });
  assert.deepEqual(STAFF_PICKER_PURPOSES.existing_loans.permissions, ["existing_loans:create"]);
  assert.equal(CHOOSE_MEMBER_FIRST, "Choose the member first");
});
