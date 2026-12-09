/** Who sees "Add Existing Loan" on the Loans list. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { moduleHidden } from "@/constants/menu-modules";
import type { Permission } from "@/types";
import { addExistingLoanShown, canAddExistingLoan, EXISTING_LOAN_PERMISSIONS } from "./access";

const holding = (...held: Permission[]) => (p: Permission) => held.includes(p);
const hiding = (...keys: string[]) => {
  const set = new Set(keys);
  return (key: string) => moduleHidden(key, set);
};

test("the page needs both Data Import and loan creation", () => {
  assert.deepEqual([...EXISTING_LOAN_PERMISSIONS], ["imports:process", "loans:create"]);
  assert.equal(canAddExistingLoan(holding("imports:process", "loans:create")), true);
  assert.equal(canAddExistingLoan(holding("imports:process")), false);
  assert.equal(canAddExistingLoan(holding("loans:create")), false);
  assert.equal(canAddExistingLoan(holding()), false);
});

test("the button shows with both permissions while Data Import isn't hidden", () => {
  const both = holding("imports:process", "loans:create");
  assert.equal(addExistingLoanShown(both, hiding()), true);
  assert.equal(addExistingLoanShown(both, hiding("data_import")), false);
  assert.equal(addExistingLoanShown(both, hiding("payments.auto_pay", "savings")), true);
  assert.equal(addExistingLoanShown(holding("loans:create"), hiding()), false);
  assert.equal(addExistingLoanShown(holding("imports:process"), hiding()), false);
});
