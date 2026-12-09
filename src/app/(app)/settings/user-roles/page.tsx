"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { RouteGuard } from "@/components/common";
import { FillSection, PageFill, ScrollBox } from "@/components/common/page-fill";
import { FIT_CLASSES } from "@/lib/page-fill";
import { FormStep, FormStepper, type FormStepperHandle } from "@/components/common/form-stepper";
import { FORM_STEP_GRID } from "@/lib/form-stepper";
import { validationErrors } from "@/lib/credit-scoring/field-errors";
import { useDialogOpening } from "@/hooks";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import type { Action, Permission } from "@/types";
import { MODULE_ACTIONS, moduleActionLabel, type UIModule } from "./_lib/permission-matrix";
import { OFFERED_MODULE_TOTAL, roleModuleCount } from "./_lib/module-count";
import {
  roleItemFromApi,
  rolePayload,
  setModulePermissions,
  slugify,
  togglePermission as togglePermissionIn,
  type RoleItem,
} from "./_lib/role-item";
import { roleService } from "@/services/role.service";
import { PermissionGate } from "@/components/common";
import { useAuthStore } from "@/store";
import { Spinner } from "@/components/ui/spinner";
import {
  ShieldCheck,
  Search,
  LayoutDashboard,
  Users,
  FileText,
  CreditCard,
  BarChart3,
  Settings as SettingsIcon,
  UserCog,
  History,
  Landmark,
  Lock,
  Plus,
  Pencil,
  Trash2,
  Power,
  PowerOff,
  Zap,
  Smartphone,
  FileSpreadsheet,
  BookOpenCheck,
  BookOpen,
  ListTree,
  ReceiptText,
  Wallet,
  Gauge,
  AlarmClock,
  BellRing,
  PiggyBank,
  ClipboardCheck,
  MonitorSmartphone,
  Sparkles,
  Package,
  Building2,
  ArrowLeftRight,
  FileInput,
  FileUp,
  ShieldAlert,
  EyeOff,
  FileClock,
  Receipt,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { notifyValidation } from "@/lib/notify";
import { getErrorMessage } from "@/lib/api-error";
import { describePermission, otherRoleSaveErrors, readablePermissionKeys, roleSaveErrorMessage } from "./_lib/role-save-error";
import { roleConflictMessage } from "./_lib/role-conflict";
import { canToggleActive, roleActivationError, roleStatusMark } from "./_lib/role-activation";
import {
  GRANT_LOCK_REASON,
  canGrant,
  editLockReason,
  grantLockReason,
  moduleToggleTargets,
  type GrantingCaller,
} from "./_lib/role-grant";
import { completeRows } from "@/lib/paginate";
import {
  ROLE_STEPS,
  roleFormErrors,
  roleStepErrors,
  roleStepProblem,
  type RoleStepInput,
  type RoleStepProblem,
} from "./_lib/role-steps";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Module metadata — describes each feature area protected by permissions.
// Which modules are offered at all is decided in _lib/permission-matrix.ts.
// ---------------------------------------------------------------------------

interface ModuleMeta {
  label: string;
  description: string;
  icon: LucideIcon;
  features: string[];
}

const MODULE_META: Record<UIModule, ModuleMeta> = {
  fees: {
    label: "Fees",
    description: "Reusable fees, loan product applicability, and conditions.",
    icon: CreditCard,
    features: ["View fee rules", "Create and edit fees for selected products", "Delete fee rules"],
  },
  penalties: {
    label: "Penalties",
    description: "Late penalty rates by days late, for loan products. New loans copy their product's configuration.",
    icon: AlarmClock,
    features: [
      "View penalty configurations",
      "Create and edit configurations, and activate or deactivate them",
      "Delete configurations no loan carries",
    ],
  },
  dashboard: {
    label: "Dashboard",
    description: "Main KPI dashboard with portfolio metrics and trends.",
    icon: LayoutDashboard,
    features: [
      "View portfolio KPIs and collection trends",
      "Monitor recent transactions",
      "Open, export and set alert thresholds on the executive dashboard",
    ],
  },
  borrowers: {
    label: "Members",
    description: "Manage member profiles and records.",
    icon: Users,
    features: [
      "View and search member profiles",
      "Create new members",
      "Update member details and status",
      "Deactivate / archive member records",
      "Move a member to another branch when nothing of theirs is open",
    ],
  },
  loans: {
    label: "Loans",
    description: "Loan applications, approval, release, and lifecycle.",
    icon: FileText,
    features: [
      "View loans and loan products",
      "Create new loan applications",
      "Update loan details and amortization",
      "Approve, reject, or release loans",
      "Void draft loans",
    ],
  },
  loan_products: {
    label: "Loan Products",
    description: "The products, rates, terms and fees loan applications are built from.",
    icon: Package,
    features: [
      "Create new loan products",
      "Edit, activate and deactivate products",
      "Delete loan products",
    ],
  },
  loan_origination: {
    label: "Loan Origination",
    description:
      "Online loan applications from public links, their review and assessment. Changing the module's settings also needs See all branches.",
    icon: FileInput,
    features: [
      "View applications, links, assessments and documents",
      "Verify documents, assign officers, request information and send for approval",
      "Run and annotate the preliminary assessment",
      "Turn an approved application into a loan",
      "Configure public links and the module's settings",
    ],
  },
  existing_loans: {
    label: "Existing Loans",
    description:
      "Loans that started before Lendy, registered with their history. A registered loan is Ongoing at once, with no approval chain and no money released.",
    icon: FileClock,
    features: [
      "View the Existing Loans list, drafts and their figures",
      "Keep drafts and register existing loans (with Loans: Create and Members: View)",
      "Add a documented reconciliation adjustment where the record differs",
    ],
  },
  payments: {
    label: "Payments",
    description: "Record and manage loan payments and receipts.",
    icon: CreditCard,
    features: [
      "View payment history and receipts",
      "Record new payments",
      "Update payment records",
      "Void payments with audit trail",
    ],
  },
  share_capital: {
    label: "Share Capital",
    description: "Member share capital ledger, pledges, and auto-credit.",
    icon: Landmark,
    features: [
      "View subsidiary ledger and balances",
      "Create pledge entries and contributions",
      "Update pledge amounts and schedules",
      "Run auto-credit batches",
    ],
  },
  collaterals: {
    label: "Collateral Management",
    description: "Register collaterals and attach them to loans.",
    icon: ShieldCheck,
    features: [
      "View registered collaterals across members",
      "Register new collaterals",
      "Update collateral details",
      "Delete collaterals (when not attached to active loans)",
    ],
  },
  reports: {
    label: "Reports",
    description: "Business reports, analytics, and exports.",
    icon: BarChart3,
    features: [
      "View daily collection, portfolio, income, aging, and member reports",
      "Export reports to PDF or Excel",
    ],
  },
  users: {
    label: "User Management",
    description: "System users, role assignment, and access.",
    icon: UserCog,
    features: [
      "View users across branches",
      "Create new users",
      "Update user roles, branches, and credentials",
      "Deactivate users",
    ],
  },
  branches: {
    label: "Branch Access",
    description: "Which branches' records a user can see.",
    icon: Building2,
    features: [
      "Without this, a user sees only the branches they are assigned to",
      "See every branch's members, loans, payments and reports",
      "Add, edit, open and close branches (with See all branches)",
    ],
  },
  interbranch_transfers: {
    label: "Interbranch Transfers",
    description: "Money moved between branches through Interbranch Clearing.",
    icon: ArrowLeftRight,
    features: [
      "View transfers between branches",
      "Start a transfer",
      "Approve a transfer someone else started",
      "Confirm a transfer at the receiving branch",
    ],
  },
  settings: {
    label: "Settings",
    description: "System configuration: branches, profile, roles.",
    icon: SettingsIcon,
    features: [
      "View settings pages (profile, branches, roles)",
      "Update settings and system configuration",
    ],
  },
  menu_visibility: {
    label: "Menu Visibility",
    description:
      "Which menus this deployment shows. Opening it also needs the administrator password, which the server checks.",
    icon: EyeOff,
    features: ["Show or hide menus, with their pages and settings, after entering the administrator password"],
  },
  usage: {
    label: "Usage",
    description: "This deployment's billable usage, such as existing loan registrations.",
    icon: Receipt,
    features: ["View the billable usage events and their monthly totals"],
  },
  audit_logs: {
    label: "Audit Trail",
    description: "System activity logs and audit trail.",
    icon: History,
    features: [
      "View all system actions (logins, CRUD, approvals, voids)",
      "Export audit logs",
    ],
  },
  auto_pay: {
    label: "Auto-Pay",
    description: "Batch loan repayment processing via CBS integration.",
    icon: Zap,
    features: [
      "Preview batch auto-pay totals and partial rows",
      "Run auto-pay batch to process dues",
      "Enable or disable auto-pay per loan with CBS reference",
    ],
  },
  gcash: {
    label: "GCash",
    description: "GCash Cash In / Cash Out transactions and tiered charges.",
    icon: Smartphone,
    features: [
      "View GCash transactions and reports",
      "Record Cash In and Cash Out on behalf of members",
      "Mark pending Cash Ins as paid",
      "Configure tiered charge rates",
    ],
  },
  // Required by `Record<UIModule, ModuleMeta>` the moment `imports` joined the
  // `Module` union — this catalog is exhaustive, so the module cannot exist
  // without a description here. Which is the point: this screen is where an
  // admin reads what a permission actually lets someone do.
  imports: {
    label: "Data Import",
    description:
      "One-time CSV migration of an existing member and loan book into Lendyph.",
    icon: FileSpreadsheet,
    features: [
      "Upload member and loan CSVs and run the migration",
      "Creates members AND loans in bulk, with no approval chain",
    ],
  },
  accounting: {
    label: "Accounting",
    description:
      "The reporting side of the books, plus the privileged verbs that lock or correct them.",
    icon: BookOpenCheck,
    features: [
      "View the accounting dashboard, general ledger and trial balance",
      "View the four financial statements and the BIR books",
      "Reconcile a cash or bank account against an external statement",
      "Close and reopen an accounting period",
      "Configure accounting settings and the automatic posting map",
      "Post the allowance for credit losses",
    ],
  },
  chart_of_accounts: {
    label: "Chart of Accounts",
    description: "The account tree every journal posts into.",
    icon: ListTree,
    features: [
      "View the chart of accounts",
      "Add, rename and deactivate accounts",
      "Deactivating is the only removal available once an account has entries",
    ],
  },
  journals: {
    label: "Journal Entries",
    description:
      "Manual double-entry records. Drafting and posting are separate grants on purpose.",
    icon: BookOpen,
    features: [
      "View journal entries and their lines",
      "Draft a manual entry — changes nothing until posted",
      "Post an entry, which moves the books and cannot be edited afterwards",
      "Reverse a posted entry, which writes a mirror entry and keeps both",
    ],
  },
  expenses: {
    label: "Expenses & Payables",
    description: "Operating costs, whether paid immediately or owed.",
    icon: ReceiptText,
    features: [
      "View expenses and outstanding payables",
      "Record an expense against a cash account or as a payable",
      "Settle a payable",
    ],
  },
  cash_accounts: {
    label: "Cash & Bank",
    description: "Cash on hand, bank accounts and the e-money wallets.",
    icon: Wallet,
    features: [
      "View cash, bank, GCash and Maya balances",
      "Move money between own accounts — a transfer, never income",
    ],
  },
  credit_scoring: {
    label: "Credit Scoring",
    description: "Member credit scores, risk monitoring, and human credit decisions.",
    icon: Gauge,
    features: [
      "View the dashboard, member scores, assessments, risk monitoring and score history",
      "Record a credit decision (approve, decline, refer, hold) against a score",
      "Configure the scorecard and credit scoring settings",
    ],
  },
  cic: {
    label: "CIC Reporting",
    description:
      "The monthly credit data files for the Credit Information Corporation. Every CIC permission also needs See all branches.",
    icon: FileUp,
    features: [
      "View data readiness, subject and contract records, issues, corrections and submission history",
      "Prepare a file, take a test or correction capture, and override a loan's CIC fields",
      "Encrypt and download a file, and record it as sent to CIC",
      "Record CIC's answer on a file someone else prepared",
      "Configure CIC settings, its public key, and the product and code mappings",
    ],
  },
  reminders: {
    label: "Reminders",
    description: "Automated SMS and email payment reminders to members. In test mode they are logged, not sent.",
    icon: BellRing,
    features: [
      "View the reminders dashboard, queue, message history and a loan's reminders",
      "Send one reminder to a member by hand",
      "Pause and resume reminders for everyone, one member or one loan",
      "Configure rules, templates and the SMS and email set-up",
    ],
  },
  savings: {
    label: "Savings & Deposits",
    description: "Members' savings accounts, time deposits, approvals and interest runs.",
    icon: PiggyBank,
    features: [
      "View accounts, time deposits, ledgers and savings reports",
      "Open savings accounts and place time deposits",
      "Post deposits, withdrawals, transfers and holds, and request reversals",
      "Close, freeze and reactivate accounts, and pre-terminate time deposits",
      "Approve or reject requests and interest runs made by someone else",
      "Run and post interest",
      "Manage savings products, rates, tax rules and approval amounts",
    ],
  },
  cda: {
    label: "CDA Compliance",
    description:
      "The cooperative's annual CDA reports, registers and filings. Every CDA permission also needs See all branches.",
    icon: ClipboardCheck,
    features: [
      "View the CDA dashboard, calendar, reports and registers",
      "Prepare reports and send them for review",
      "Upload compliance documents",
      "Return a report for changes",
      "Approve a report someone else sent for review",
      "Finalize, reopen, record the filing and export reports",
      "Keep the officers, trainings, social programs and mediation registers",
      "See the restricted mediation, audit and tax reports",
      "Configure the regulatory profile, deadlines and extensions",
    ],
  },
  member_portal: {
    label: "Member Portal",
    description:
      "Members' online access, their requests and announcements. Changing the portal settings also needs See all branches.",
    icon: MonitorSmartphone,
    features: [
      "See portal counts, the accounts list and a member's access card",
      "Issue activation and password reset codes after checking a valid ID",
      "Turn a member's access off or on, unlock, sign out everywhere and share files",
      "Decide members' profile change, withdrawal and new account requests",
      "Write, publish and withdraw announcements to members",
      "Configure the portal and publish its terms",
    ],
  },
  linda: {
    label: "Linda (AI assistant)",
    description:
      "Ask Linda about collections, overdue members, loans and disbursements. Choosing its AI model also needs See all branches.",
    icon: Sparkles,
    features: ["Ask Linda questions", "Choose the AI model Linda uses"],
  },
  amla: {
    label: "AMLA Compliance",
    description:
      "Anti-money laundering monitoring, cases and filings with the AMLC. Cases, reports, screening, sanctions and settings also need See all branches.",
    icon: ShieldAlert,
    features: [
      "See the AMLA dashboard and reports, and work monitoring alerts",
      "Run cases, due diligence and AML risk, and screen against watchlists",
      "Place and lift holds for an AMLA order",
      "Prepare covered and suspicious transaction reports, and approve someone else's",
      "Export filing files and record filings with the AMLC",
      "Change AMLA settings and read the AMLA log",
    ],
  },
};


const ACTION_META: Record<Action, { label: string; colorClass: string }> = {
  view: { label: "View", colorClass: "bg-slate-500/10 text-slate-700 border-slate-500/30" },
  create: { label: "Create", colorClass: "bg-blue-500/10 text-blue-700 border-blue-500/30" },
  update: { label: "Update", colorClass: "bg-amber-500/10 text-amber-700 border-amber-500/30" },
  delete: { label: "Deactivate", colorClass: "bg-red-500/10 text-red-700 border-red-500/30" },
  approve: { label: "Approve", colorClass: "bg-green-500/10 text-green-700 border-green-500/30" },
  reject: { label: "Reject", colorClass: "bg-red-500/10 text-red-700 border-red-500/30" },
  release: { label: "Release", colorClass: "bg-emerald-500/10 text-emerald-700 border-emerald-500/30" },
  restructure: { label: "Restructure", colorClass: "bg-purple-500/10 text-purple-700 border-purple-500/30" },
  write_off: { label: "Write off restructure shortfall", colorClass: "bg-red-500/10 text-red-700 border-red-500/30" },
  edit_in_approval: { label: "Edit loans at their approval step", colorClass: "bg-amber-500/10 text-amber-700 border-amber-500/30" },
  extend: { label: "Extend", colorClass: "bg-purple-500/10 text-purple-700 border-purple-500/30" },
  reset_password: { label: "Reset password", colorClass: "bg-amber-500/10 text-amber-700 border-amber-500/30" },
  void: { label: "Void", colorClass: "bg-rose-500/10 text-rose-700 border-rose-500/30" },
  mark_collected: { label: "Mark Collected", colorClass: "bg-teal-500/10 text-teal-700 border-teal-500/30" },
  export: { label: "Export", colorClass: "bg-indigo-500/10 text-indigo-700 border-indigo-500/30" },
  process: { label: "Process", colorClass: "bg-violet-500/10 text-violet-700 border-violet-500/30" },
  toggle: { label: "Toggle", colorClass: "bg-cyan-500/10 text-cyan-700 border-cyan-500/30" },
  transact: { label: "Transact", colorClass: "bg-fuchsia-500/10 text-fuchsia-700 border-fuchsia-500/30" },
  settings: { label: "Configure", colorClass: "bg-zinc-500/10 text-zinc-700 border-zinc-500/30" },
  post: { label: "Post", colorClass: "bg-emerald-500/10 text-emerald-700 border-emerald-500/30" },
  reverse: { label: "Reverse", colorClass: "bg-orange-500/10 text-orange-700 border-orange-500/30" },
  reconcile: { label: "Reconcile", colorClass: "bg-sky-500/10 text-sky-700 border-sky-500/30" },
  close: { label: "Close Period", colorClass: "bg-stone-500/10 text-stone-700 border-stone-500/30" },
  allowance: { label: "Post the allowance", colorClass: "bg-red-500/10 text-red-700 border-red-500/30" },
  transfer: { label: "Transfer", colorClass: "bg-lime-500/10 text-lime-700 border-lime-500/30" },
  override: { label: "Override", colorClass: "bg-pink-500/10 text-pink-700 border-pink-500/30" },
  send: { label: "Send", colorClass: "bg-blue-500/10 text-blue-700 border-blue-500/30" },
  pause: { label: "Pause", colorClass: "bg-amber-500/10 text-amber-700 border-amber-500/30" },
  pay: { label: "Pay", colorClass: "bg-green-500/10 text-green-700 border-green-500/30" },
  manage: { label: "Manage", colorClass: "bg-orange-500/10 text-orange-700 border-orange-500/30" },
  view_all: { label: "See all branches", colorClass: "bg-sky-500/10 text-sky-700 border-sky-500/30" },
  prepare: { label: "Prepare", colorClass: "bg-blue-500/10 text-blue-700 border-blue-500/30" },
  upload: { label: "Upload", colorClass: "bg-cyan-500/10 text-cyan-700 border-cyan-500/30" },
  review: { label: "Review", colorClass: "bg-amber-500/10 text-amber-700 border-amber-500/30" },
  finalize: { label: "Finalize", colorClass: "bg-emerald-500/10 text-emerald-700 border-emerald-500/30" },
  reopen: { label: "Reopen", colorClass: "bg-orange-500/10 text-orange-700 border-orange-500/30" },
  submit: { label: "Record filing", colorClass: "bg-teal-500/10 text-teal-700 border-teal-500/30" },
  manage_officers: { label: "Manage officers", colorClass: "bg-violet-500/10 text-violet-700 border-violet-500/30" },
  manage_social: { label: "Manage social programs", colorClass: "bg-lime-500/10 text-lime-700 border-lime-500/30" },
  manage_mediation: { label: "Manage mediation", colorClass: "bg-rose-500/10 text-rose-700 border-rose-500/30" },
  view_mediation: { label: "See mediation", colorClass: "bg-rose-500/10 text-rose-700 border-rose-500/30" },
  view_audit: { label: "See audit reports", colorClass: "bg-indigo-500/10 text-indigo-700 border-indigo-500/30" },
  view_tax: { label: "See tax reports", colorClass: "bg-indigo-500/10 text-indigo-700 border-indigo-500/30" },
  invite: { label: "Issue codes", colorClass: "bg-blue-500/10 text-blue-700 border-blue-500/30" },
  requests: { label: "Decide requests", colorClass: "bg-teal-500/10 text-teal-700 border-teal-500/30" },
  announcements: { label: "Announcements", colorClass: "bg-violet-500/10 text-violet-700 border-violet-500/30" },
  use: { label: "Use", colorClass: "bg-orange-500/10 text-orange-700 border-orange-500/30" },
  // Loan Origination verbs.
  assess: { label: "Assess", colorClass: "bg-sky-500/10 text-sky-700 border-sky-500/30" },
  convert: { label: "Convert", colorClass: "bg-emerald-500/10 text-emerald-700 border-emerald-500/30" },
  // AMLA verbs; each module reads its own words (MODULE_ACTION_LABELS).
  alerts: { label: "Alerts", colorClass: "bg-amber-500/10 text-amber-700 border-amber-500/30" },
  cases: { label: "Cases", colorClass: "bg-violet-500/10 text-violet-700 border-violet-500/30" },
  cdd: { label: "Due diligence", colorClass: "bg-sky-500/10 text-sky-700 border-sky-500/30" },
  screening: { label: "Screening", colorClass: "bg-cyan-500/10 text-cyan-700 border-cyan-500/30" },
  sanctions: { label: "Sanctions", colorClass: "bg-red-500/10 text-red-700 border-red-500/30" },
  ctr: { label: "Covered transactions", colorClass: "bg-indigo-500/10 text-indigo-700 border-indigo-500/30" },
  str: { label: "Suspicious transactions", colorClass: "bg-rose-500/10 text-rose-700 border-rose-500/30" },
  audit: { label: "AMLA log", colorClass: "bg-stone-500/10 text-stone-700 border-stone-500/30" },
  analytics: { label: "Analytics", colorClass: "bg-blue-500/10 text-blue-700 border-blue-500/30" },
  receive: { label: "Receive", colorClass: "bg-teal-500/10 text-teal-700 border-teal-500/30" },
};

/** "credit_scoring:settings" → "Credit Scoring: Configure", as the matrix labels it. */
function describeMatrixPermission(permission: string): string {
  const [module, action] = permission.split(":");
  const moduleLabel = MODULE_META[module as UIModule]?.label;
  const actionLabel =
    (MODULE_META[module as UIModule] && moduleActionLabel(module as UIModule, action as Action)) ||
    ACTION_META[action as Action]?.label;
  return moduleLabel && actionLabel ? `${moduleLabel}: ${actionLabel}` : describePermission(permission);
}

const ROLE_BADGE: Record<string, string> = {
  admin: "bg-brand-orange/10 text-brand-orange border-brand-orange/30",
  loan_officer: "bg-blue-500/10 text-blue-700 border-blue-500/30",
  loan_processor: "bg-teal-500/10 text-teal-700 border-teal-500/30",
  cashier: "bg-green-500/10 text-green-700 border-green-500/30",
  collector: "bg-purple-500/10 text-purple-700 border-purple-500/30",
  viewer: "bg-slate-500/10 text-slate-700 border-slate-500/30",
  manager: "bg-indigo-500/10 text-indigo-700 border-indigo-500/30",
  bod1: "bg-sky-500/10 text-sky-700 border-sky-500/30",
  bod2: "bg-sky-500/10 text-sky-700 border-sky-500/30",
  bod3: "bg-sky-500/10 text-sky-700 border-sky-500/30",
  bod4: "bg-sky-500/10 text-sky-700 border-sky-500/30",
  bod5: "bg-sky-500/10 text-sky-700 border-sky-500/30",
  bod6: "bg-sky-500/10 text-sky-700 border-sky-500/30",
  bod7: "bg-sky-500/10 text-sky-700 border-sky-500/30",
};

// ---------------------------------------------------------------------------
// Role Form Dialog (Create / Edit)
// ---------------------------------------------------------------------------

interface RoleFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: RoleItem | null; // null = create
  existingKeys: string[];
  /** Saves the role: the server's 422 field errors when it refused them, else null. */
  onSave: (role: RoleItem) => Promise<Record<string, string[]> | null>;
  readOnly?: boolean;
  /** Switch a read-only view into the editor. */
  onEdit?: () => void;
  saving?: boolean;
}

function RoleFormDialog({
  open,
  onOpenChange,
  role,
  existingKeys,
  onSave,
  readOnly = false,
  onEdit,
  saving = false,
}: RoleFormDialogProps) {
  const isEdit = !!role;
  const callerUser = useAuthStore((s) => s.user);
  const caller: GrantingCaller = { roles: callerUser?.roles ?? [], permissions: callerUser?.permissions ?? [] };
  const editLock = role ? editLockReason(role.key, caller) : null;
  const [label, setLabel] = useState("");
  const [description, setDescription] = useState("");
  const [permissions, setPermissions] = useState<Set<Permission>>(new Set());
  const stepperRef = useRef<FormStepperHandle>(null);

  if (useDialogOpening(open, role)) {
    setLabel(role?.label ?? "");
    setDescription(role?.description ?? "");
    setPermissions(new Set(role?.permissions ?? []));
  }

  function togglePermission(mod: UIModule, act: Action) {
    setPermissions((prev) => togglePermissionIn(prev, `${mod}:${act}` as Permission));
  }

  function toggleModule(mod: UIModule, enable: boolean) {
    setPermissions((prev) => setModulePermissions(prev, mod, enable, (p) => canGrant(caller, p)));
  }

  const stepInput: RoleStepInput = {
    label,
    description,
    permissionCount: permissions.size,
    isEdit,
    roleKey: role?.key ?? null,
    existingKeys,
  };

  // A step fails as the save did: one "Please complete" toast for the missing
  // fields, or the problem's own toast.
  function showProblem(problem: RoleStepProblem) {
    if (!problem) return;
    if (problem.kind === "missing") notifyValidation(problem.fields.map((f) => f.label));
    else toast.error(problem.message);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    for (const step of ROLE_STEPS) {
      const problem = roleStepProblem(step.id, stepInput);
      if (problem) {
        showProblem(problem);
        return;
      }
    }
    const key = isEdit && role ? role.key : slugify(label);

    const errors = await onSave({
      id: role?.id,
      key,
      label: label.trim(),
      description: description.trim(),
      permissions: Array.from(permissions),
      isSystem: role?.isSystem ?? false,
      isActive: role?.isActive ?? true,
    });
    if (errors) stepperRef.current?.showErrors(roleFormErrors(errors));
  }

  const modules = Object.keys(MODULE_META) as UIModule[];
  const totalSelected = permissions.size;
  // A caller who isn't a super_admin can't add a permission they don't hold.
  const someLocked =
    !readOnly &&
    modules.some((mod) =>
      MODULE_ACTIONS[mod].some((act) => {
        const perm = `${mod}:${act}` as Permission;
        return grantLockReason(caller, perm, permissions.has(perm)) !== null;
      })
    );

  const detailsFields = (
    <div className={FORM_STEP_GRID.roomy}>
      <div className="space-y-2">
        <Label htmlFor="role-label">
          Role Name <span className="text-destructive">*</span>
        </Label>
        <Input
          id="role-label"
          name="label"
          placeholder="e.g. Branch Manager"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          disabled={readOnly}
        />
      </div>
      <div className={cn("space-y-2", FORM_STEP_GRID.wide)}>
        <Label htmlFor="role-desc">
          Description <span className="text-destructive">*</span>
        </Label>
        <Input
          id="role-desc"
          name="description"
          placeholder="Short description of this role"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={readOnly}
        />
      </div>
    </div>
  );

  // The permissions matrix. In the editor it is the Permissions step, whose
  // title names it, and it scrolls inside the step.
  const permissionsMatrix = (
    <div data-field="permissions">
      <div className={cn("flex items-center mb-2", readOnly ? "justify-between" : "justify-end")}>
        {readOnly && <Label className="text-sm font-semibold">Permissions</Label>}
        <Badge variant="outline" className="text-xs">
          {totalSelected} selected
        </Badge>
      </div>
      {someLocked && (
        <p className="mb-2 text-xs text-muted-foreground">
          {GRANT_LOCK_REASON}, so the boxes for the others are locked.
        </p>
      )}

      <div className="space-y-3">
        {modules.map((mod) => {
          const meta = MODULE_META[mod];
          const Icon = meta.icon;
          const actions = MODULE_ACTIONS[mod];
          const grantedCount = actions.filter((a) =>
            permissions.has(`${mod}:${a}` as Permission)
          ).length;
          // The header toggle covers every action but the own-checkbox
          // ones (write_off) that the role has or the caller can grant,
          // so it reads checked when those are all on.
          const toggleTargets = moduleToggleTargets(mod, permissions, caller);
          const allSelected =
            toggleTargets.length > 0 &&
            toggleTargets.every((a) => permissions.has(`${mod}:${a}` as Permission));
          const someSelected = grantedCount > 0 && !allSelected;

          return (
            <div
              key={mod}
              className={cn(
                "rounded-lg border p-3 transition-colors",
                grantedCount > 0 ? "bg-card" : "bg-muted/30"
              )}
            >
              <div className="flex items-start justify-between gap-3 mb-2">
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={cn(
                      "h-8 w-8 rounded-md flex items-center justify-center shrink-0",
                      grantedCount > 0
                        ? "bg-brand-orange/10 text-brand-orange"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{meta.label}</p>
                    <p className="text-xs text-muted-foreground">{meta.description}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-muted-foreground">
                    {grantedCount}/{actions.length}
                  </span>
                  <Checkbox
                    checked={allSelected}
                    indeterminate={someSelected}
                    onCheckedChange={() => toggleModule(mod, !allSelected)}
                    disabled={readOnly || toggleTargets.length === 0}
                    title={!readOnly && toggleTargets.length === 0 ? GRANT_LOCK_REASON : undefined}
                    aria-label={`Toggle all ${meta.label} permissions`}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pl-11">
                {actions.map((act) => {
                  const perm = `${mod}:${act}` as Permission;
                  const granted = permissions.has(perm);
                  const lockReason = readOnly ? null : grantLockReason(caller, perm, granted);
                  const actLabel = moduleActionLabel(mod, act) ?? ACTION_META[act].label;
                  return (
                    <label
                      key={act}
                      title={lockReason ?? undefined}
                      className={cn(
                        "flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs select-none transition-colors",
                        readOnly ? "cursor-default" : lockReason ? "cursor-not-allowed opacity-60" : "cursor-pointer",
                        granted
                          ? ACTION_META[act].colorClass
                          : "bg-background text-muted-foreground border-border",
                        !readOnly && !granted && !lockReason && "hover:bg-muted"
                      )}
                    >
                      <Checkbox
                        checked={granted}
                        onCheckedChange={() => togglePermission(mod, act)}
                        disabled={readOnly || lockReason !== null}
                        className="h-3.5 w-3.5"
                        aria-label={
                          lockReason
                            ? `${meta.label} ${actLabel} (${lockReason})`
                            : `${meta.label} ${actLabel}`
                        }
                      />
                      {actLabel}
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-brand-orange" />
            {readOnly ? "Role Details" : isEdit ? "Edit Role" : "Create New Role"}
            {role?.isSystem && (
              <Badge variant="outline" className="ml-2 text-xs gap-1">
                <Lock className="h-3 w-3" />
                System Role
              </Badge>
            )}
          </DialogTitle>
          <DialogDescription>
            {readOnly
              ? "What this role can do. Choose Edit to change it."
              : isEdit
                ? "Update role details and configure permissions per module."
                : "Define a new role and select which permissions it should grant."}
          </DialogDescription>
        </DialogHeader>

        {readOnly ? (
          <>
            {/* Viewing isn't a form: the details and the matrix read as one scrolling page. */}
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pt-2">
              {detailsFields}
              {permissionsMatrix}
            </div>

            <div className="flex shrink-0 justify-end gap-3 pt-4 border-t">
              <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
                Close
              </Button>
              {onEdit && (
                <PermissionGate permission="settings:update">
                  <span title={editLock ?? undefined} className="inline-flex">
                    <Button
                      onClick={onEdit}
                      disabled={editLock !== null}
                      aria-label={editLock ? `Edit (${editLock})` : undefined}
                      className="gap-1 bg-brand-orange text-brand-orange-foreground hover:bg-brand-orange-dark"
                    >
                      <Pencil className="h-4 w-4" />
                      Edit
                    </Button>
                  </span>
                </PermissionGate>
              )}
            </div>
          </>
        ) : (
          <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
            <FormStepper
              ref={stepperRef}
              layout="dialog"
              mode={isEdit ? "edit" : "create"}
              steps={ROLE_STEPS}
              validateStep={(stepId) => roleStepErrors(roleStepProblem(stepId, stepInput))}
              onInvalid={(_errors, stepId) => showProblem(roleStepProblem(stepId, stepInput))}
              submitLabel={isEdit ? "Save Changes" : "Create Role"}
              submittingLabel="Saving..."
              submitting={saving}
              actions={
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
                  Cancel
                </Button>
              }
            >
              <FormStep id="details">{detailsFields}</FormStep>
              <FormStep id="permissions">{permissionsMatrix}</FormStep>
            </FormStepper>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

function UserRolesContent() {
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [formRole, setFormRole] = useState<RoleItem | null>(null);
  const [formMode, setFormMode] = useState<"view" | "edit" | "create">("view");
  const [deleteTarget, setDeleteTarget] = useState<RoleItem | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const refreshUser = useAuthStore((s) => s.refreshUser);
  const currentUserRoles = useAuthStore((s) => s.user?.roles ?? []);
  const callerUser = useAuthStore((s) => s.user);
  const caller: GrantingCaller = { roles: callerUser?.roles ?? [], permissions: callerUser?.permissions ?? [] };

  const maybeRefreshCurrentUser = async (affectedRoleKey?: string) => {
    if (!affectedRoleKey) return;
    if (currentUserRoles.includes(affectedRoleKey)) {
      await refreshUser();
    }
  };

  async function loadRoles() {
    setLoading(true);
    try {
      const list = completeRows(await roleService.listAll());
      setRoles(list.map(roleItemFromApi));
    } catch {
      toast.error("We couldn't load the roles. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRoles();
  }, []);

  // Answers the 422's field errors, so the dialog opens the step holding them.
  async function handleSaveRole(item: RoleItem): Promise<Record<string, string[]> | null> {
    setActionLoading(true);
    try {
      const payload = rolePayload(item, { isEdit: formMode === "edit" });
      if (formMode === "create") {
        await roleService.create(payload);
        toast.success("Role created");
      } else if (formMode === "edit" && item.id != null) {
        await roleService.update(item.id, payload);
        toast.success("Role updated");
      }
      setFormOpen(false);
      await loadRoles();
      if (formMode === "edit") {
        await maybeRefreshCurrentUser(item.key);
      }
      return null;
    } catch (err) {
      // The role was deleted by another request while this save waited:
      // nothing was written, so close the form and show the current list.
      const conflict = roleConflictMessage(err);
      if (conflict) {
        toast.error(conflict);
        setFormOpen(false);
        await loadRoles();
        return null;
      }
      // A permission the server doesn't seed comes back as a raw
      // "permissions.N is invalid"; name the permission instead.
      const refused = roleSaveErrorMessage(err, item.permissions, describeMatrixPermission);
      if (refused) {
        toast.error(refused);
        for (const message of otherRoleSaveErrors(err)) toast.error(message);
        return validationErrors(err);
      }
      // The API's own reason (a taken name, a permission it does not have)
      // is what tells the admin what to change; a bare "try again" hid it.
      // Permission keys it lists read as the matrix labels them.
      const fallback = formMode === "create" ? "We couldn't create the role. Please try again." : "We couldn't update the role. Please try again.";
      toast.error(readablePermissionKeys(getErrorMessage(err, fallback), describeMatrixPermission));
      return validationErrors(err);
    } finally {
      setActionLoading(false);
    }
  }

  async function handleToggleActive(role: RoleItem) {
    if (role.id == null) return;
    setActionLoading(true);
    try {
      if (role.isActive) {
        await roleService.deactivate(role.id);
        toast.success("Role deactivated");
      } else {
        await roleService.reactivate(role.id);
        toast.success("Role reactivated");
      }
      await loadRoles();
      await maybeRefreshCurrentUser(role.key);
    } catch (err) {
      // A 422 (deactivating a role you hold, reactivating one carrying a
      // permission you don't hold) says what to do; a 409 means the role was
      // deleted meanwhile, so the list is reloaded.
      const { message, reload } = roleActivationError(err, "We couldn't update the role status. Please try again.");
      toast.error(readablePermissionKeys(message, describeMatrixPermission));
      if (reload) await loadRoles();
    } finally {
      setActionLoading(false);
    }
  }

  async function handleDeleteRole() {
    if (!deleteTarget || deleteTarget.id == null) return;
    setActionLoading(true);
    try {
      const affected = deleteTarget.key;
      await roleService.delete(deleteTarget.id);
      toast.success("Role deleted");
      setDeleteTarget(null);
      await loadRoles();
      await maybeRefreshCurrentUser(affected);
    } catch (err) {
      // Already deleted by another request: nothing was written, so close the
      // dialog and show the current list.
      const conflict = roleConflictMessage(err);
      if (conflict) {
        toast.error(conflict);
        setDeleteTarget(null);
        await loadRoles();
        return;
      }
      toast.error("We couldn't delete the role. Please try again.");
    } finally {
      setActionLoading(false);
    }
  }

  const filtered = useMemo(() => {
    if (!search.trim()) return roles;
    const q = search.toLowerCase();
    return roles.filter(
      (r) =>
        r.label.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.key.toLowerCase().includes(q)
    );
  }, [roles, search]);

  const totalModules = OFFERED_MODULE_TOTAL;
  const customCount = roles.filter((r) => !r.isSystem).length;

  function openView(role: RoleItem) {
    setFormRole(role);
    setFormMode("view");
    setFormOpen(true);
  }

  function openEdit(role: RoleItem) {
    setFormRole(role);
    setFormMode("edit");
    setFormOpen(true);
  }

  function openCreate() {
    setFormRole(null);
    setFormMode("create");
    setFormOpen(true);
  }

  return (
    <PageFill>
      {/* Header */}
      <div className="flex shrink-0 flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Role and Permissions</h1>
          <p className="text-sm text-muted-foreground">
            Manage roles and their access rights across every system module
          </p>
        </div>
        <PermissionGate permission="settings:update">
          <Button
            onClick={openCreate}
            className="bg-brand-orange text-brand-orange-foreground hover:bg-brand-orange-dark"
          >
            <Plus className="mr-2 h-4 w-4" />
            New Role
          </Button>
        </PermissionGate>
      </div>

      {/* Summary Cards */}
      <div className="grid shrink-0 gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Roles</CardTitle>
            <ShieldCheck className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{roles.length}</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Defined in the backend
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Modules Protected</CardTitle>
            <SettingsIcon className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{totalModules}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Feature areas with access control</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Custom Roles</CardTitle>
            <UserCog className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{customCount}</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Created on top of the built-in roles
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Search */}
      <div className="relative max-w-sm shrink-0">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search roles..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      {/*
        Roles table, with the module reference beside it from 2xl, where both
        fit. Below 2xl the reference is a collapsed section under the table, so
        the table keeps the width for its columns and actions.
      */}
      <FillSection className="gap-6 2xl:grid 2xl:grid-cols-[minmax(0,1fr)_20rem] fit:2xl:grid-rows-[minmax(0,1fr)]">
        {/* Roles Table */}
        <Card className={FIT_CLASSES.section}>
          <CardContent className={cn(FIT_CLASSES.section, "p-0")}>
            <ScrollBox>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Role</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Modules</TableHead>
                    <TableHead>Permissions</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading && (
                    <TableRow>
                      <TableCell colSpan={5} className="h-24 text-center">
                        <div className="flex items-center justify-center">
                          <Spinner className="size-5 text-muted-foreground" />
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                  {!loading &&
                    filtered.map((r) => {
                      const moduleCount = roleModuleCount(r.permissions);
                      const editLock = editLockReason(r.key, caller);
                      return (
                        <TableRow
                          key={r.key}
                          className={cn(
                            "cursor-pointer hover:bg-muted/50",
                            !r.isActive && "opacity-60"
                          )}
                          onClick={() => openView(r)}
                        >
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <ShieldCheck className="h-4 w-4 text-brand-orange shrink-0" />
                              <Badge
                                variant="outline"
                                className={cn(
                                  "font-medium",
                                  ROLE_BADGE[r.key] ??
                                    "bg-slate-500/10 text-slate-700 border-slate-500/30"
                                )}
                              >
                                {r.label}
                              </Badge>
                              {roleStatusMark(r.isActive) && (
                                <Badge variant="outline" className="text-xs text-muted-foreground">
                                  {roleStatusMark(r.isActive)}
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="min-w-56 whitespace-normal">
                            <span className="text-sm text-muted-foreground">
                              {r.description || "—"}
                            </span>
                          </TableCell>
                          <TableCell>
                            <span className="text-sm">
                              {moduleCount}{" "}
                              <span className="text-muted-foreground">of {totalModules}</span>
                            </span>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-xs">
                              {r.permissions.length}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              <PermissionGate permission="settings:update">
                                <span title={editLock ?? undefined} className="inline-flex">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-7 gap-1 text-xs"
                                    disabled={editLock !== null}
                                    aria-label={editLock ? `Edit (${editLock})` : undefined}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openEdit(r);
                                    }}
                                  >
                                    <Pencil className="h-3 w-3" />
                                    Edit
                                  </Button>
                                </span>
                              </PermissionGate>
                              {canToggleActive(r.key) && (
                                <PermissionGate permission="settings:update">
                                  <>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="h-7 w-7 p-0"
                                      title={r.isActive ? "Deactivate role" : "Reactivate role"}
                                      disabled={actionLoading}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleToggleActive(r);
                                      }}
                                    >
                                      {r.isActive ? (
                                        <PowerOff className="h-3 w-3" />
                                      ) : (
                                        <Power className="h-3 w-3" />
                                      )}
                                    </Button>
                                  </>
                                </PermissionGate>
                              )}
                              <PermissionGate permission="settings:delete">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-7 w-7 p-0 text-destructive hover:bg-destructive/10"
                                  title="Delete role"
                                  disabled={actionLoading}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setDeleteTarget(r);
                                  }}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              </PermissionGate>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  {!loading && filtered.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                        No roles match your search.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </ScrollBox>
          </CardContent>
        </Card>

        {/* Module reference: beside the table from 2xl */}
        <Card className={cn(FIT_CLASSES.section, "hidden 2xl:flex")}>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Module Reference</CardTitle>
            <p className="text-xs text-muted-foreground">
              Every feature area protected by access control
            </p>
          </CardHeader>
          <CardContent className={FIT_CLASSES.section}>
            <ScrollBox className="p-px">
              <ModuleReferenceList className="grid gap-3" />
            </ScrollBox>
          </CardContent>
        </Card>

        {/* Module reference: a collapsed section under the table below 2xl */}
        <details className="shrink-0 rounded-xl bg-card text-sm ring-1 ring-foreground/10 2xl:hidden">
          <summary className="cursor-pointer px-4 py-3">
            <span className="font-medium">Module Reference</span>
            <span className="ml-2 text-xs text-muted-foreground">
              Every feature area protected by access control
            </span>
          </summary>
          <div className="border-t p-4 fit:max-h-[40dvh] fit:overflow-y-auto">
            <ModuleReferenceList className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" />
          </div>
        </details>
      </FillSection>

      <RoleFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        role={formRole}
        existingKeys={roles.map((r) => r.key)}
        onSave={handleSaveRole}
        readOnly={formMode === "view"}
        onEdit={() => setFormMode("edit")}
        saving={actionLoading}
      />

      <Dialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete role?</DialogTitle>
            <DialogDescription>
              This permanently deletes {deleteTarget?.label}. Users currently
              assigned to this role will lose its permissions. This action
              cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-3 pt-4">
            <Button
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={actionLoading}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteRole}
              disabled={actionLoading}
            >
              {actionLoading ? "Deleting..." : "Delete Role"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </PageFill>
  );
}

/** Every feature area protected by access control, for the Module Reference. */
function ModuleReferenceList({ className }: { className: string }) {
  return (
    <div className={className}>
      {(Object.keys(MODULE_META) as UIModule[]).map((mod) => {
        const meta = MODULE_META[mod];
        const Icon = meta.icon;
        return (
          <div key={mod} className="flex items-start gap-3 rounded-lg border p-3">
            <div className="h-8 w-8 rounded-md bg-brand-orange/10 text-brand-orange flex items-center justify-center shrink-0">
              <Icon className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold">{meta.label}</p>
              <p className="text-xs text-muted-foreground">{meta.description}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// The roles themselves come from `GET /roles`, which needs `users:view`.
export default function UserRolesPage() {
  return (
    <RouteGuard permission="settings:view" pageName="Role and Permissions">
      <RouteGuard permission="users:view" pageName="Role and Permissions">
        <UserRolesContent />
      </RouteGuard>
    </RouteGuard>
  );
}
