/**
 * The Existing Loans list (plan §5 "Shell"): its tabs, the query each sends,
 * and what each row offers. Pure, so it runs under `tsx --test`.
 */
import { normaliseSearchQuery } from "@/hooks/use-search-page";
import type { RegistrationListParams } from "@/services/existing-loan-registration.service";
import type { RegistrationRow } from "@/types/existing-loan-registration";

export type RegistrationTab = "all" | "drafts" | "registered";

export const REGISTRATION_TABS: readonly { value: RegistrationTab; label: string }[] = [
  { value: "all", label: "All" },
  { value: "drafts", label: "Drafts" },
  { value: "registered", label: "Registered" },
];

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
    ...(tab === "drafts" ? { status: "draft" as const } : tab === "registered" ? { status: "registered" as const } : {}),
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
    openLoan: row.status === "registered" && row.loan !== null,
    continueDraft: draft && canCreate,
    discard: draft && canCreate,
  };
}

/** The Status column: a registered loan's status now (the server's words), else the registration's. */
export function rowStatusLabel(row: Pick<RegistrationRow, "status" | "status_label" | "display_status_label">): string {
  return row.status === "registered" && row.display_status_label ? row.display_status_label : row.status_label;
}
