/**
 * A loan migrated in by Data Import, on its page (finish run, round 5): the
 * cooperative's own Loan No. from the file it came in (`external_loan_no`),
 * shown only when the server sent one. The Loans search finds it too.
 * Pure, so it runs under `tsx --test`.
 */
export const IMPORTED_LOAN_NO_LABEL = "Loan No. in the imported file";

/** The same Loan No. on a loan registered through the Existing Loans wizard, which had no file. */
export const REGISTERED_LOAN_NO_LABEL = "Loan No. from the coop's record";

/** The file's Loan No., or null on a loan that was not imported. */
export function importedLoanNo(loan: { external_loan_no?: string | null } | null | undefined): string | null {
  const value = loan?.external_loan_no;
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

/**
 * Whether the loan came in by Data Import: the server's `is_imported`, else
 * (an older payload) a Loan No. from the file.
 */
export function isImportedLoan(
  loan: { is_imported?: boolean | null; external_loan_no?: string | null } | null | undefined,
): boolean {
  if (typeof loan?.is_imported === "boolean") return loan.is_imported;
  return importedLoanNo(loan) !== null;
}

/**
 * The approval card's note for an imported loan (finish run round 7): it was
 * approved in the cooperative's own records before it came in, so it has no
 * approval chain here. It replaces "Approval chain unavailable", which read as
 * if something were missing.
 */
export const IMPORTED_APPROVAL_TITLE = "Imported from the cooperative's records";

export function importedApprovalNote(loan: { external_loan_no?: string | null } | null | undefined): string {
  const loanNo = importedLoanNo(loan);
  return `This loan was imported from the cooperative's records${loanNo === null ? "" : ` (Loan No. ${loanNo})`}, so it has no approval chain in Lendy. It was approved before it was imported.`;
}

/**
 * A loan registered through Loans → Existing Loans (`registration_source` =
 * existing_loan): approved in the cooperative's own records before it was
 * registered, with its history replayed, so it has no approval chain here.
 * Until the loan resource sends `registration_source`, no loan reads as one
 * and the imported note stands.
 */
export function isRegisteredExistingLoan(loan: { registration_source?: string | null } | null | undefined): boolean {
  return loan?.registration_source === "existing_loan";
}

/** How the loan entered Lendy, in the server's words (`registration_source_label`): "Registered existing loan". */
export function registrationSourceLabel(loan: { registration_source_label?: string | null } | null | undefined): string {
  const label = loan?.registration_source_label?.trim();
  return label ? label : "Registered existing loan";
}

/** The approval card's title for a registered loan: "Registered existing loan (no approval chain)". */
export function registeredApprovalTitle(loan: { registration_source_label?: string | null } | null | undefined): string {
  return `${registrationSourceLabel(loan)} (no approval chain)`;
}

export function registeredApprovalNote(loan: { display_number?: string | null } | null | undefined): string {
  const number = loan?.display_number?.trim() ? loan.display_number.trim() : null;
  return `This loan${number === null ? "" : ` (${number})`} was registered from the cooperative's records with its history, so it has no approval chain in Lendy. No money was released when it was registered.`;
}
