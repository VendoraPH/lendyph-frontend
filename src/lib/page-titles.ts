/**
 * Page titles by route id, shared by the header's breadcrumb and the report
 * and printable catalogs, so a breadcrumb reads the same title as the menu
 * ("Cash Flow Statement", not "Cash_flow").
 *
 * Titles only: no service or template imports, so the header can read them
 * without pulling either catalog into its bundle. The type imports below are
 * erased at build time.
 */
import type { ReportId } from "@/app/(app)/reports/_lib/types";
import type { PrintableId } from "@/lib/printables/types";
import { parseEditLoanId } from "@/app/(app)/loans/new/_lib/edit-loan-id";
import { AMLA_REPORT_TITLES } from "@/lib/amla/report-titles";

/** The loan form's own title in edit mode (`/loans/new?edit={id}`). */
export const EDIT_LOAN_TITLE = "Edit Loan Application";

/** The quick entry for a loan that started before Lendy (`/loans/existing/new`). */
export const ADD_EXISTING_LOAN_TITLE = "Add Existing Loan";

/**
 * Pages whose middle part has no page of its own, so the breadcrumb reads the
 * section and the page only ("Loans › Add Existing Loan").
 */
const FLAT_PAGE_TITLES: Readonly<Record<string, string>> = {
  "loans/existing/new": ADD_EXISTING_LOAN_TITLE,
};

/** The page's own title when its breadcrumb skips the middle part; undefined otherwise. */
export function flatPageTitle(segments: readonly string[]): string | undefined {
  return own(FLAT_PAGE_TITLES, segments.join("/"));
}

export const REPORT_TITLES: Readonly<Record<ReportId, string>> = {
  daily_collection: "Daily Collection Report",
  repayments_list: "Repayments List",
  collection_efficiency: "Collection Efficiency",
  performance: "Officer / Branch Performance",
  cash_flow: "Cash Flow Statement",
  share_capital: "Share Capital Report",
  provisioning: "Loan Loss Provisioning",
  profit_sharing: "Profit Sharing",
  savings_balances: "Savings Balances",
  savings_transactions: "Savings Transactions",
  time_deposit_maturities: "Time Deposit Maturities",
  savings_interest_postings: "Savings Interest Postings",
  savings_dormant: "Dormant Savings Accounts",
  savings_statement: "Savings Statement",
  savings_gl_control: "Savings GL Control",
  savings_summary: "Deposit Summary",
  savings_accounts: "Savings Account Listing",
  savings_deposits: "Savings Deposits",
  savings_withdrawals: "Savings Withdrawals",
  savings_large_transactions: "Large Savings Transactions",
  savings_time_deposits: "Time Deposits Outstanding",
  savings_interest_accrual: "Savings Interest Accrual",
  savings_account_activity: "Savings Account Activity",
  savings_member_statement: "Member Deposit Statement",
  portfolio_summary: "Portfolio Summary",
  income_report: "Income Report",
  aging_report: "Aging Report",
  portfolio_by_product: "Loan Portfolio by Product",
  due_past_due_list: "Due / Past Due List",
  borrower_report: "Member Report",
  disbursement_report: "Disbursement Summary",
  releases_list: "Releases List",
  statement_of_account: "Statement of Account",
  subsidiary_ledger: "Subsidiary Ledger",
};

/**
 * Titles of the documents in the `/printables` catalog. The time deposit
 * certificate, the savings passbook and the savings receipt are printed from
 * their own pages, not the catalog, so they have no route here.
 */
export const PRINTABLE_TITLES: Readonly<
  Record<Exclude<PrintableId, "time_deposit_certificate" | "savings_passbook" | "savings_receipt">, string>
> = {
  disclosure_statement: "Disclosure Statement",
  promissory_note: "Promissory Note",
  release_voucher: "Loan Release Voucher",
  amortization_schedule: "Amortization Schedule",
  demand_letter: "Demand Letter",
  official_receipt: "Official Receipt",
  share_capital_certificate: "Share Capital Certificate",
  member_ledger_card: "Member Ledger Card",
  savings_opening_form: "Savings Account Opening Form",
  savings_agreement: "Savings Account Agreement",
  savings_closure_form: "Account Closure Form",
  savings_dormancy_notice: "Dormancy Notice",
  savings_withdrawal_slip: "Withdrawal Slip",
  time_deposit_maturity_notice: "Time Deposit Maturity Notice",
  time_deposit_early_termination: "Early Termination Form",
};

/** The bulk-import workbook's title in the Documents catalog, and so its breadcrumb. */
export const DATA_IMPORT_TEMPLATE_TITLE = "Data Import Template";

/** Fixed sub-pages, whatever section they sit under. */
const SUB_PAGE_TITLES: Readonly<Record<string, string>> = {
  products: "Loan Products",
  amortization: "Amortization Calculator",
  restructure: "Restructure",
  history: "History",
  profile: "Profile",
  "loan-products": "Loan Products",
  "user-roles": "Role and Permissions",
};

/**
 * Sections whose second segment has its own title there: a catalog id, or a
 * "new" page named after what it creates.
 */
const ID_TITLES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  loans: { new: "New Application" },
  borrowers: { new: "New Member" },
  collaterals: { new: "New Collateral" },
  reports: REPORT_TITLES,
  printables: { ...PRINTABLE_TITLES, "data-template": DATA_IMPORT_TEMPLATE_TITLE },
  "credit-scoring": {
    borrowers: "Member Scores",
    assessment: "Credit Assessment",
    "risk-monitoring": "Risk Monitoring",
    "score-history": "Score History",
  },
  // Each module's settings, as Settings lists them (MODULE_SETTINGS_NAV),
  // whether or not the module's menu entry is built in.
  settings: {
    accounting: "Accounting",
    "savings-products": "Savings Products",
    savings: "Savings",
    cda: "CDA",
    cic: "CIC",
    "scorecard-configuration": "Scorecard Configuration",
    "credit-scoring": "Credit Scoring",
  },
  dashboard: { executive: "Executive Dashboard" },
  payments: { history: "Payment History" },
  "share-capital": {
    ledger: "Subsidiary Ledger",
    pledges: "Pledge Entry",
    "auto-credit": "Auto-Credit",
  },
  savings: {
    dashboard: "Dashboard",
    accounts: "Savings Accounts",
    "time-deposits": "Time Deposits",
    transactions: "Savings Transactions",
    approvals: "Savings Approvals",
    interest: "Savings Interest",
    "auto-credit": "Savings Auto-Credit",
    dormant: "Dormant Accounts",
  },
  cda: {
    calendar: "Compliance Calendar",
    capr: "CAPR",
    "financial-statements": "Financial Statements",
    "performance-audit": "Performance Audit",
    "social-audit": "Social Audit",
    pesos: "Enhanced PESOS",
    "loan-classification": "Loan Classification",
    officers: "Officers & Trainings",
    mediation: "Mediation & Conciliation",
    "sworn-statement": "Sworn Statement",
    "tax-reports": "ATIR & ABR",
    documents: "Compliance Documents",
    submissions: "Submission History",
  },
};

/**
 * Pages a level further down (`/accounting/journals/new`), by their section and
 * page, as each page titles itself. A record there reads "Detail".
 */
const NESTED_PAGE_TITLES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  "accounting/journals": { new: "New Journal Entry" },
  "loans/reminders": { history: "Message History" },
  // Each AMLA report reads the server's title for it (`/amla/reports/<key>`).
  "amla/reports": AMLA_REPORT_TITLES,
  // A correction file has its own page under Corrections, titled as it titles itself.
  "cic/corrections": { new: "Prepare Correction" },
};

/**
 * A section's own page that reads its menu title after the section's
 * (`/savings` reads "Savings › Savings Accounts"): the section also holds a
 * dashboard, so the section's title alone doesn't say which page is open.
 */
const ROOT_PAGE_TITLES: Readonly<Record<string, string>> = {
  savings: "Savings Accounts",
};

/** A record's sub-pages (`/borrowers/{id}/edit`), by section, as each page titles itself. */
const RECORD_PAGE_TITLES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  borrowers: { edit: "Edit Member" },
};

function own<T>(map: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.hasOwn(map, key) ? map[key] : undefined;
}

/** The menu's title for a route, when the menu lists it. */
export type MenuTitle = (href: string) => string | undefined;

/** A menu entry as `menuTitles` reads it: the sidebar's sections and their pages. */
interface MenuEntry {
  title: string;
  href: string;
  children?: readonly { title: string; href: string }[];
}

/**
 * The menu's titles by route (`/accounting/journals` reads "Journal Entries").
 * A section's own title wins over a page at the same route ("Loans", not
 * "All Loans").
 */
export function menuTitles(menu: readonly MenuEntry[]): MenuTitle {
  const titles = new Map<string, string>();
  for (const section of menu) {
    for (const page of section.children ?? []) {
      if (!titles.has(page.href)) titles.set(page.href, page.title);
    }
  }
  for (const section of menu) titles.set(section.href, section.title);
  return (href) => titles.get(href);
}

/** Segments that are initials, so their words aren't built from the letters ("CIC", not "Cic"). */
const SEGMENT_WORDS: Readonly<Record<string, string>> = {
  cic: "CIC",
};

/** A route segment as words: "cash_flow" and "cash-flow" both read "Cash flow"; "cic" reads "CIC". */
export function humanizeSegment(segment: string): string {
  return own(SEGMENT_WORDS, segment) ?? segment.charAt(0).toUpperCase() + segment.slice(1).replace(/[-_]/g, " ");
}

/**
 * The breadcrumb label for the segment under `section` (`/reports/cash_flow`
 * reads "Cash Flow Statement"). A report or printable id reads its catalog
 * title, a fixed sub-page its label, a page the menu lists the menu's title
 * (`menuTitle`), and anything else its words. The loan form in edit mode
 * (`?edit={id}`, read as the page reads it) reads the page's own title.
 */
export function subPageTitle(
  section: string,
  segment: string,
  query: { edit?: string | null; menuTitle?: MenuTitle } = {},
): string {
  if (section === "loans" && segment === "new" && parseEditLoanId(query.edit ?? null) !== null) {
    return EDIT_LOAN_TITLE;
  }
  return (
    own(own(ID_TITLES, section) ?? {}, segment) ??
    own(SUB_PAGE_TITLES, segment) ??
    query.menuTitle?.(`/${section}/${segment}`) ??
    humanizeSegment(segment)
  );
}

/** The menu title a section's own page (`/savings`) shows after the section's; undefined for the rest. */
export function rootPageTitle(section: string): string | undefined {
  return own(ROOT_PAGE_TITLES, section);
}

/**
 * The breadcrumb label for a page a level further down, under `section` and
 * `page`: "Detail" for a record (`/accounting/journals/{id}`), else the page's
 * own title (`/accounting/journals/new` reads "New Journal Entry"), the menu's,
 * or its words.
 */
/**
 * Pages whose third part names a record type, followed by the record
 * (`/amla/customers/members/7`): the breadcrumb reads the record's part, so
 * the page ends "Detail" as other record pages do.
 */
const RECORD_TYPE_PARTS: Readonly<Record<string, readonly string[]>> = {
  "amla/customers": ["members", "walk-ins"],
};

/** The part a page further down reads its breadcrumb title from: the third, or a typed record's own. */
export function nestedSegment(segments: readonly string[]): string {
  const [section, page, type, record] = segments;
  const types = own(RECORD_TYPE_PARTS, `${section}/${page}`);
  if (types?.includes(type) && segments.length === 4 && /^\d+$/.test(record)) return record;
  return type;
}

export function nestedPageTitle(
  section: string,
  page: string,
  segment: string,
  menuTitle?: MenuTitle,
): string {
  if (/^\d+$/.test(segment)) return "Detail";
  return (
    own(own(NESTED_PAGE_TITLES, `${section}/${page}`) ?? {}, segment) ??
    menuTitle?.(`/${section}/${page}/${segment}`) ??
    humanizeSegment(segment)
  );
}

/**
 * The breadcrumb label for a record's page (`/borrowers/{id}`): "Detail", or
 * the page's own title for a sub-page such as `/borrowers/{id}/edit`.
 */
export function detailPageTitle(section: string, subPage: string | undefined): string {
  if (subPage === undefined) return "Detail";
  return own(own(RECORD_PAGE_TITLES, section) ?? {}, subPage) ?? "Detail";
}
