import type { MenuModuleKey } from "@/constants/menu-modules";
import { loanListParts } from "@/lib/hidden-module-parts";
import type { Permission } from "@/types";

/** Both are needed (promise 10): the Data Import's own permission, and creating loans. */
export const EXISTING_LOAN_PERMISSIONS: readonly Permission[] = ["imports:process", "loans:create"];

/** The page that adds one existing loan. */
export const ADD_EXISTING_LOAN_HREF = "/loans/existing/new";

/** The page's title, its button's label and its breadcrumb. */
export { ADD_EXISTING_LOAN_TITLE } from "@/lib/page-titles";

/** Whether the user holds every permission the page needs. */
export function canAddExistingLoan(can: (permission: Permission) => boolean): boolean {
  return EXISTING_LOAN_PERMISSIONS.every(can);
}

/**
 * Whether the Loans list shows "Add Existing Loan": the user holds both
 * permissions, and Menu Visibility doesn't hide Data Import, which owns the page.
 */
export function addExistingLoanShown(
  can: (permission: Permission) => boolean,
  isHidden: (key: MenuModuleKey) => boolean,
): boolean {
  return canAddExistingLoan(can) && loanListParts(isHidden).addExistingLoan;
}
