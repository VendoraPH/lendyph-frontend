/**
 * The Existing Loans list (plan §5 "Shell"): its tabs, the query each sends,
 * and what each row offers. Pure, so it runs under `tsx --test`.
 */
import { normaliseSearchQuery } from "@/hooks/use-search-page";
import type { RegistrationListParams } from "@/services/existing-loan-registration.service";
import { DRAFT_NUMBER_TEXT } from "../../_lib/next-number";
import type { RegistrationRow } from "@/types/existing-loan-registration";

export type RegistrationTab = "all" | "drafts" | "registered" | "voided";

/** All lists drafts and registered loans (the server's default); voided registrations only show on their own tab. */
export const REGISTRATION_TABS: readonly { value: RegistrationTab; label: string }[] = [
  { value: "all", label: "All" },
  { value: "drafts", label: "Drafts" },
  { value: "registered", label: "Registered" },
  { value: "voided", label: "Voided" },
];

const TAB_STATUS: Partial<Record<RegistrationTab, RegistrationListParams["status"]>> = {
  drafts: "draft",
  registered: "registered",
  voided: "voided",
};

export const REGISTRATION_PAGE_SIZE = 25;
export const REGISTRATION_PAGE_SIZES = [25, 50, 100] as const;

/** The page the wizard opens for a draft. */
export const registrationHref = (id: number | string): string => `/loans/existing/${id}`;
export const EXISTING_LOANS_HREF = "/loans/existing";

/** `?tab=` as a tab; anything else is All. */
export function readTab(value: string | null | undefined): RegistrationTab {
  return REGISTRATION_TABS.some((t) => t.value === value) ? (value as RegistrationTab) : "all";
}

/** `GET /existing-loans/registrations`'s query: the tab's status, the search as the server matches it, and the page. */
export function listParams(tab: RegistrationTab, search: string, page: number, perPage: number): RegistrationListParams {
  const query = normaliseSearchQuery(search);
  return {
    ...(TAB_STATUS[tab] ? { status: TAB_STATUS[tab] } : {}),
    ...(query === "" ? {} : { search: query }),
    page,
    per_page: perPage,
  };
}

export interface RowActions {
  /** The registered loan's page. */
  openLoan: boolean;
  /** Back into the wizard. */
  continueDraft: boolean;
  /** Discard, after a confirm. */
  discard: boolean;
}

export function rowActions(row: Pick<RegistrationRow, "status" | "loan">, canCreate: boolean): RowActions {
  const draft = row.status === "draft";
  return {
    // A voided registration's loan stays on file, read as Voided.
    openLoan: (row.status === "registered" || row.status === "voided") && row.loan !== null,
    continueDraft: draft && canCreate,
    discard: draft && canCreate,
  };
}

/** The Loan No. column: a draft has none yet, so it says when it comes; any other row reads the server's number. */
export function rowLoanNumber(row: Pick<RegistrationRow, "status" | "loan_number">): string {
  if (row.status === "draft") return DRAFT_NUMBER_TEXT;
  return row.loan_number ?? "—";
}

/** The Status column: a registered loan's status now (the server's words), else the registration's. */
/**
 * A row's Total Outstanding, as the server sends it. A voided registration
 * owes nothing in Lendy, so it reads a dash even while the server still sends
 * its old figure; any null reads a dash too.
 */
export function rowOutstanding(row: Pick<RegistrationRow, "status" | "total_outstanding">): string | null {
  return row.status === "voided" ? null : row.total_outstanding;
}

export function rowStatusLabel(row: Pick<RegistrationRow, "status" | "status_label" | "display_status_label">): string {
  return row.status === "registered" && row.display_status_label ? row.display_status_label : row.status_label;
}
