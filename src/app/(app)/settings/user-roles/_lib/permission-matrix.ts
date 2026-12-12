import type { Action, Module } from "@/types";

/**
 * The modules the roles screen offers permissions for.
 *
 * Modules in `Module` that the API holds no permissions for are left out. A
 * role update that names a permission the API does not have is refused whole
 * (422 on `permissions.N`), so offering one breaks every later save of that
 * role, not just the one tick.
 *
 * - `collections` is retired and no longer used in the system.
 * - `loan_adjustments` is named in the type so pages can check it; the matrix
 *   has never offered it, and a role keeps whatever it holds on save.
 * - `auto_credit` (`auto_credit:process`) is named so the catalog can list the
 *   API's full set; the matrix doesn't offer it either.
 * - `vendor_usage` (`vendor_usage:manage`, Settings → Vendora Link's Billing
 *   Link) and `vendor_settings` (`vendor_settings:manage`, its Settings Link)
 *   are seeded for super_admin alone and stay the Super Admin's: the matrix
 *   doesn't offer them, and a role keeps whatever it holds on save.
 *
 * `credit_scoring` is offered again: the backend seeds
 * `credit_scoring:view|override|settings` (admin and super_admin hold them by
 * default) and answers its placeholder routes with 501 until the module's
 * endpoints are built. An API that predates that refuses a save naming one
 * with a 422; the roles page then names the permission (`role-save-error.ts`).
 * Contract: `docs/CREDIT_SCORING_BACKEND_HANDOFF.md`.
 *
 * `reminders` is offered too (Phase 2): the backend seeds
 * `reminders:view|send|pause|settings` for admin and super_admin.
 *
 * `savings` is offered too (Phase 3): the backend seeds
 * `savings:view|create|transact|close|approve|post|settings` for admin and
 * super_admin.
 *
 * `cda` is offered too (Phase 3): the backend seeds all sixteen `cda:*`
 * permissions for admin and super_admin (`CdaAccess::PERMISSIONS`). Each
 * works only with `branches:view_all`.
 *
 * `member_portal` is offered too (Phase 3): the backend seeds its six staff
 * permissions for admin and super_admin (migration 2026_11_11_700200).
 * `settings` works only with `branches:view_all`.
 *
 * `penalties` is offered too (Phase 4, Settings → Penalties): the backend
 * seeds `penalties:view|create|update|delete` for admin and super_admin.
 *
 * `linda` is offered too (Linda v1): the backend seeds `linda:use|settings`
 * for admin and super_admin. `settings` works only with `branches:view_all`.
 *
 * Phase 6 (X0) seeds, for admin and super_admin only: the thirteen `amla:*`
 * permissions (the Compliance Officer holds them too),
 * `dashboard:analytics|export|settings`, `branches:manage`,
 * `borrowers:transfer`, `interbranch_transfers:view|create|approve|receive`
 * and `loan_origination:view|update|assess|convert|settings`. An API older
 * than X0 refuses a save naming one with a 422, so this ships after X0.
 *
 * `cic` is offered too (Phase 10, CIC Reporting): the backend seeds
 * `cic:view|prepare|submit|review|settings` for admin and super_admin. Each
 * works only with `branches:view_all`.
 *
 * `existing_loans` and `usage` are offered too (Existing Loans wizard): the
 * backend seeds `existing_loans:view|create|reconcile` and `usage:view` for
 * admin and super_admin (migration 2026_12_09_100500).
 */
export type UIModule = Exclude<
  Module,
  "collections" | "loan_adjustments" | "auto_credit" | "vendor_usage" | "vendor_settings"
>;

// Applicable actions per module — only the actions that make sense for each area
export const MODULE_ACTIONS: Record<UIModule, Action[]> = {
  fees: ["view", "create", "update", "delete"],
  // `update` covers editing, activating and deactivating; `delete` removes a
  // configuration no loan carries (the server answers 409 otherwise).
  penalties: ["view", "create", "update", "delete"],
  // `analytics` opens the executive dashboard; `export` and `settings` its
  // exports and alert thresholds. `view` is the everyday dashboard.
  dashboard: ["view", "analytics", "export", "settings"],
  // `transfer` moves a member to another branch, refused while anything of
  // theirs is open.
  borrowers: ["view", "create", "update", "delete", "approve", "transfer"],
  // `write_off` (writing off a restructure's shortfall) is seeded for admin
  // and super_admin; the API's grant guard still refuses it to anyone who
  // doesn't hold it themselves. It's left out of the module toggle (below).
  // `edit_in_approval` (the Chairman/Chairwoman edits a loan at their
  // approval step) is seeded for the Chair's role alone, so only a super admin
  // can grant it on; it's left out of the module toggle too.
  loans: ["view", "create", "update", "delete", "approve", "reject", "release", "restructure", "write_off", "edit_in_approval"],
  // `manage` only: creating, editing and deleting products. Viewing them needs
  // `loans:view`, so there is no `loan_products:view` to offer.
  loan_products: ["manage"],
  // Online applications (Loans → Loan Origination), in the server's order.
  loan_origination: ["view", "update", "assess", "convert", "settings"],
  // Loans that started before Lendy (Loans → Existing Loans): read the list
  // and drafts, keep drafts and register, document a reconciliation difference.
  existing_loans: ["view", "create", "reconcile"],
  payments: ["view", "create", "update", "void"],
  share_capital: ["view", "create", "update"],
  collaterals: ["view", "create", "update", "delete"],
  reports: ["view", "export"],
  users: ["view", "create", "update", "delete"],
  // `view_all`: every branch's data. Without it a user sees just the branches
  // they are assigned to. `manage` adds, edits, opens and closes branches.
  branches: ["view_all", "manage"],
  // Money moved between branches; the maker never approves their own.
  interbranch_transfers: ["view", "create", "approve", "receive"],
  settings: ["view", "update"],
  // `manage` opens Settings → Menu Visibility; the server also asks for the
  // administrator password before anything shows.
  menu_visibility: ["manage"],
  // Settings → Usage: the deployment's billable usage, read only.
  usage: ["view"],
  audit_logs: ["view", "export"],
  auto_pay: ["view", "process", "toggle"],
  gcash: ["view", "transact", "settings"],
  // `process` only. There is no `imports:view`: the page has nothing to look at
  // without running one, so a view-only grant would be a link to an empty
  // wizard, and the template literal `Module:Action` type would happily mint it.
  imports: ["process"],
  // `close` and `settings` sit on `accounting` rather than on a module of their
  // own because neither has a screen to view — they are verbs applied to the
  // whole book. `allowance` (posting the allowance for credit losses) is kept
  // apart from `journals:post`: the allowance run writes an automatic posting
  // against 1200 for every branch, so a bookkeeper who may post a manual
  // journal still can't post one. The API seeds it for super_admin, admin and
  // accountant.
  accounting: ["view", "reconcile", "close", "settings", "allowance"],
  chart_of_accounts: ["view", "create", "update", "delete"],
  // No `update` or `delete`: a posted entry is immutable, and the only lawful
  // correction is `reverse`, which writes a second entry rather than editing
  // the first. Granting "edit a journal" would be granting "rewrite history".
  journals: ["view", "create", "post", "reverse"],
  // `pay` settles a payable: it posts the payment out of a cash account.
  expenses: ["view", "create", "update", "pay"],
  cash_accounts: ["view", "transfer"],
  // `settings` (not `configure`) mirrors `accounting:settings`; `override` is
  // the human decision verb, an action on the borrower profile, not a page.
  credit_scoring: ["view", "override", "settings"],
  // CIC Reporting, in the menu's order: read, prepare a file, submit it, record
  // CIC's answer (never the file's generator), settings.
  cic: ["view", "prepare", "submit", "review", "settings"],
  // `send` is one manual reminder to a member, `pause` stops reminders
  // (all, one member or one loan), `settings` covers rules, templates and the
  // provider set-up.
  reminders: ["view", "send", "pause", "settings"],
  // `transact` covers deposits, withdrawals, transfers, holds and reversal
  // requests; `close` covers closing, freezing and pre-terminating; `approve`
  // decides approvals and interest runs; `post` runs and posts interest.
  savings: ["view", "create", "transact", "close", "approve", "post", "settings"],
  // The report workflow's steps, the three registers' `manage_*` verbs, and
  // the three read-restricted report families, in the server's order.
  cda: [
    "view",
    "prepare",
    "upload",
    "review",
    "approve",
    "finalize",
    "reopen",
    "submit",
    "export",
    "settings",
    "manage_officers",
    "manage_social",
    "manage_mediation",
    "view_mediation",
    "view_audit",
    "view_tax",
  ],
  // The Member Portal's staff side, in the server's order.
  member_portal: ["view", "invite", "manage", "requests", "announcements", "settings"],
  // `use` asks Linda questions; `settings` chooses its AI model.
  linda: ["use", "settings"],
  // AMLA Compliance, in the server's order.
  amla: [
    "view",
    "alerts",
    "cases",
    "cdd",
    "screening",
    "sanctions",
    "ctr",
    "str",
    "approve",
    "export",
    "submit",
    "settings",
    "audit",
  ],
};

/**
 * Where an action's general label reads wrong for one module, the module's own
 * words. `close` is "Close Period" on the books, but on savings it closes,
 * freezes and pre-terminates accounts; `post` there posts interest.
 */
export const MODULE_ACTION_LABELS: Partial<Record<UIModule, Partial<Record<Action, string>>>> = {
  savings: { close: "Close accounts", post: "Post interest" },
  // The general `delete` reads "Deactivate", which on penalties is `update`.
  penalties: {
    view: "View penalty configurations",
    create: "Create configurations",
    update: "Edit, activate and deactivate",
    delete: "Delete unused configurations",
  },
  cda: {
    view: "View reports and registers",
    prepare: "Prepare reports",
    upload: "Upload documents",
    review: "Return for changes",
    approve: "Approve reports",
    finalize: "Finalize reports",
    reopen: "Reopen reports",
    submit: "Record filings with CDA",
    export: "Export reports",
    settings: "Configure CDA settings",
    manage_officers: "Manage officers and trainings",
    manage_social: "Manage social programs",
    manage_mediation: "Manage mediation cases",
    view_mediation: "See mediation reports",
    view_audit: "See audit reports",
    view_tax: "See tax reports",
  },
  dashboard: {
    analytics: "Open the executive dashboard",
    export: "Export the executive dashboard",
    settings: "Set dashboard alert thresholds",
  },
  cic: {
    view: "View CIC reporting",
    prepare: "Prepare files",
    submit: "Submit to CIC",
    review: "Record CIC's answer",
    settings: "CIC settings",
  },
  borrowers: { transfer: "Move members to another branch" },
  menu_visibility: { manage: "Manage menu visibility" },
  existing_loans: {
    view: "View existing loan registrations",
    create: "Register existing loans",
    reconcile: "Add reconciliation adjustments",
  },
  usage: { view: "View billable usage" },
  branches: { manage: "Add, edit, open and close branches" },
  interbranch_transfers: {
    view: "View interbranch transfers",
    create: "Start transfers",
    approve: "Approve someone else's transfers",
    receive: "Confirm transfers received",
  },
  loan_origination: {
    view: "View online applications",
    update: "Review applications and send them for approval",
    assess: "Run and annotate the assessment",
    convert: "Turn approved applications into loans",
    settings: "Configure public links and settings",
  },
  amla: {
    view: "View the AMLA dashboard and reports",
    alerts: "Work monitoring alerts",
    cases: "Manage cases",
    cdd: "Keep due diligence and AML risk",
    screening: "Screen against watchlists",
    sanctions: "Place and lift holds for an AMLA order",
    ctr: "Prepare covered transaction reports",
    str: "Prepare suspicious transaction reports",
    approve: "Approve reports someone else prepared",
    export: "Export filing files",
    submit: "Record filings with the AMLC",
    settings: "Change AMLA settings, rules and calendar",
    audit: "Read the AMLA log",
  },
  member_portal: {
    view: "View portal access and counts",
    invite: "Issue activation and reset codes",
    manage: "Turn access off or on, unlock, sign out and share files",
    requests: "Decide members' requests",
    announcements: "Write announcements",
    settings: "Configure the portal and publish terms",
  },
};

/** The module's own label for an action, or `null` to use the general one. */
export function moduleActionLabel(mod: UIModule, act: Action): string | null {
  return MODULE_ACTION_LABELS[mod]?.[act] ?? null;
}

/**
 * Actions offered with their own checkbox only. The module's "toggle all"
 * neither grants nor revokes them: writing off a restructure's shortfall
 * destroys debt, posting the allowance moves every branch's books, and editing
 * a loan during approval is the Chair's alone, so none is swept in with the
 * rest of its module.
 */
const OWN_CHECKBOX_ONLY: Partial<Record<UIModule, readonly Action[]>> = {
  // Editing a loan during approval belongs to one role, the Chair's.
  loans: ["write_off", "edit_in_approval"],
  accounting: ["allowance"],
  // Mediation cases are confidential, and audit and tax reports are
  // restricted: each is granted on its own, never swept in with the rest.
  cda: ["view_mediation", "view_audit", "view_tax"],
  // Holds for an AMLA order are lifted only by the order, and the AMLA log
  // shows case activity, so neither is swept in with the rest of AMLA.
  amla: ["sanctions", "audit"],
};

/** The actions a module's "toggle all" checkbox covers. */
export function moduleToggleActions(mod: UIModule): Action[] {
  const own = OWN_CHECKBOX_ONLY[mod] ?? [];
  return MODULE_ACTIONS[mod].filter((act) => !own.includes(act));
}
