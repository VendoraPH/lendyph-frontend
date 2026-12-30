"use client";

import { useMenuVisibility } from "@/hooks/use-menu-visibility";
import { loanPageParts } from "@/lib/hidden-module-parts";
import { Fragment, useState, useMemo, useEffect, useCallback, useRef, use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { notifyError, notifyWarning } from "@/lib/notify";
import { getErrorMessage, validationErrors } from "@/lib/api-error";
import { AxiosError } from "axios";
import { Spinner } from "@/components/ui/spinner";
import {
  loanService,
  loanApprovalService,
  loanAdjustmentService,
  repaymentService,
  reportService,
} from "@/services";
import type { RepaymentPreview } from "@/services/repayment.service";
import { useAuthStore } from "@/store/auth-store";
import { PermissionButton, PrintableMenu, RouteGuard } from "@/components/common";
import { IncompleteListNotice } from "@/components/common/incomplete-list-notice";
import { StaffPicker } from "@/components/common/staff-picker";
import type { PrintableId } from "@/lib/printables/types";
import { toLoanRepayments, type RepaymentListShortfall } from "@/lib/repayment-list";
import { coMakerName } from "@/lib/co-maker-name";
import {
  INSURANCE_OWED_LABEL,
  INSURANCE_PREMIUM_LABEL,
  loanInsuranceOwed,
  previewInsuranceApplied,
} from "@/lib/insurance-premium";
import { applyAutoPaySettings } from "./_lib/auto-pay-settings";
import { loadLoan, loanLoadFailure } from "./_lib/load-loan";
import { workflowEvents, type WorkflowEventKey } from "./_lib/workflow-history";
import {
  approvalRemarksHistory,
  approvalStepState,
  chainEvents,
  readyForRelease,
  revisionRoundView,
  withChainEvents,
} from "./_lib/approval-rounds";
import { proceedsFigures } from "@/lib/restructure-proceeds";
import { useRoleLabels } from "@/hooks/use-role-labels";
import { interestMethodLabel } from "@/app/(app)/loans/new/_lib/loan-preview";
import {
  SEND_BACK_REASON_MAX,
  canSendBackApproved,
  sendBackApprovedPayload,
  sendBackFailureAction,
  sendBackReasonError,
} from "./_lib/send-back-approved";
import type {
  ForwardCandidates,
  LoanApprovalRound,
  LoanApprovalStep as ChainStep,
} from "@/types/loan-approval";
import {
  NO_SCHEDULE_TOTALS,
  allocationBuildUp,
  allocationMatches,
  allocationPenaltyNoteFor,
  rowForAllocation,
  openPeriods,
  readPreviewResponse,
  readScheduleRows,
  readScheduleTotals,
  toDisplaySchedule,
  type ScheduleTotals,
} from "./_lib/server-schedule";
import { ledgerShowsScb, readLoanLedger, type LedgerView } from "./_lib/loan-ledger";
import {
  IMPORTED_APPROVAL_TITLE,
  IMPORTED_LOAN_NO_LABEL,
  REGISTERED_LOAN_NO_LABEL,
  importedApprovalNote,
  importedLoanNo,
  isImportedLoan,
  isRegisteredExistingLoan,
  registeredApprovalNote,
  registeredApprovalTitle,
  registrationSourceLabel,
} from "./_lib/imported-loan";
import { offersRegisteredVoid, registeredVoidConfirm, voidLoanRefusal } from "./_lib/registered-void";
import { readHistoricalPayments, type HistoricalPaymentView } from "./_lib/historical-payments";
import { HistoricalPayments } from "./_components/historical-payments";
import { ConfirmDeleteDialog } from "@/components/common/confirm-delete-dialog";
import { approvalChipLabel } from "./_lib/approval-chip";
import { loanNumberLabel } from "@/lib/loan-number";
import {
  countedUntilHint,
  paymentDateRefusal,
  paymentDayBlocked,
  paymentDayDisabled,
  paymentsCountedUntil,
} from "./_lib/payments-counted-until";
import { paidBeforeImportNote } from "@/lib/paid-before-import";
import {
  interestAmountFigure,
  outstandingPrincipal,
  presetButtons,
  previewOutstandingAfter,
  previewOutstandingBefore,
  totalOutstanding,
  totalPayableFigures,
} from "./_lib/loan-figures";
import {
  dispatchPartialExtend,
  offersExtendOnPartialPayment,
  partialExtendPayload,
  type PartialExtendChoice,
} from "@/lib/partial-extend";
import { PartialExtendPrompt } from "@/components/loans/partial-extend-prompt";
import { ReasonDialog } from "@/components/common/reason-dialog";
import { useSubmitPhase } from "@/hooks/use-submit-phase";
import { ApproveConfirmDialog } from "./_components/approve-confirm-dialog";
import { approveConfirmText, type ApproveConfirmText } from "./_lib/approve-confirm";
import { LOAN_DECISION_NOTE_MAX, adjustmentDecisionDialog, voidPaymentDialog } from "./_lib/decision-dialogs";
import {
  ADJUSTMENT_CANCEL_REASON_MAX,
  cancelAdjustmentDialog,
  cancelAllowed,
  cancellationLine,
  offersCancel,
} from "./_lib/adjustment-cancel";
import {
  RestructuredBalanceFigures,
  ScheduleNotice,
  type ScheduleLoad,
} from "./_components/schedule-notice";
import { AmortizationBalanceTable } from "./_components/amortization-balance-table";
import { LedgerTable } from "./_components/ledger-table";
import { LoanDocumentsCard } from "./_components/loan-documents-card";
import { CreditAssessmentCard } from "./_components/credit-assessment-card";
import { LoanRemindersCard } from "./_components/loan-reminders-card";
import { ShareCapitalCard } from "./_components/share-capital-card";
import { LoanCollateralsCard } from "./_components/loan-collaterals-card";
import { ReleaseDeductions } from "./_components/release-deductions";
import { FormulaSnapshot, type FormulaSnapshotItem } from "./_components/formula-snapshot";
import { PenaltyTerms } from "@/components/loans/penalty-terms";
import { useFeature } from "@/hooks/use-feature";
import { ReleaseCoMakers } from "./_components/release-co-makers";
import { ForwardToPicker } from "./_components/forward-to-picker";
import {
  ANYONE_WITH_THE_ROLE,
  assignedToText,
  canUserActOnStep,
  forwardFieldError,
  forwardPickFor,
  forwardPickName,
  notYourStepMessage,
  withForwardTo,
  type ForwardPick,
} from "./_lib/approval-forward";
import { InsurancePremiumSection } from "./_components/insurance-premium-section";
import {
  insurancePercentageRefusal,
  releaseDialogView,
  releaseInsuranceMode,
  releaseInsuranceQueryFor,
  releaseMethodDetails,
  releaseRequest,
} from "./_lib/release-figures";
import { MethodReferenceFields } from "@/components/common/method-reference-fields";
import { releaseConflictOf } from "./_lib/release-conflict";
import {
  outdatedPrints,
  releaseBlockedReason,
  releaseDocumentsRefusal,
  releaseReadyState,
  releaseStepInstruction,
  reprintNotice,
  waitingForReleasePhrase,
  waitingForReprintLine,
} from "./_lib/reprint-notice";
import { coMakerReprintReminder, insuranceReprintReminder } from "./_lib/release-reminders";
import { ReleaseReminder } from "./_components/release-reminder";
import { useRereadOnReturn } from "./_hooks/use-reread-on-return";
import { DisabledReason } from "@/components/common/disabled-reason";
import { stepConflictMessage } from "./_lib/step-conflict";
import { signOffRefusal, signOffRefusalFor, type KeptRefusal } from "./_lib/sign-off-refusal";
import { approvalChainItems } from "./_lib/left-out-steps";
import { LeftOutStepChip } from "./_components/left-out-step-chip";
import { oncePerKey } from "./_lib/once-per-key";
import { useReleasePreview } from "./_hooks/use-release-preview";
import { useApprovalEditState } from "./_hooks/use-approval-edit-state";
import {
  APPROVAL_ACTIONS_ROW,
  APPROVAL_CARD_ID,
  approvalEditHref,
  asksApprovalEdit,
  offersApprovalEdit,
} from "./_lib/approval-edit";
import { useDeductionsPreview } from "./_hooks/use-deductions-preview";
import type { PreviewReadState } from "./_hooks/use-preview-read";
import { cardDeductionsSource, cardFiguresAreEstimated } from "./_lib/deductions-preview";
import {
  DEFAULT_PAYMENT_METHOD,
  PAYMENT_METHOD_OPTIONS,
  extensionMethodFields,
  extensionReferenceError,
  paymentMethodFields,
  paymentMethodLabel,
  paymentReferenceError,
  readPaymentMethod,
  referenceAfterMethodChange,
  type RecordPaymentMethod,
  type RecordPaymentPayload,
} from "./_lib/payment-method";
import { useBalanceAdjustmentPreview } from "./_hooks/use-balance-adjustment-preview";
import { useExtensionPreview } from "./_hooks/use-extension-preview";
import { ReportPreview } from "@/app/(app)/reports/_components/report-preview";
import type { ReportDocument } from "@/app/(app)/reports/_lib/types";
import {
  canConfirmExtension,
  collectNowRows,
  extensionCycleUnit,
  extensionCyclesLabel,
  extensionCyclesSentence,
  extensionMoveDescription,
  freshInterestLabel,
} from "./_lib/extension-preview";
import { checkPaymentAmount } from "@/app/(app)/payments/_lib/payment-amount";
import { previewExcessCells, previewExcessTiles } from "@/app/(app)/payments/_lib/payment-preview";
import { loanHasBuildUp } from "@/app/(app)/payments/_lib/active-loans";
import { previewRefusalMessage, recordPaymentErrorMessage } from "./_lib/payment-errors";
import {
  dueNowHasOpenPeriod,
  dueNowIsRange,
  dueNowOnDate,
  dueNowPeriodLabel,
  dueNowTiles,
  previewIsCurrent,
  previewRequestKey,
  readAmountDueNow,
  shouldPromptExtend,
} from "@/lib/payment-figures";
import { BalanceAdjustmentPreviewBox } from "./_components/balance-adjustment-preview";
import { balanceAdjustmentNewValues, targetPrincipalInput } from "./_lib/balance-adjustment";
import { useReleaseInsurancePreview } from "./_hooks/use-release-insurance-preview";
import { useReleaseConfirm } from "./_hooks/use-release-confirm";
import {
  INSURANCE_PREMIUM_INITIAL,
  type InsurancePremiumValue,
} from "./_components/insurance-premium.types";
import { AutoPayToggleDialog } from "@/components/auto-pay-toggle-dialog";
import type { LoanDeductionsPreview, LoanSchedule, LoanSummary } from "@/types/loan";
import type { ExtensionInterestOption, LoanAdjustment, LoanAdjustmentType, Repayment } from "@/types";
import { isApprovalChainHidden, loanShouldHaveAChain, type LoanApprovalStep } from "@/types";
import { useLoanApproval } from "@/hooks/use-loan-approval";
import { usePermission } from "@/hooks/use-permission";
import { useCashReferencePreview } from "@/hooks/use-cash-reference-preview";
import { CASH_REFERENCE_PLACEHOLDER, paymentCashAutoReference } from "@/lib/cash-reference";
import {
  LOAN_ADJUSTMENT_APPLY_GATE,
  LOAN_ADJUSTMENT_CREATE_GATE,
  LOAN_ADJUSTMENT_DECIDE_GATE,
  LOAN_EXTEND_GATE,
  recordPaymentGate,
} from "@/lib/lending-write-gates";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from "@/components/ui/collapsible";
import { CollapsibleCard } from "@/components/common/collapsible-card";
import { PageFill, PageLoader, ScrollBox } from "@/components/common/page-fill";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  ArrowLeft,
  Clock,
  FileText,
  UserCheck,
  Ban,
  CircleSlash,
  Send,
  Unlock,
  Lock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  CalendarIcon,
  CalendarPlus,
  Plus,
  PhilippinePeso,
  ChevronDown,
  ChevronUp,
  Pencil,
  AlertTriangle,
  ReceiptText,
  CreditCard,
  Loader2,
  BookOpen,
  Zap,
  RefreshCw,
  Info,
  Undo2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { currencyOrDash } from "@/lib/report-format";
import { penaltyMonthsNote } from "@/lib/penalty-months";
import { PenaltyMonthsNote } from "@/components/common/penalty-months-note";
import { RecoveryPaymentNote } from "@/components/common/recovery-payment-note";
import { canRecordPaymentOn } from "@/lib/recovery-payment";
import {
  formatCurrency,
  formatCurrencyExact,
  formatDate,
  formatDateISO,
  formatDateObj,
  formatDateTime,
  todayDate,
  todayISO,
} from "@/lib/format";
import {
  LOAN_STATUS_COLORS,
  LOAN_STATUS_LABELS,
  loanStatusLabel,
  PAYMENT_FREQUENCY_LABELS,
  ADJUSTMENT_TYPE_LABELS,
  ADJUSTMENT_STATUS_LABELS,
  isEverReleasedLoanStatus,
} from "@/constants";
import { loanDisplayStatus } from "@/constants/loan-status";
import { useDialogOpening } from "@/hooks/use-dialog-opening";
import type { Loan } from "@/types/loan";
import { rateWithPeriod, readTermUnit, stepsByCalendarMonth } from "@/lib/loan-terms";

// ── Status Colors ──
//
// Loan status colours are NOT here: they live once, in LOAN_STATUS_COLORS
// (`@/constants`), keyed off `LoanStatus`. This file used to keep its own copy
// and it had already drifted — it was missing `ongoing`, so a released loan on
// a schedule drew an unstyled badge on the one screen you open to check it.
// Adjustment statuses below are a different vocabulary and stay local.

const adjustmentStatusColors: Record<string, string> = {
  pending: "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-800",
  approved: "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-800",
  rejected: "bg-red-100 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-400 dark:border-red-800",
  applied: "bg-green-100 text-green-700 border-green-200 dark:bg-green-500/15 dark:text-green-400 dark:border-green-800",
  cancelled: "bg-muted text-muted-foreground border-border",
};

// ── Multi-Step Approval Chain ──
// Implements the LOAN RELEASE FLOWCHART. The chain is materialised and owned by
// the SERVER (`GET /loans/{loan}/approval-steps`, read here through
// `useLoanApproval`); this page renders it and offers the one action the server
// says the signed-in user may take. It used to live in `localStorage`, which
// meant approvals never crossed devices, "clear site data" erased who had
// signed off, and none of it reached the audit log.
//
// There is deliberately NO client-side derivation of the chain from
// `loans.status` any more, and no migration of the old browser copy. The
// derivation that used to live here (`deriveStepsFromLoanStatus`) WAS the
// drift: it had no branch for `void`, `current` or `past_due`, so all three
// fell through to a draft-like chain and a live, past-due loan rendered with
// the Loan Processor still pending. The server re-derives the chain from the
// authoritative `loans.status` when `loanService.submit()` seeds it. Where the
// server has no answer the card says so — an invented chain is a claim about
// who approved a loan that nobody can verify.
//
// On any "Approved? = No" the loan is sent back for revision (the chain does
// NOT support terminal rejection — "Void Loan" is the escape hatch for drafts).

// The advisory "can act" check, `canUserActOnStep`, lives in
// `_lib/approval-forward.ts`: a step forwarded to a named user is theirs.

// ── Borrower's Active Loans Component ──

const VISIBLE_LOAN_COUNT = 3;

/** The Record Payment allocation grid's columns on wider screens, by its cell count. */
const PAYMENT_PREVIEW_GRID_COLUMNS: Record<number, string> = {
  4: "sm:grid-cols-4",
  5: "sm:grid-cols-5",
  6: "sm:grid-cols-6",
};

function BorrowerActiveLoans({ loans, loading, truncated = false, approvalSteps, approvalRounds, loanStatus, loan }: { loans: Loan[]; loading: boolean; truncated?: boolean; approvalSteps: LoanApprovalStep[]; approvalRounds: LoanApprovalRound[]; loanStatus: string; loan?: Loan }) {
  const [expanded, setExpanded] = useState(false);
  const [activeLoansOpen, setActiveLoansOpen] = useState(true);
  const visibleLoans = expanded ? loans : loans.slice(0, VISIBLE_LOAN_COUNT);
  const hasMore = loans.length > VISIBLE_LOAN_COUNT;

  // Every round's sign-offs and send-backs, newest first.
  const completedSteps = approvalRemarksHistory(approvalRounds, approvalSteps);
  const showsRounds = approvalRounds.length > 0;

  // Show the remarks section when the server's chain has signoffs to show, OR
  // when the loan carries top-level approval/rejection remarks. `rejected` and
  // `void` both end the chain, so neither shows per-step history.
  const hasServerRemarks = !!(loan?.approval_remarks || loan?.rejection_remarks);
  const showRemarks =
    (approvalSteps.length > 0 && !isApprovalChainHidden(loanStatus)) || hasServerRemarks;

  return (
    <Collapsible open={activeLoansOpen} onOpenChange={setActiveLoansOpen}>
      <Card>
        <CardHeader className="cursor-pointer select-none hover:bg-muted/30 transition-colors">
          <CollapsibleTrigger className="w-full text-left group/trigger">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <FileText className="h-4 w-4 text-muted-foreground" />
              Member&rsquo;s Active Loans
              <Badge variant="outline" className="text-xs font-normal">
                {loading
                  ? "Loading..."
                  : `${truncated ? "at least " : ""}${loans.length} loan${loans.length !== 1 ? "s" : ""}`}
              </Badge>
              <ChevronDown className="ml-auto h-4 w-4 text-muted-foreground transition-transform group-aria-expanded/trigger:rotate-180 shrink-0" />
            </CardTitle>
          </CollapsibleTrigger>
        </CardHeader>
        <CollapsibleContent>
          <CardContent className="space-y-3">
        {/* An incomplete list of someone's debts must never read as an absence
            of debt. Rendered above the rows (and above the empty state) so it is
            impossible to approve off this card without seeing it. */}
        {!loading && truncated && (
          <div
            role="status"
            className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200"
          >
            <span className="font-medium">This list may be incomplete.</span>{" "}
            We couldn&rsquo;t confirm all of this member&rsquo;s existing loans.
            Check their profile before approving.
          </div>
        )}
        {loading ? (
          <p className="text-sm text-muted-foreground py-4 text-center">Loading...</p>
        ) : loans.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            {truncated
              ? "No other active loans were returned — see the notice above."
              : "No other active loans for this member."}
          </p>
        ) : (
          <>
            {visibleLoans.map((bl) => {
              const releaseDate = bl.released_at ?? bl.start_date ?? bl.release_date;
              return (
                <div
                  key={bl.id}
                  className="rounded-lg border p-3 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium">
                      {bl.loan_product?.name ?? bl.loan_product_name ?? "—"}
                    </span>
                    <Badge
                      variant="outline"
                      className={cn(
                        "text-[10px] px-1.5 py-0 h-4",
                        loanDisplayStatus(bl) === "past_due"
                          ? "bg-red-500/10 text-red-700 border-red-500/30"
                          : bl.status === "released" || bl.status === "ongoing"
                            ? "bg-green-500/10 text-green-700 border-green-500/30"
                            : bl.status === "approved"
                              ? "bg-blue-500/10 text-blue-700 border-blue-500/30"
                              : "bg-amber-500/10 text-amber-700 border-amber-500/30"
                      )}
                    >
                      {loanStatusLabel(loanDisplayStatus(bl), bl.current_approver, bl.current_status_label)}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <p className="text-[10px] text-muted-foreground">Loan Amount</p>
                      <p className="text-xs font-medium tabular-nums">
                        {formatCurrency(bl.principal_amount)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground">Outstanding Balance</p>
                      <p className="text-xs font-medium tabular-nums">
                        {currencyOrDash(totalOutstanding(null, bl))}
                      </p>
                    </div>
                  </div>
                  {releaseDate && (
                    <p className="text-[10px] text-muted-foreground">
                      Released: {formatDate(releaseDate)}
                    </p>
                  )}
                </div>
              );
            })}
            {hasMore && (
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="w-full flex items-center justify-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors py-1"
              >
                {expanded ? (
                  <>
                    Show less <ChevronUp className="h-3.5 w-3.5" />
                  </>
                ) : (
                  <>
                    Show {loans.length - VISIBLE_LOAN_COUNT} more <ChevronDown className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            )}
          </>
        )}

        {/* Previous Approval Remarks */}
        {showRemarks && (
          <>
            <Separator />
            <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">Previous Approval Remarks</p>
            {completedSteps.length === 0 ? (
              <p className="text-sm text-muted-foreground py-2 text-center">
                No approval actions recorded yet.
              </p>
            ) : (
              <div className="space-y-3">
                {completedSteps.map((step) => (
                  <div
                    key={step.key}
                    className={cn(
                      "rounded-lg border p-3",
                      step.outcome === "approved"
                        ? "border-green-200 bg-green-50/50 dark:border-green-800/40 dark:bg-green-900/10"
                        : "border-red-200 bg-red-50/50 dark:border-red-800/40 dark:bg-red-900/10"
                    )}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <div
                        className={cn(
                          "h-6 w-6 rounded-full flex items-center justify-center text-white text-[10px]",
                          step.outcome === "approved" ? "bg-green-600" : "bg-red-500"
                        )}
                      >
                        {step.outcome === "approved" ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5" />
                        )}
                      </div>
                      <span className="text-xs font-semibold">{step.name}</span>
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px] px-1.5 py-0 h-4",
                          step.outcome === "approved"
                            ? "bg-green-500/10 text-green-700 border-green-500/30"
                            : "bg-red-500/10 text-red-700 border-red-500/30"
                        )}
                      >
                        {step.outcome === "approved" ? "Approved" : "Sent back"}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {showsRounds && <>Round {step.round} · </>}
                      {step.actedBy ?? "—"} · {step.actedAt ? formatDateTime(step.actedAt) : "—"}
                    </p>
                    {step.remarks ? (
                      <p className="text-xs italic mt-1 pl-2 border-l-2 border-muted-foreground/30">
                        &ldquo;{step.remarks}&rdquo;
                      </p>
                    ) : (
                      <p className="text-xs text-muted-foreground/60 mt-1 italic">
                        No remarks provided
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* Server-side approval/rejection remarks (visible to all officers) */}
        {hasServerRemarks && completedSteps.length === 0 && (
          <>
            <Separator />
            <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">Approval Remarks</p>
            {loan?.approval_remarks && (
              <div className="rounded-lg border border-green-200 bg-green-50/50 dark:border-green-800/40 dark:bg-green-900/10 p-3">
                <div className="flex items-center gap-2 mb-1">
                  <div className="h-6 w-6 rounded-full flex items-center justify-center text-white text-[10px] bg-green-600">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  </div>
                  <span className="text-xs font-semibold">
                    {loan.approved_by_user?.full_name ?? loan.approved_by_user?.name ?? loan.approved_by ?? "Approver"}
                  </span>
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 bg-green-500/10 text-green-700 border-green-500/30">
                    Approved
                  </Badge>
                </div>
                {loan.approved_at && (
                  <p className="text-xs text-muted-foreground">{formatDateTime(loan.approved_at)}</p>
                )}
                <p className="text-xs italic mt-1 pl-2 border-l-2 border-muted-foreground/30">
                  &ldquo;{loan.approval_remarks}&rdquo;
                </p>
              </div>
            )}
            {loan?.rejection_remarks && (
              <div className="rounded-lg border border-red-200 bg-red-50/50 dark:border-red-800/40 dark:bg-red-900/10 p-3">
                <div className="flex items-center gap-2 mb-1">
                  <div className="h-6 w-6 rounded-full flex items-center justify-center text-white text-[10px] bg-red-500">
                    <XCircle className="h-3.5 w-3.5" />
                  </div>
                  <span className="text-xs font-semibold">
                    {loan.rejected_by ?? "Reviewer"}
                  </span>
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 bg-red-500/10 text-red-700 border-red-500/30">
                    Rejected
                  </Badge>
                </div>
                {loan.rejected_at && (
                  <p className="text-xs text-muted-foreground">{formatDateTime(loan.rejected_at)}</p>
                )}
                <p className="text-xs italic mt-1 pl-2 border-l-2 border-muted-foreground/30">
                  &ldquo;{loan.rejection_remarks}&rdquo;
                </p>
              </div>
            )}
          </>
        )}
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}

// ── Workflow History Component ──

const WORKFLOW_ICONS: Record<WorkflowEventKey, React.ReactNode> = {
  created: <FileText className="h-4 w-4 text-gray-500" />,
  submitted: <Send className="h-4 w-4 text-amber-600" />,
  approved: <UserCheck className="h-4 w-4 text-blue-600" />,
  rejected: <Ban className="h-4 w-4 text-red-600" />,
  released: <Unlock className="h-4 w-4 text-cyan-600" />,
  registered: <FileText className="h-4 w-4 text-cyan-600" />,
  sent_back: <Undo2 className="h-4 w-4 text-red-600" />,
  cancelled: <CircleSlash className="h-4 w-4 text-muted-foreground" />,
};

function WorkflowHistory({
  loan,
  rounds,
  steps,
}: {
  loan: Loan;
  rounds: LoanApprovalRound[];
  steps: ChainStep[];
}) {
  // The loan's own milestones, with every round's sign-offs, send-back and
  // re-submission from the chain (the loan keeps only its latest approval).
  const events = withChainEvents(workflowEvents(loan), chainEvents(rounds, steps), loan.created_at);

  return (
    <div className="space-y-4">
      {events.map((event, i) => (
        <div key={`${event.key}-${i}`} className="flex items-start gap-3">
          <div className="mt-0.5">{WORKFLOW_ICONS[event.key]}</div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium">{event.label}</p>
            <p className="text-xs text-muted-foreground">
              {event.date ? formatDateTime(event.date) : "—"}
            </p>
            {event.detail && (
              <p className="mt-1 text-sm text-muted-foreground italic">
                &ldquo;{event.detail}&rdquo;
              </p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Main Page ──

function LoanNotFound() {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-4">
      <AlertCircle className="h-12 w-12 text-muted-foreground" />
      <h2 className="text-xl font-semibold">Loan Not Found</h2>
      <p className="text-muted-foreground">
        The loan application you&apos;re looking for does not exist.
      </p>
      <Link href="/loans">
        <Button variant="outline">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Loans
        </Button>
      </Link>
    </div>
  );
}

/**
 * The loan read failed for a reason that says nothing about the loan — a rate
 * limit, a server error, a dropped connection. Only a 404 is "not found".
 */
function LoanLoadFailed({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center justify-center py-20 gap-4 text-center">
      <AlertCircle className="h-12 w-12 text-muted-foreground" />
      <h2 className="text-xl font-semibold">We couldn&apos;t load this loan</h2>
      <p className="text-muted-foreground max-w-md">{message}</p>
      <div className="flex flex-col-reverse gap-2 sm:flex-row">
        <Button variant="ghost" nativeButton={false} render={<Link href="/loans" />}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Loans
        </Button>
        <Button variant="outline" onClick={onRetry}>
          <RefreshCw className="mr-2 h-4 w-4" />
          Retry
        </Button>
      </div>
    </div>
  );
}

export default function LoanDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  // Anything can follow `/loans/` in a hand-edited URL. Only plain digits name
  // a loan — `Number()` alone reads `1e3` as 1000, `0x10` as 16 and ` 12 ` as
  // 12 — so anything else is "not found" without asking the API. Decided here,
  // before the page's own hooks, so such a URL makes no request at all.
  if (!(typeof id === "string" && /^\d+$/.test(id) && Number(id) > 0)) {
    return <LoanNotFound />;
  }
  return (
    <RouteGuard permission="loans:view" pageName="Loan Details">
      <LoanDetail loanId={Number(id)} />
    </RouteGuard>
  );
}

function LoanDetail({ loanId }: { loanId: number }) {
  const router = useRouter();
  const penaltyConfigs = useFeature("penalty_configs");

  const [loan, setLoan] = useState<Loan | undefined>();
  const [loading, setLoading] = useState(true);
  // Why the loan could not be read, when it could not: `not_found` (a 404) is
  // the only answer that means the loan does not exist.
  const [loadFailure, setLoadFailure] = useState<{
    kind: ReturnType<typeof loanLoadFailure>;
    message: string;
  } | null>(null);
  // Bumped by the failed-load Retry, which re-runs the load effect below.
  const [loanReloadCount, setLoanReloadCount] = useState(0);
  const [actionLoading, setActionLoading] = useState(false);
  // The confirm before voiding a registered existing loan.
  const [registeredVoidOpen, setRegisteredVoidOpen] = useState(false);
  // The persisted schedule, for released loans. Null until the server has
  // answered; `scheduleFailed` says whether it could not be asked. An empty list
  // is an answer: the loan has no instalments.
  const [apiSchedule, setApiSchedule] = useState<LoanSchedule[] | null>(null);
  const [scheduleFailed, setScheduleFailed] = useState(false);

  // Server-side balance summary (for released loans). Populated via
  // loanService.summary — gives authoritative outstanding/overdue figures
  // that supersede client-side calculations when present.
  const [loanSummary, setLoanSummary] = useState<LoanSummary | null>(null);

  // Server-computed amortization preview (for pre-release loans). Populated
  // via loanService.amortizationPreview — lets approvers see the same schedule
  // the server will persist on release. Null and `previewFailed` as above.
  const [previewSchedule, setPreviewSchedule] = useState<LoanSchedule[] | null>(null);
  const [previewTotals, setPreviewTotals] = useState<ScheduleTotals>(NO_SCHEDULE_TOTALS);
  const [previewFailed, setPreviewFailed] = useState(false);
  // Bumped by the schedule card's Retry, which re-runs the effects that read it.
  const [scheduleReloadCount, setScheduleReloadCount] = useState(0);

  // Statement of Account dialog state
  const [soaOpen, setSoaOpen] = useState(false);
  const [soaLoading, setSoaLoading] = useState(false);
  const [soaDoc, setSoaDoc] = useState<ReportDocument | null>(null);
  const [scheduleOpen, setScheduleOpen] = useState(true);
  // Kept here, so collapsing the card and opening it again keeps the open tab.
  const [scheduleTab, setScheduleTab] = useState("schedule");
  const [approvalStepsOpen, setApprovalStepsOpen] = useState(true);
  const [memberCoMakerOpen, setMemberCoMakerOpen] = useState(true);
  const [workflowHistoryOpen, setWorkflowHistoryOpen] = useState(true);

  // Repayments state
  const [repayments, setRepayments] = useState<Repayment[]>([]);
  const [repaymentsLoading, setRepaymentsLoading] = useState(false);
  // Set only when the repayment drain gave up with pages outstanding: the
  // Ledger rows of the payments it missed show no receipt number or Void.
  // Null means complete.
  const [repaymentsShortfall, setRepaymentsShortfall] = useState<RepaymentListShortfall | null>(null);
  // The Ledger as the server sends it (GET /loans/{id}/ledger): every row and
  // running balance. Null until it has answered; `ledgerFailed` says whether
  // it could not be read.
  const [ledger, setLedger] = useState<LedgerView | null>(null);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [ledgerFailed, setLedgerFailed] = useState(false);
  // Bumped after an action that posts to the share-capital ledger (a payment
  // credits any SCB build-up, a void reverses it) so the Share Capital card
  // re-reads its balance. No other action writes to that ledger.
  const [shareCapitalVersion, setShareCapitalVersion] = useState(0);
  const [recordPaymentOpen, setRecordPaymentOpen] = useState(false);
  const [paymentDate, setPaymentDate] = useState<Date>(todayDate);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentRemarks, setPaymentRemarks] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<RecordPaymentMethod>(DEFAULT_PAYMENT_METHOD);
  const [paymentReference, setPaymentReference] = useState("");
  // Every opening starts at Cash with no reference: what was left after Cancel
  // must not post on a later payment under the wrong method.
  if (useDialogOpening(recordPaymentOpen, loanId)) {
    setPaymentMethod(DEFAULT_PAYMENT_METHOD);
    setPaymentReference("");
  }
  const [paymentDatePickerOpen, setPaymentDatePickerOpen] = useState(false);
  // The server's words on the payment date (an imported loan's counted days),
  // for the day it refused, shown under the field.
  const [paymentDateServerError, setPaymentDateServerError] = useState<{ day: string; message: string } | null>(null);
  const [paymentPreview, setPaymentPreview] = useState<RepaymentPreview | null>(null);
  // The amount and date `paymentPreview` answers (previewRequestKey).
  const [paymentPreviewKey, setPaymentPreviewKey] = useState<string | null>(null);
  // The amount and date whose preview request failed, and a round that asks
  // again after the cashier is told so.
  const [paymentPreviewFailedKey, setPaymentPreviewFailedKey] = useState<string | null>(null);
  const [paymentPreviewRound, setPaymentPreviewRound] = useState(0);
  // The server's reason for refusing the preview of an amount and date (a
  // 422, e.g. a date before release), for those inputs only.
  const [paymentPreviewRefusal, setPaymentPreviewRefusal] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const [paymentPreviewLoading, setPaymentPreviewLoading] = useState(false);
  const [paymentMode, setPaymentMode] = useState<"regular" | "advance">("regular");
  const [advancePeriods, setAdvancePeriods] = useState<number>(1);
  const [autoPayConfirmOpen, setAutoPayConfirmOpen] = useState(false);
  const [autoPayProcessing, setAutoPayProcessing] = useState(false);

  // Loan Extension state (Upon Maturity loans)
  const [extendOpen, setExtendOpen] = useState(false);
  const [extendRemarks, setExtendRemarks] = useState("");
  const [partialExtendOpen, setPartialExtendOpen] = useState(false);
  const [pendingPayment, setPendingPayment] = useState<RecordPaymentPayload | null>(null);
  // What to do with interest already outstanding when the loan extends.
  // Defaults to "pay", which is how extension behaved before the choice
  // existed. The API performs the collection itself, so there is no longer a
  // client-side payment step to guard against repeating.
  const [extendInterestOption, setExtendInterestOption] = useState<ExtensionInterestOption>("pay");
  // Bumped on every open, so a reopened dialog asks the server again rather
  // than showing the figures from before the last extension.
  const [extendPreviewRound, setExtendPreviewRound] = useState(0);
  // How "pay" collects what the extension takes, and its reference. Every
  // opening starts at Cash with no reference, as Record Payment does.
  const [extendMethod, setExtendMethod] = useState<RecordPaymentMethod>(DEFAULT_PAYMENT_METHOD);
  const [extendReference, setExtendReference] = useState("");
  if (useDialogOpening(extendOpen, loanId)) {
    setExtendMethod(DEFAULT_PAYMENT_METHOD);
    setExtendReference("");
  }

  // Loan Adjustments state
  const [adjustments, setAdjustments] = useState<LoanAdjustment[]>([]);
  const [adjustmentsLoading, setAdjustmentsLoading] = useState(false);
  // The pending adjustment and the decision its dialog asks for, and the
  // payment the Void dialog asks about. Each stays set once its dialog
  // closes, so the dialog keeps its words while it animates out.
  const [adjustmentDecision, setAdjustmentDecision] = useState<{
    adjustment: LoanAdjustment;
    action: "approve" | "reject";
  } | null>(null);
  const [adjustmentDecisionOpen, setAdjustmentDecisionOpen] = useState(false);
  // The approved adjustment the Cancel dialog asks about.
  const [adjustmentToCancel, setAdjustmentToCancel] = useState<LoanAdjustment | null>(null);
  const [cancelAdjustmentOpen, setCancelAdjustmentOpen] = useState(false);
  const [voidTarget, setVoidTarget] = useState<number | null>(null);
  const [voidOpen, setVoidOpen] = useState(false);
  const [createAdjustmentOpen, setCreateAdjustmentOpen] = useState(false);
  const [adjType, setAdjType] = useState<LoanAdjustmentType>("balance_adjustment");
  const [adjDescription, setAdjDescription] = useState("");
  const [adjRemarks, setAdjRemarks] = useState("");
  // User-friendly adjustment fields
  const [adjTargetPrincipal, setAdjTargetPrincipal] = useState("");
  const [adjAdditionalMonths, setAdjAdditionalMonths] = useState("");
  // The server's figures for the target principal typed now, while the
  // balance adjustment form is open.
  const adjTarget =
    createAdjustmentOpen && adjType === "balance_adjustment"
      ? targetPrincipalInput(adjTargetPrincipal)
      : null;
  const adjPreview = useBalanceAdjustmentPreview(loanId, adjTarget);
  // The server's figures for the extension the open Extend dialog describes.
  const extendPreview = useExtensionPreview(
    extendOpen ? { loanId, option: extendInterestOption, round: extendPreviewRound } : null,
  );


  // Account Officer state
  const [aoEditing, setAoEditing] = useState(false);
  const [aoSaving, setAoSaving] = useState(false);

  // Fetch loan on mount, and again on Retry. `loading` is already true when
  // this runs (initially, or set by `reloadLoan`), so state is only set once
  // the request settles.
  useEffect(() => {
    let cancelled = false;
    loadLoan(loanId, null)
      .then((loaded) => {
        if (!cancelled) setLoan(loaded);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadFailure({
          kind: loanLoadFailure(err),
          message: getErrorMessage(err, "Please try again in a moment."),
        });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [loanId, loanReloadCount]);

  const reloadLoan = () => {
    setLoading(true);
    setLoadFailure(null);
    setLoanReloadCount((n) => n + 1);
  };

  // `loans:update` edits a loan application and assigns its account officer.
  // The officer is saved through `PATCH /loans/{id}/account-officer`, which
  // needs it, and the picker's `GET /staff` accepts that same permission. It
  // used to require `users:view` as well, which only admins hold, so loan
  // officers never saw the control.
  const canUpdateLoan = usePermission().can("loans:update");
  // Roles read by their display name on the approval panel, never their key.
  const roleLabel = useRoleLabels();
  // Menu Visibility: the credit scoring card, the reminders card and Auto-Pay
  // go while their menus are hidden (their API answers 404 then).
  const { isHidden } = useMenuVisibility();
  const parts = loanPageParts(isHidden);
  const canToggleAutoPay = usePermission().can("auto_pay:toggle") && parts.autoPay;
  const { can } = usePermission();

  // Save AO assignment. This goes through its own endpoint, not `update`: PUT
  // /loans/{id} refuses every loan past for_review. The page shows what the
  // server saved, not what was picked.
  const handleSaveAO = useCallback(async (userId: number) => {
    if (!loan) return;
    setAoSaving(true);
    try {
      const saved = await loanService.assignAccountOfficer(loan.id, userId);
      setLoan((prev) => prev ? { ...prev, account_officer_id: saved.account_officer_id, account_officer: saved.account_officer } : prev);
      toast.success("Account officer updated");
      setAoEditing(false);
    } catch (err) {
      notifyError(err, "We couldn't update the account officer. Please try again.");
    } finally {
      setAoSaving(false);
    }
  }, [loan]);

  // Fetch schedule for released+ loans. A failed or unreadable answer is
  // recorded as such: nothing stands in for the server's rows.
  const fetchSchedule = useCallback(async (id: number) => {
    try {
      const read = readScheduleRows(await loanService.schedule(id), id);
      setApiSchedule(read?.schedule ?? null);
      setScheduleFailed(read === null);
    } catch {
      setApiSchedule(null);
      setScheduleFailed(true);
    }
  }, []);

  // Fetch server-side balance summary for released+ loans
  const fetchLoanSummary = useCallback(async (id: number) => {
    try {
      const res = await loanService.summary(id);
      const payload = (res && typeof res === "object" && "data" in (res as Record<string, unknown>)
        ? (res as { data: unknown }).data
        : res) as LoanSummary | null;
      setLoanSummary(payload ?? null);
    } catch {
      setLoanSummary(null);
    }
  }, []);

  // Fetch server-computed amortization preview for draft/for_review loans.
  // Its rows carry the same `*_due` fields as the persisted schedule.
  const fetchAmortizationPreview = useCallback(async (id: number) => {
    try {
      const read = readPreviewResponse(await loanService.amortizationPreview(id), id);
      setPreviewSchedule(read?.schedule ?? null);
      setPreviewTotals(read?.totals ?? NO_SCHEDULE_TOTALS);
      setPreviewFailed(read === null);
    } catch {
      setPreviewSchedule(null);
      setPreviewTotals(NO_SCHEDULE_TOTALS);
      setPreviewFailed(true);
    }
  }, []);

  // The loaded loan's id and status as plain values. The fetch effects below
  // read only these, so they re-run when one of them changes, not every time a
  // refetch or an action hands back a new `loan` object. `loadedLoanId` stays
  // undefined until the loan arrives, unlike the route's `loanId`.
  const loadedLoanId = loan?.id;
  const loanStatus = loan?.status;
  // Statuses for which the backend has schedule / repayment / adjustment data:
  // every loan that was released, whatever became of it since.
  const hasServerLoanData = isEverReleasedLoanStatus(loanStatus);

  // Released-loan data is read when the loan is first known to have it: on
  // first load, and when a release moves it into that set. These effects key
  // on the flag, not the status, because every status change INSIDE the set
  // (a payment settling a past_due loan, a void, an extension, an applied
  // adjustment) comes from an action that re-reads what it changed itself;
  // keyed on the status, each of those re-read everything a second time.
  useEffect(() => {
    if (loadedLoanId !== undefined && hasServerLoanData) {
      fetchSchedule(loadedLoanId);
      fetchLoanSummary(loadedLoanId);
    }
  }, [loadedLoanId, hasServerLoanData, fetchSchedule, fetchLoanSummary, scheduleReloadCount]);

  // Pre-release preview (draft / for_review / approved)
  useEffect(() => {
    if (loadedLoanId !== undefined && loanStatus && ["draft", "for_review", "approved"].includes(loanStatus)) {
      fetchAmortizationPreview(loadedLoanId);
    }
  }, [loadedLoanId, loanStatus, fetchAmortizationPreview, scheduleReloadCount]);

  // Where this loan's schedule comes from: the persisted schedule once it is
  // released, the server's preview before that, nowhere for a rejected or void
  // loan. `scheduleRows` is that source's answer, null until there is one.
  const scheduleSource: "persisted" | "preview" | null = hasServerLoanData
    ? "persisted"
    : loanStatus && ["draft", "for_review", "approved"].includes(loanStatus)
      ? "preview"
      : null;
  const scheduleRows =
    scheduleSource === "persisted" ? apiSchedule : scheduleSource === "preview" ? previewSchedule : null;
  const scheduleLoad: ScheduleLoad =
    scheduleRows !== null
      ? "loaded"
      : (scheduleSource === "persisted" ? scheduleFailed : previewFailed)
        ? "failed"
        : "loading";

  // Retry from the schedule card: back to loading, then the effects above read
  // the schedule (and the summary beside it) again.
  const retrySchedule = () => {
    setScheduleFailed(false);
    setPreviewFailed(false);
    setScheduleReloadCount((n) => n + 1);
  };

  // Payments need `payments:view` and adjustments `loan_adjustments:view`,
  // neither of which viewing a loan implies (the approval-chain roles hold only
  // `loans:view`). Without one, that history is not asked for and stays empty.
  const canViewPayments = usePermission().can("payments:view");
  const canViewAdjustments = usePermission().can("loan_adjustments:view");

  // Fetch repayments for released+ loans. Each list row is the full
  // RepaymentResource — the same payload `GET /repayments/{id}` returns — and
  // the ledger's breakdown fields (principal_paid, interest_paid, penalty_paid)
  // are read off its `*_amount` aliases by withBreakdown(). This used to ask for
  // every row's detail on the belief that the list omitted the breakdown; it
  // never did, and each of those requests returned the row it started from.
  const fetchRepayments = useCallback(async (id: number) => {
    if (!canViewPayments) return;
    try {
      setRepaymentsLoading(true);
      // Drained across pages. This was `repaymentService.list(id)` — the
      // endpoint's default page of 15, and the OLDEST 15, since the list is
      // oldest-first — so from a loan's sixteenth payment on the ledger lost
      // its newest payments and every running balance after them. A loan with
      // N payments now costs ceil(N / 100) requests, and nothing per row.
      const { rows, shortfall } = toLoanRepayments(
        await repaymentService.listAllForLoan(id),
      );
      setRepayments(rows);
      setRepaymentsShortfall(shortfall);
    } catch {
      // silently fail
    } finally {
      setRepaymentsLoading(false);
    }
  }, [canViewPayments]);

  // A registered existing loan's payments from before Lendy, listed beside the
  // receipts by GET /loans/{id}/repayments. Its history is locked once
  // registered, so it is read once per loan.
  const [historicalPayments, setHistoricalPayments] = useState<HistoricalPaymentView[]>([]);
  const [historicalFailed, setHistoricalFailed] = useState(false);
  const readsHistory = canViewPayments && loan?.registration_source === "existing_loan";
  useEffect(() => {
    if (!readsHistory) return;
    let cancelled = false;
    repaymentService.historicalPayments(loanId).then(
      (raw) => {
        if (cancelled) return;
        setHistoricalPayments(readHistoricalPayments(raw));
        setHistoricalFailed(false);
      },
      () => !cancelled && setHistoricalFailed(true),
    );
    return () => {
      cancelled = true;
    };
  }, [loanId, readsHistory]);

  // Fetch the Ledger for released+ loans. A failed or unreadable answer is
  // shown as such, with a Retry: nothing stands in for the server's rows.
  const fetchLedger = useCallback(async (id: number) => {
    try {
      setLedgerLoading(true);
      const read = readLoanLedger(await loanService.ledger(id));
      setLedger(read);
      setLedgerFailed(read === null);
    } catch {
      setLedgerFailed(true);
    } finally {
      setLedgerLoading(false);
    }
  }, []);

  // Fetch adjustments for released+ loans
  const fetchAdjustments = useCallback(async (id: number) => {
    if (!canViewAdjustments) return;
    try {
      setAdjustmentsLoading(true);
      const res = await loanAdjustmentService.list(id);
      const list = Array.isArray(res) ? [...res] : [];
      // Newest first — the list endpoint doesn't guarantee an order, so sort by
      // created_at desc for a readable history (latest extension/adjustment on top).
      list.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      setAdjustments(list);
    } catch {
      // silently fail
    } finally {
      setAdjustmentsLoading(false);
    }
  }, [canViewAdjustments]);

  useEffect(() => {
    if (loadedLoanId !== undefined && hasServerLoanData) {
      fetchRepayments(loadedLoanId);
      fetchAdjustments(loadedLoanId);
      fetchLedger(loadedLoanId);
    }
  }, [loadedLoanId, hasServerLoanData, fetchRepayments, fetchAdjustments, fetchLedger]);

  // Dialog state
  const [releaseOpen, setReleaseOpen] = useState(false);
  // "Send back for approval" on an approved restructure: its reason, cleared
  // each time the dialog opens.
  const [sendBackApprovedOpen, setSendBackApprovedOpen] = useState(false);
  const [sendBackReason, setSendBackReason] = useState("");
  const [sendBackApprovedLoading, setSendBackApprovedLoading] = useState(false);
  if (useDialogOpening(sendBackApprovedOpen, loanId)) setSendBackReason("");
  // How the proceeds are paid out, and its reference. Every opening starts at
  // Cash with no reference, so a later release can't go out under an old one.
  const [releaseMethod, setReleaseMethod] = useState<RecordPaymentMethod>(DEFAULT_PAYMENT_METHOD);
  const [releaseReference, setReleaseReference] = useState("");
  // The release's refusal of the typed insurance percentage (422), shown on
  // that field until it is changed or the dialog opens again.
  const [insurancePctError, setInsurancePctError] = useState<string | null>(null);
  if (useDialogOpening(releaseOpen, loanId)) {
    setReleaseMethod(DEFAULT_PAYMENT_METHOD);
    setReleaseReference("");
    setInsurancePctError(null);
  }
  const [autoPayDialogOpen, setAutoPayDialogOpen] = useState(false);
  const [autoPayIsPostRelease, setAutoPayIsPostRelease] = useState(false);

  const [insurancePremium, setInsurancePremium] = useState<InsurancePremiumValue>(
    INSURANCE_PREMIUM_INITIAL,
  );
  // What the release will withhold and pay out before insurance, read from the
  // server while the loan awaits release, and again each time the Release
  // dialog opens, so it never opens on figures read before. The dialog and, for
  // whoever can release it, the Loan Information card show no deduction, total
  // or net for an approved loan that does not come from here. The endpoint
  // needs `loans:release`, so nothing is asked for without it unless the dialog
  // is opened.
  const canReleaseLoan = usePermission().can("loans:release");
  const { state: releasePreview, reload: reloadReleasePreview } = useReleasePreview(
    loanId,
    loan?.status === "approved" && (canReleaseLoan || releaseOpen),
    releaseOpen,
  );
  // The card before release: the same figures for anyone who can see the loan,
  // labelled as an estimate until it is approved. What the loan records until
  // then leaves out the fees configured in Settings, so it is never shown.
  const cardSource = loan ? cardDeductionsSource(loan.status, canReleaseLoan) : "recorded";
  const { state: deductionsPreview, reload: reloadDeductionsPreview } = useDeductionsPreview(
    loanId,
    loan?.status,
    cardSource === "deductions-preview",
  );
  const cardPreview: PreviewReadState<LoanDeductionsPreview> | null =
    cardSource === "release-preview"
      ? releasePreview
      : cardSource === "deductions-preview"
        ? deductionsPreview
        : null;
  const reloadCardPreview =
    cardSource === "release-preview" ? reloadReleasePreview : reloadDeductionsPreview;
  const cardEstimated = cardFiguresAreEstimated(
    cardSource,
    cardPreview?.status === "loaded" ? cardPreview.preview : null,
  );
  // The same preview with the insurance typed in the Release dialog: the
  // premium, what is left to collect, and the deductions and net after it, all
  // the server's. Asked only while the dialog is open and a percentage is set,
  // and never when the deductions already hold the premium: that one is the
  // release's only premium, so nothing is typed or sent for insurance.
  const releaseInsuranceSection = releaseInsuranceMode(releasePreview);
  const releaseInsurance = releaseInsuranceQueryFor(releaseInsuranceSection, insurancePremium);
  const {
    view: insurancePreview,
    premiumAmount: insurancePremiumAmount,
    retry: retryInsurancePreview,
  } = useReleaseInsurancePreview(
    loanId,
    releaseInsurance,
    releaseOpen && loan?.status === "approved",
  );
  // The answer Confirm Release stands on: the release preview with no
  // insurance, else the insurance preview read against the same fees as the
  // fee list on screen. When the two were read against different fees, both
  // are read again, once per mismatch.
  const {
    view: releaseConfirm,
    stuck: releaseFeesStuck,
    reread: rereadRelease,
  } = useReleaseConfirm({
    open: releaseOpen,
    base: releasePreview,
    query: releaseInsurance,
    insurance: insurancePreview,
    reloadBase: reloadReleasePreview,
    retryInsurance: retryInsurancePreview,
    keepPercentageRefusal: setInsurancePctError,
  });

  // Multi-step approval workflow — SERVER-OWNED, read-only here. Acting on a
  // step goes to the API and is followed by a refetch; nothing on this page is
  // the source of truth for who signed off. `approvalUnavailable` means the
  // chain could not be read (404 until the endpoint ships, or a loan whose
  // chain was never seeded) and must be rendered as such, not as "no approvals".
  const {
    steps: approvalSteps,
    rounds: approvalRounds,
    leftOut: approvalLeftOut,
    loading: approvalLoading,
    unavailable: approvalUnavailable,
    refresh: refreshApproval,
  } = useLoanApproval(loan?.id, loan?.status);
  // The Chairman/Chairwoman's "Edit Loan" at their approval step
  // (`loans:edit_in_approval`): the server is asked only for that holder while
  // the loan waits at an approve step, and again when the step changes. It
  // shows only on the server's yes for the step on screen.
  const canEditInApproval = can("loans:edit_in_approval");
  const pendingApprovalStep = approvalSteps.find((s) => s.status === "pending") ?? null;
  const approvalEditState = useApprovalEditState(
    loan?.id,
    asksApprovalEdit({ canEditInApproval, loanStatus: loan?.status, currentStep: pendingApprovalStep }),
    String(pendingApprovalStep?.id ?? ""),
  );
  // "Approve & Forward" asks first, and its confirm sends one approval per
  // step. The dialog keeps the step it was opened for, with its words, and
  // the lock belongs to that step, so the next step the chain shows starts idle.
  const [approveConfirmOpen, setApproveConfirmOpen] = useState(false);
  const [approveTarget, setApproveTarget] = useState<{ stepId: number; text: ApproveConfirmText } | null>(null);
  const approveButtonRef = useRef<HTMLButtonElement>(null);
  const approveLock = useSubmitPhase(String(approveTarget?.stepId ?? ""));
  // Back from that edit (`/loans/{id}#approval`), the page opens at the card
  // once the chain is on screen.
  const approvalCardReady = !approvalLoading && approvalSteps.length > 0;
  useEffect(() => {
    if (!approvalCardReady || window.location.hash !== `#${APPROVAL_CARD_ID}`) return;
    document.getElementById(APPROVAL_CARD_ID)?.scrollIntoView({ block: "start" });
  }, [approvalCardReady]);
  const [stepRemarks, setStepRemarks] = useState("");
  const [stepActionLoading, setStepActionLoading] = useState(false);
  // "Forward to" on Submit for Approval and Approve & Forward, tied to the
  // step it was picked on (a draft is "draft"), so a new step starts at the
  // role default. The server's 422 on the pick is kept the same way.
  const [forwardPick, setForwardPick] = useState<ForwardPick>({
    key: "",
    userId: ANYONE_WITH_THE_ROLE,
  });
  const [forwardError, setForwardError] = useState<{ key: string; message: string } | null>(null);
  // A sign-off the server refused because a step the chain left out by its
  // minimum now applies (422 on `approval`), kept beside that step's actions.
  const [signOffError, setSignOffError] = useState<KeptRefusal | null>(null);
  // The "Forward to" candidates, read once per pending step for this page.
  const [readForwardCandidates] = useState(() => oncePerKey<ForwardCandidates>());
  // Index of the step an approver is sending the loan back to. Defaults to
  // the most recent prior approver, falling back to the Loan Processor. See
  // `sendBackTargets` below for the list of valid choices.
  const [sendBackTargetIndex, setSendBackTargetIndex] = useState<number>(0);

  // Borrower's other active loans — shown during approval so officers can
  // see the borrower's existing obligations before approving.
  const [borrowerLoans, setBorrowerLoans] = useState<Loan[]>([]);
  const [borrowerLoansLoading, setBorrowerLoansLoading] = useState(false);
  // The drain hit its page guard, or the request failed outright. Either way the
  // list below is knowingly incomplete and must say so rather than read as "no
  // other debt" — the approver is making a credit decision on it.
  const [borrowerLoansTruncated, setBorrowerLoansTruncated] = useState(false);
  // Current logged-in user (used to gate approval actions by role)
  // `loans:void` is held only by admin and super_admin. `loan_processor` is
  // precisely who sits on a draft, so an ungated Void button offers that role
  // an action it can never complete — QA measured it: 403, loan unchanged, and
  // a toast saying "please try again" for a permission wall that retrying will
  // never clear. Edit and Submit are gated for the same reason.
  //
  // Called up here with the other hooks, not beside the flag it feeds: this
  // component has early returns below, and a hook after one breaks the order.
  const canVoidLoan = usePermission().can("loans:void");
  // Submitting a restructure application needs only `loans:restructure`.
  const canRestructureLoan = usePermission().can("loans:restructure");
  // The documents card's own defaults offered upload and delete to anyone who
  // can open a loan. Uploading to a loan needs `loans:update` and deleting a
  // document `borrowers:delete` (DocumentController).
  const canDeleteDocuments = usePermission().can("borrowers:delete");

  const currentUser = useAuthStore((s) => s.user);
  const currentUserDisplayName =
    currentUser?.full_name ||
    [currentUser?.first_name, currentUser?.last_name].filter(Boolean).join(" ") ||
    currentUser?.username ||
    "Unknown User";

  // The schedule on screen: the server's rows, persisted or previewed, and
  // nothing else. The browser never builds a schedule of its own for a loan it
  // shows — no rows from the server (a restructured loan whose open periods the
  // release deleted, a request that failed) means no rows here, and the card
  // says which. For an approved loan these are the preview rows, which is what
  // the Release dialog shows: the schedule the release will store.
  //
  // The memo lists the loan FIELDS it reads rather than `loan`, so a refetch
  // that returns the same terms does not recompute it. That only holds while
  // every read goes through a listed field, which is why the has-a-loan guard
  // reads `loan?.id`, not `loan`, and every read is written `loan?.` exactly as
  // the deps list it (the React Compiler matches them as written).
  //
  // The column totals are the server's `amortization_schedule_totals`, read
  // with the loan (every action that re-reads the schedule re-reads the loan
  // too); a preview's are the `totals` its endpoint sends beside the rows. A
  // total the server did not send is a dash, never the rows added up here.
  const storedScheduleTotals = useMemo(
    () =>
      scheduleSource === "persisted"
        ? readScheduleTotals(loan?.amortization_schedule_totals)
        : scheduleSource === "preview"
          ? previewTotals
          : NO_SCHEDULE_TOTALS,
    [scheduleSource, loan?.amortization_schedule_totals, previewTotals],
  );
  const storedSchedule = useMemo(() => {
    if (!loan?.id || !scheduleRows) return [];
    const freq = loan?.frequency ?? loan?.payment_frequency ?? "monthly";
    return toDisplaySchedule(scheduleRows, {
      isUponMaturity:
        freq === "upon_maturity" || loan?.interest_method === "upon_maturity" || loan?.interest_type === "upon_maturity",
      totals: storedScheduleTotals,
    });
  }, [loan?.id, loan?.frequency, loan?.payment_frequency, loan?.interest_method, loan?.interest_type, storedScheduleTotals, scheduleRows]);
  // The build-up columns show when the loan carries a build-up or the server
  // totals one; a figure the server did not send in them is a dash.
  const scheduleHasScb = (loan?.scb_amount ?? 0) > 0 || (storedScheduleTotals.shareCapitalBuildUp ?? 0) > 0;

  // The payments the Ledger rows name, for each row's receipt number, amount
  // paid and Void button.
  const repaymentsById = useMemo(() => new Map(repayments.map((r) => [r.id, r])), [repayments]);

  // Fetch borrower's other active loans when viewing a loan under approval.
  // This lets approvers see the borrower's existing obligations.
  //
  // The status filter runs on the SERVER (see `obligationsForBorrower`). It used
  // to ask for `per_page: 50` and filter the reply here, which meant it only
  // ever examined the borrower's 50 newest loans: a member whose recent history
  // is a run of `completed` loans pushed every live one off that page and the
  // card rendered "No other active loans" over real, outstanding debt.
  //
  // Keyed on the RESOLVED borrower id, the value the request actually uses, so
  // a loan payload that names the member only by `borrower_id` is not taken
  // for a change of member.
  const loanBorrowerId = loan?.borrower?.id ?? loan?.borrower_id;
  useEffect(() => {
    if (!loanBorrowerId) return;
    let cancelled = false;
    setBorrowerLoansLoading(true);
    setBorrowerLoansTruncated(false);
    loanService
      .obligationsForBorrower(loanBorrowerId)
      .then(({ rows, truncated }) => {
        if (cancelled) return;
        // Every row here is already an obligation; the only thing left to drop
        // is the loan being viewed, which is display logic rather than a filter.
        setBorrowerLoans(rows.filter((l) => l.id !== loadedLoanId));
        setBorrowerLoansTruncated(truncated);
      })
      .catch(() => {
        if (cancelled) return;
        setBorrowerLoans([]);
        // A failed read is not "no obligations". Reuse the same banner so the
        // card never presents an empty list as a confirmed absence of debt.
        setBorrowerLoansTruncated(true);
      })
      .finally(() => {
        if (!cancelled) setBorrowerLoansLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [loanBorrowerId, loadedLoanId]);

  // Valid send-back targets for the current approver: every earlier step
  // whose kind is "submit" (Loan Processor) or "approve" (a prior approver).
  // An approver at position N can return the loan to any of these. Computed
  // here (before the loading/not-found early returns) so hook order is stable.
  const sendBackTargets = useMemo(() => {
    const pendingIdx = approvalSteps.findIndex((s) => s.status === "pending");
    if (pendingIdx < 0) return [];
    const pending = approvalSteps[pendingIdx];
    if (pending.kind !== "approve") return [];
    return approvalSteps
      .slice(0, pendingIdx)
      .filter((s) => s.kind === "submit" || s.kind === "approve")
      .map((s) => ({ index: s.index, name: s.name, kind: s.kind }));
  }, [approvalSteps]);

  // Base UI resolves <SelectValue> labels from `items`, not from the mounted
  // <SelectItem> children — without it the "Send back to" trigger showed the
  // raw value, which here is the step's `index` (the server's `step_order`),
  // so the closed dropdown read "2" instead of the step name the rest of the
  // chain renders.
  const sendBackTargetItems = useMemo(
    () => sendBackTargets.map((t) => ({ value: String(t.index), label: t.name })),
    [sendBackTargets],
  );

  // When the set of valid targets changes, default to the most recent prior
  // approver (or the Loan Processor if there is none).
  useEffect(() => {
    if (sendBackTargets.length > 0) {
      setSendBackTargetIndex(
        sendBackTargets[sendBackTargets.length - 1].index
      );
    }
  }, [sendBackTargets]);

  const isLocked = hasServerLoanData;

  // Resolve actual API field names with fallbacks to legacy flat fields
  const loanBorrowerName = loan?.borrower?.full_name ?? loan?.borrower?.name ?? loan?.borrower_name ?? "";
  const loanCoMakers = loan?.co_makers ?? [];
  const loanProductName = loan?.loan_product?.name ?? loan?.loan_product_name ?? "";
  const loanInterestType = loan?.interest_method ?? loan?.interest_type ?? "";
  const loanTerm = loan?.term ?? loan?.term_months ?? 0;
  // `term` is the agreed term; how many times the loan has since been
  // extended is a separate, additive fact (`extension_count`). Showing both
  // keeps a rolled-forward loan from reading as if it had a longer original
  // term than the borrower agreed to.
  const loanExtensionCount = loan?.extension_count ?? 0;
  const loanTermUnit = readTermUnit(loan?.term_unit);
  const loanTermUnitWord =
    loanTermUnit === "days" ? (loanTerm === 1 ? "day" : "days") : (loanTerm === 1 ? "month" : "months");
  const loanTermLabel =
    `${loanTerm} ${loanTermUnitWord}` +
    (loanExtensionCount > 0 ? ` · extended ×${loanExtensionCount}` : "");
  const loanFrequency = loan?.frequency ?? loan?.payment_frequency ?? "";
  // A term extension adds instalments. Those are months only when the loan
  // steps by calendar month; otherwise they are the loan's own payment periods.
  const extendsByMonth = stepsByCalendarMonth(loanTermUnit, loanFrequency || "monthly");
  // Backend stores `deductions` as an array of {name, amount, type} objects
  // (LoanService::computeDeductions). Earlier code assumed it was an object
  // keyed by fee name and silently fell through to 0 for every fee, which
  // collapsed all fees into the "Other Deductions" bucket on the UI.
  const deductionsArray: Array<{ name?: string; amount?: number | string } & FormulaSnapshotItem> = Array.isArray(loan?.deductions)
    ? (loan.deductions as Array<{ name?: string; amount?: number | string } & FormulaSnapshotItem>)
    : [];
  const findDeductionAmount = (name: string): number => {
    const match = deductionsArray.find((d) => (d?.name ?? "").toLowerCase() === name.toLowerCase());
    return match ? Number(match.amount ?? 0) : 0;
  };
  const loanProcessingFee = findDeductionAmount("Processing Fee");
  const loanServiceFee = findDeductionAmount("Service Fee");
  // Total Payable is the server's amount still owed (never Share Capital
  // Build-Up), a dash before release; the contract total is its own line.
  // Neither falls back to the schedule's total payment.
  const { totalPayable: loanTotalPayable, contractTotal: loanContractTotal } = totalPayableFigures(loan);
  // Everything still owed, premium included, from the summary or the loan
  // (the same figure on both); a dash when neither sent it.
  const loanTotalOutstanding = totalOutstanding(loanSummary, loan);
  // "Penalty: N month(s) late": the summary's own penalty and count, worded only.
  const summaryPenaltyNote = penaltyMonthsNote(loanSummary?.penalty_amount, loanSummary?.penalty_months);
  // Under Total Paid on an imported loan: what its file says was paid before
  // the import, which Total Paid holds; null on any other loan.
  const totalPaidNote = paidBeforeImportNote(loanSummary?.paid_before_import, isRegisteredExistingLoan(loan));
  // The cooperative's own Loan No. in the file an imported loan came in.
  const fileLoanNo = importedLoanNo(loan);
  // Principal still owed, from the summary or the loan.
  const loanPrincipalBalance = outstandingPrincipal(loanSummary, loan);
  // Insurance premium left unpaid at release, still owed on the loan (part of
  // the server's total_payable); null when none is.
  const insuranceOwed = loanInsuranceOwed(loan);
  // What the previewed payment will collect of it first; null when none.
  const paymentPreviewInsurance = previewInsuranceApplied(paymentPreview);
  // Where the preview's excess goes, by the same rule as Payment Entry: the
  // server's split when sent, else the loan's own build-up, else "Excess".
  const paymentExcessTiles = paymentPreview ? previewExcessTiles(paymentPreview, loanHasBuildUp(loan?.scb_amount)) : [];
  const paymentExcessCells = paymentPreview ? previewExcessCells(paymentPreview, loanHasBuildUp(loan?.scb_amount)) : [];
  // What a payment must be today to clear the premium owed and the first
  // open period, with its parts: the server's, null when it sent none.
  const amountDueNow = readAmountDueNow(loan?.amount_due_now);
  // The figure is as of today: another payment date shows a dash.
  const amountDueOnPaymentDate = dueNowOnDate(amountDueNow, formatDateISO(paymentDate), todayISO());
  // The amount typed, checked for centavos: more than two decimals shows a
  // message and sends neither the preview nor the payment (the server
  // refuses it too).
  const paymentAmountCheck = checkPaymentAmount(paymentAmount);
  const paymentReferenceProblem = paymentReferenceError(paymentMethod, paymentReference);
  // Cash payments are numbered by the server (PYMT-…, CRM task LLMP-4): while
  // Cash is chosen the Reference field shows its next number, read-only, and
  // moves on after each payment or extension collected. The preview needs
  // payments:create; without it, or when it fails, the field reads "Assigned
  // when saved" and the server still numbers the payment.
  const [cashPaymentsSaved, setCashPaymentsSaved] = useState(0);
  const canCreatePayments = can("payments:create");
  const paymentCashPreview = useCashReferencePreview(
    repaymentService.nextCashReference,
    recordPaymentOpen && canCreatePayments && paymentMethod === "cash",
    cashPaymentsSaved,
    formatDateISO(paymentDate),
  );
  const paymentAutoReference = paymentCashAutoReference(paymentMethod, paymentCashPreview);
  const paymentReferenceHint = paymentAutoReference?.hint ?? paymentReferenceProblem;
  // An extension's "pay" collection is dated today.
  const extendCashPreview = useCashReferencePreview(
    repaymentService.nextCashReference,
    extendOpen && canCreatePayments && extendInterestOption === "pay" && extendMethod === "cash",
    cashPaymentsSaved,
    todayISO(),
  );
  const extendAutoReference = paymentCashAutoReference(extendMethod, extendCashPreview);
  // An imported loan's file already counts payments up to this day: the
  // picker blocks it and every day before, and says why.
  const countedUntil = paymentsCountedUntil(loan);
  const paymentDayIsCounted = paymentDayBlocked(formatDateISO(paymentDate), countedUntil);
  const paymentDateError =
    paymentDateServerError !== null && paymentDateServerError.day === formatDateISO(paymentDate)
      ? paymentDateServerError.message
      : null;
  // The server refused the amount and date typed now: posting them would be
  // refused too, so its reason shows and Record Payment waits for a change.
  const paymentRefusal =
    paymentPreviewRefusal !== null &&
    paymentPreviewRefusal.key === previewRequestKey(Number(paymentAmount), formatDateISO(paymentDate))
      ? paymentPreviewRefusal.message
      : null;
  // The preview on screen answers exactly the amount and date typed now.
  const paymentPreviewCurrent = previewIsCurrent(
    { answeredKey: paymentPreviewKey, loading: paymentPreviewLoading },
    Number(paymentAmount),
    formatDateISO(paymentDate),
  );
  // The server's contract interest (a restructured source's original
  // contract's, so Principal + Interest = Contract Total), else the stored
  // schedule's interest total: ₱0.00 when it is 0, a dash when not sent.
  const loanInterestAmount: number | null = interestAmountFigure(
    loan,
    storedSchedule.length === 0 ? null : storedScheduleTotals.interest,
  );

  // Live-preview the repayment allocation as the user types the amount.
  // Mirrors the rich breakdown shown on /payments so cashiers see exactly
  // which schedule periods, principal/interest/penalty/SCB this payment will
  // settle before posting. Must sit ABOVE the early returns below to keep
  // hook order stable across renders.
  useEffect(() => {
    if (!recordPaymentOpen || !loan || !canViewPayments) {
      setPaymentPreview(null);
      return;
    }
    const amt = checkPaymentAmount(paymentAmount).amount;
    if (amt === null || amt <= 0) {
      setPaymentPreview(null);
      return;
    }
    let cancelled = false;
    setPaymentPreviewLoading(true);
    const handle = setTimeout(async () => {
      const paymentDateISO = formatDateISO(paymentDate);
      try {
        const res = await repaymentService.preview(loan.id, {
          amount_paid: amt,
          payment_date: paymentDateISO,
        });
        if (!cancelled) {
          setPaymentPreview(res ?? null);
          setPaymentPreviewKey(previewRequestKey(amt, paymentDateISO));
          setPaymentPreviewFailedKey(null);
          setPaymentPreviewRefusal(null);
        }
      } catch (err) {
        if (!cancelled) {
          const key = previewRequestKey(amt, paymentDateISO);
          const refusal = previewRefusalMessage(err);
          const dateRefusal = paymentDateRefusal(validationErrors(err));
          if (dateRefusal !== null) setPaymentDateServerError({ day: paymentDateISO, message: dateRefusal });
          setPaymentPreview(null);
          setPaymentPreviewKey(null);
          setPaymentPreviewFailedKey(key);
          setPaymentPreviewRefusal(refusal === null ? null : { key, message: refusal });
        }
      } finally {
        if (!cancelled) setPaymentPreviewLoading(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [recordPaymentOpen, loan, paymentAmount, paymentDate, canViewPayments, paymentPreviewRound]);

  // A document is printed in its own tab. While a printed one is out of date,
  // read the loan again each time staff come back to this tab, so the notice
  // and the held Release clear once the reprint is recorded. Never on a timer.
  const rereadLoan = () => loadLoan(loanId, loan ?? null).then(setLoan);
  useRereadOnReturn(outdatedPrints(loan).length > 0, rereadLoan);

  if (loading) {
    return <PageLoader />;
  }

  if (!loan) {
    return loadFailure?.kind === "failed" ? (
      <LoanLoadFailed message={loadFailure.message} onRetry={reloadLoan} />
    ) : (
      <LoanNotFound />
    );
  }

  // Printed documents whose terms changed since they were printed, from the
  // server: the notice names them, and Release waits until they are printed
  // again (the server refuses it until then).
  const outdatedDocuments = outdatedPrints(loan);
  const reprintNoticeText = reprintNotice(outdatedDocuments);
  const releaseHeldReason = releaseBlockedReason(outdatedDocuments);

  // What the release will store, from the server (see `releaseConfirmView`).
  // Null until the right answer is in for what is typed now, and Confirm
  // Release stays off until then.
  const releaseAnswer = releaseConfirm.status === "ready" ? releaseConfirm.answer : null;
  const releaseExceedsNet = releaseAnswer?.exceeds_net_proceeds === true;
  // A restructure pays nothing out: the dialog shows how the release settles
  // the old loan, from the server's `restructure` block, instead of a net, and
  // its method is how the deductions were collected from the member.
  const releaseView = releaseDialogView(loan.is_restructure, releaseAnswer);
  const releaseRestructureRows = releaseView.restructureRows;
  const releaseReferenceProblem = paymentReferenceError(
    releaseMethod,
    releaseReference,
    releaseView.referenceSubject,
  );
  const canConfirmRelease =
    releaseAnswer !== null && !releaseExceedsNet && releaseReferenceProblem === null && !actionLoading;
  const loanReleaseMethod = releaseMethodDetails(loan);
  // Changes made in the dialog after a print: an insurance premium the printed
  // disclosure statement doesn't show, a co-maker the printed promissory note
  // doesn't name. Reminders to print it again after release; Confirm Release
  // never waits on them.
  const releaseInsuranceReminder = insuranceReprintReminder(releaseInsurance, loan);
  const releaseCoMakerReminder = coMakerReprintReminder(loan, currentUser?.id ?? null);

  const handleRelease = async () => {
    if (releaseAnswer === null || !canConfirmRelease) return;
    setActionLoading(true);
    try {
      // The fingerprint of the fees quoted on screen: if they have changed
      // since, the server refuses the release (409) rather than pay out a
      // different amount from the one the cashier just read. The premium sent
      // is the server's own from the same answer; it refuses any other (422).
      // How the proceeds are paid out goes with it, for the release journal.
      await loanService.release(
        loan.id,
        releaseRequest(releaseInsurance, releaseAnswer, releaseMethod, releaseReference),
      );
    } catch (err) {
      console.error("[release] failed", err instanceof AxiosError ? { status: err.response?.status, data: err.response?.data } : err);
      const conflict = releaseConflictOf(err);
      if (conflict === "fees_changed") {
        // Nothing was released: the fees changed after they were quoted. Quote
        // them again, the insurance with them (its fingerprint is the one sent),
        // and the dialog stays open on the new figures.
        notifyError(
          err,
          "We couldn't release this loan. Please try again.",
          "The release figures have been read again. Check them before confirming.",
        );
        rereadRelease();
      } else if (conflict === "loan_changed") {
        // Nothing was released: another request changed this loan first, or
        // the two collided and this one was rolled back. Read the loan again so
        // the page shows where it now stands.
        notifyError(
          err,
          "We couldn't release this loan. Please try again.",
          "The loan has been read again.",
        );
        setReleaseOpen(false);
        reloadLoan();
      } else {
        const documentsRefusal = releaseDocumentsRefusal(err);
        if (documentsRefusal !== null) {
          // Nothing was released: a printed document's terms changed since it
          // was printed. Say so in the server's words, and read the loan again
          // so the notice names the document and Release says why it's off.
          toast.error(documentsRefusal);
          setReleaseOpen(false);
          void rereadLoan().catch(() => {});
        } else {
          const percentageRefusal = insurancePercentageRefusal(err);
          if (percentageRefusal !== null) {
            // Nothing was released: the deductions already hold a premium, so
            // the typed one was refused. Its sentence goes on the field, and
            // the figures are read again so the section shows that premium.
            setInsurancePctError(percentageRefusal);
            rereadRelease();
          } else {
            notifyError(err, "We couldn't release this loan. Please try again.");
          }
        }
      }
      setActionLoading(false);
      return;
    }
    // The loan is released. A failure from here on is only the re-read, and
    // must not read as a failed release: trying again would be refused, the
    // loan no longer being approved.
    //
    // Refetch the full loan detail rather than trusting the PATCH body — the
    // GET endpoint returns the complete server state (deductions including the
    // insurance premium added on release, total_deductions, net_proceeds, and
    // embedded relations). The server-generated schedule, summary, payments,
    // adjustments and ledger are then read once by the effects above, which run
    // when the status enters the released set.
    const reloaded = await loadLoan(loan.id, loan).catch(() => null);
    setActionLoading(false);
    setReleaseOpen(false);
    setInsurancePremium(INSURANCE_PREMIUM_INITIAL);
    toast.success("Loan released");
    // Re-read the chain rather than marking the release step approved here.
    // Releasing is a server-side event; whether it closes the release step is
    // the server's call to record and ours to display.
    void refreshApproval();
    if (reloaded) {
      setLoan(reloaded);
      if (canToggleAutoPay) {
        setAutoPayIsPostRelease(true);
        setAutoPayDialogOpen(true);
      }
    } else {
      notifyWarning("The page couldn't refresh", "Reload to see the released loan.");
    }
  };

  const sendBackReasonProblem = sendBackReasonError(sendBackReason);

  // An approved, unreleased restructure back into review, offered only on the
  // server's `can_send_back_approved`. The loan and its chain are read again
  // after, since the server reopened the chain.
  const handleSendBackApproved = async () => {
    if (sendBackReasonProblem !== null || sendBackApprovedLoading) return;
    setSendBackApprovedLoading(true);
    try {
      await loanService.sendBackApproved(loan.id, sendBackApprovedPayload(sendBackReason));
    } catch (err) {
      notifyError(err, "We couldn't send this restructure back for approval. Please try again.");
      if (sendBackFailureAction(err) === "reload") {
        // The loan moved on meanwhile (released, voided, already sent back):
        // show where it now stands.
        setSendBackApprovedOpen(false);
        reloadLoan();
        void refreshApproval();
      }
      setSendBackApprovedLoading(false);
      return;
    }
    const reloaded = await loadLoan(loan.id, loan).catch(() => null);
    setSendBackApprovedLoading(false);
    setSendBackApprovedOpen(false);
    toast.success("Restructure sent back for approval");
    void refreshApproval();
    if (reloaded) setLoan(reloaded);
    else notifyWarning("The page couldn't refresh", "Reload to see the loan back in approval.");
  };

  // ── Multi-step approval handlers ──
  //
  // Every one of these calls the API and then re-reads. None of them patch the
  // chain on screen from what they sent or from a response body: the server
  // decides what the chain looks like next, including whether the loan itself
  // moved status, and the only honest way to find out is to ask it.

  // Array POSITION, deliberately NOT `step.index`. `index` is the server's
  // `step_order` — an ordering key, not a guaranteed 0-based offset — so using
  // it to reach a neighbour (`steps[index + 1]`) or to label "Step N of M"
  // breaks silently the moment the server's orders don't start at zero. It is
  // used for exactly one thing: the `target_step_order` a send-back carries.
  const currentStepIndex = approvalSteps.findIndex((s) => s.status === "pending");
  const currentStep = currentStepIndex >= 0 ? approvalSteps[currentStepIndex] : null;
  // The tracker's chain: the round's steps, with any step the server says it
  // left out by its minimum principal in its place, muted (none before the
  // server sends `left_out_steps`). Positions still count only the kept steps.
  const approvalChain = approvalChainItems(approvalSteps, approvalLeftOut);
  const leftOutSteps = approvalChain.flatMap((item) => (item.type === "left_out" ? [item] : []));
  const nextStep =
    currentStepIndex >= 0 ? approvalSteps[currentStepIndex + 1] ?? null : null;
  // Confirmation step = the last approve step (next step is release). Its button
  // reads "Confirm & Forward" instead of "Approve & Forward" to signal the
  // chairwoman's role as final confirmation before release.
  const isConfirmationStep =
    currentStep?.kind === "approve" && nextStep?.kind === "release";
  const allStepsApproved =
    approvalSteps.length > 0 && approvalSteps.every((s) => s.status === "approved");
  // Ready for release once every approver has signed off, unless a printed
  // document is out of date: then it waits on the reprint, as Release does.
  const releaseReady = releaseReadyState(readyForRelease(loan.status, allStepsApproved), outdatedDocuments);
  // THE SERVER DECIDES. `can_act` is the same rule the endpoints enforce,
  // evaluated for the requesting user; the client role check is only a fallback
  // for a payload that omits the flag.
  const canActOnCurrentStep = currentStep
    ? currentStep.can_act ?? canUserActOnStep(currentStep, currentUser)
    : false;
  // Advisory second opinion, used to disable the action buttons before the
  // round trip. It can only ever narrow what `can_act` offers, never widen it.
  const clientCanActOnCurrentStep = currentStep
    ? canUserActOnStep(currentStep, currentUser)
    : false;
  // The current step, forwarded to the signed-in user.
  const currentStepIsMine =
    !!currentStep?.assigned_to && currentStep.assigned_to.id === currentUser?.id;
  // A step forwarded to someone else.
  const currentStepForwardedElsewhere = !!currentStep?.assigned_to && !currentStepIsMine;
  // The Chairman/Chairwoman may edit the loan at this step (the server's yes).
  const showsApprovalEdit = offersApprovalEdit({
    canEditInApproval,
    loanStatus: loan.status,
    currentStep,
    state: approvalEditState,
  });

  // The pick and its error for the step on screen (a draft has none yet).
  const forwardKey = currentStep ? String(currentStep.id) : "draft";
  const forwardTo = forwardPickFor(forwardPick, forwardKey);
  const forwardErrorMessage = forwardError?.key === forwardKey ? forwardError.message : null;
  const signOffErrorMessage = signOffRefusalFor(signOffError, forwardKey);
  const handleForwardChange = (userId: string, name: string) => {
    setForwardPick({ key: forwardKey, userId, name });
    setForwardError(null);
  };
  /** Keeps the server's 422 on the pick beside the picker; the toast says it too. */
  const rememberForwardError = (err: unknown, key: string) => {
    const message = forwardFieldError(err);
    if (message) setForwardError({ key, message });
  };
  const clearForwardPick = () => {
    setForwardPick({ key: "", userId: ANYONE_WITH_THE_ROLE });
    setForwardError(null);
  };

  /**
   * Re-read the loan AND its chain after acting on a step.
   *
   * Both, always. The last `approve` step moves `loans.status` to `approved`
   * server-side, and a send-back opens a new round while leaving the status at
   * `for_review` — neither is something the client can infer from what it sent.
   */
  const refreshAfterStepAction = async () => {
    try {
      const [updated] = await Promise.all([
        loadLoan(loan.id, loan),
        refreshApproval(),
      ]);
      setLoan(updated);
    } catch {
      // Swallowed on purpose. Reaching here means the ACTION succeeded and only
      // the re-read failed; letting this reject would have the caller report a
      // recorded approval as "we couldn't record this approval", which is the
      // one thing an approver must never be told twice.
      notifyWarning(
        "Recorded, but the page couldn't refresh",
        "Reload to see the current step."
      );
    }
  };

  // A step action answered 409: the step the button named isn't waiting any
  // more. Nothing was recorded, so read the loan and its chain again to show
  // where it now stands, then show the server's sentence. A failed re-read
  // stays quiet: the sentence already says to reload.
  const showStepConflict = async (message: string) => {
    try {
      const [updated] = await Promise.all([loadLoan(loan.id, loan), refreshApproval()]);
      setLoan(updated);
    } catch {
      // The conflict toast below already tells the user to reload.
    }
    toast.error(message);
  };

  /** Shared guard for the three step actions. Returns false once it has toasted. */
  // A draft whose chain has not been seeded yet: no steps, so no `currentStep`,
  // so every guard keyed on one silently refuses. Submit, Edit and Void all
  // have to remain reachable in this state or the draft is unrecoverable.
  const isUnseededDraft = loan.status === "draft" && approvalSteps.length === 0;

  const assertCanActOnStep = (verb: string): boolean => {
    if (!currentStep) return false;
    if (!canActOnCurrentStep || !clientCanActOnCurrentStep) {
      toast.error(notYourStepMessage(currentStep, roleLabel(currentStep.role), verb));
      return false;
    }
    return true;
  };

  // Edit Loan Application — available to the Loan Processor while the loan
  // is still a draft OR has been sent back by an approver. The button links
  // to /loans/new?edit={id} so the full New Loan form is used for editing,
  // and saving there is `PUT /loans/{id}`, which needs `loans:update`.
  const canEditLoanApplication =
    canUpdateLoan &&
    !isLocked &&
    !isApprovalChainHidden(loan.status) &&
    (isUnseededDraft ||
      (!!currentStep && currentStep.kind === "submit" && canActOnCurrentStep));

  // Who may send a draft for approval: `PATCH /loans/{id}/submit` takes
  // `loans:update`, or `loans:restructure` for a restructure application.
  const canSubmitDraft = canUpdateLoan || (!!loan.is_restructure && canRestructureLoan);

  // Loan Processor's submit step.
  //
  // Two different calls behind one button, chosen on the loan's server status:
  //   * `draft`  → `loanApprovalService.submit()`. This is the draft → for_review hop,
  //     and it is what SEEDS the chain server-side. There is no chain to act on
  //     before it runs.
  //   * anything else → the loan is already `for_review` and has been sent back
  //     to this step; the chain exists, so act on the step itself. Calling
  //     `submit()` again would 422.
  const handleStepSubmit = async () => {
    // A never-submitted draft has NO chain — that is the whole point, the
    // chain is seeded by this call — so there is no `currentStep` to check.
    // Guarding on one made the draft Submit button a silent no-op: it
    // rendered, it was enabled, and it returned on the first line.
    //
    // With no step there is no role to compare against. The button is shown
    // only to `canSubmitDraft`, the rule `submit` enforces, and a 403 still
    // surfaces through notifyError like any other failure.
    if (!isUnseededDraft) {
      if (!currentStep || currentStep.kind !== "submit") return;
      if (!assertCanActOnStep("submit the draft")) return;
    }
    const key = forwardKey;
    const forwardedName = forwardPickName(forwardPick, key);
    try {
      setStepActionLoading(true);
      if (loan.status === "draft") {
        await loanApprovalService.submit(loan.id, withForwardTo({}, forwardTo));
      } else {
        await loanApprovalService.approve(
          loan.id,
          currentStep!.id,
          withForwardTo({ remarks: stepRemarks.trim() || undefined }, forwardTo),
        );
      }
      await refreshAfterStepAction();
      setStepRemarks("");
      clearForwardPick();
      toast.success(
        forwardedName ? `Submitted for approval. Forwarded to ${forwardedName}.` : "Submitted for approval"
      );
    } catch (err) {
      const conflict = stepConflictMessage(err);
      if (conflict) {
        await showStepConflict(conflict);
        return;
      }
      rememberForwardError(err, key);
      notifyError(err, "We couldn't submit for approval. Please try again.");
    } finally {
      setStepActionLoading(false);
    }
  };

  // Approver steps (Manager, BOD1..BODn): Approve & Forward.
  //
  // One call. The server marks the step approved, moves the chain to the next
  // step, and on the LAST approve step takes `loans.status` to `approved` by
  // itself — so this must NOT also call `PATCH /loans/{id}/approve`, which is
  // what the localStorage version did and what would now double-post the approval.
  // The step on screen is being approved, or was: its button stays disabled.
  const approvingCurrentStep =
    !!currentStep && approveTarget?.stepId === currentStep.id && approveLock.phase !== "idle";

  const openApproveConfirm = () => {
    if (!currentStep || currentStep.kind !== "approve" || approvingCurrentStep) return;
    if (!assertCanActOnStep("approve this step")) return;
    setApproveTarget({
      stepId: currentStep.id,
      text: approveConfirmText({
        currentStep,
        nextStep,
        forwardedName: forwardPickName(forwardPick, forwardKey),
        hasNote: stepRemarks.trim() !== "",
      }),
    });
    setApproveConfirmOpen(true);
  };

  const handleStepApprove = async () => {
    // Only the step the dialog was opened for: once the chain has moved on,
    // the confirm sends nothing.
    if (!currentStep || currentStep.kind !== "approve" || currentStep.id !== approveTarget?.stepId) {
      setApproveConfirmOpen(false);
      return;
    }
    // One click is one approval: never while one runs, nor after it succeeded.
    if (!approveLock.canStart()) return;
    if (!assertCanActOnStep("approve this step")) {
      setApproveConfirmOpen(false);
      return;
    }
    const actedStepName = currentStep.name;
    const key = forwardKey;
    const forwardedName = forwardPickName(forwardPick, key);
    const forwardedTo = nextStep
      ? forwardedName
        ? `${forwardedName} (${nextStep.name})`
        : nextStep.name
      : undefined;
    try {
      approveLock.move("start");
      setStepActionLoading(true);
      setSignOffError(null);
      await loanApprovalService.approve(
        loan.id,
        currentStep.id,
        withForwardTo({ remarks: stepRemarks.trim() || undefined }, forwardTo),
      );
      approveLock.move("success");
      await refreshAfterStepAction();
      setStepRemarks("");
      clearForwardPick();
      toast.success(
        forwardedTo
          ? `Approved by ${actedStepName}. Forwarded to ${forwardedTo}.`
          : `Approved by ${actedStepName}`
      );
    } catch (err) {
      const conflict = stepConflictMessage(err);
      if (conflict) {
        await showStepConflict(conflict);
        return;
      }
      rememberForwardError(err, key);
      const refusal = signOffRefusal(err);
      if (refusal) setSignOffError({ key, message: refusal });
      notifyError(err, "We couldn't record this approval. Please try again.");
    } finally {
      // Frees the step only when the approval didn't succeed. The dialog
      // closes either way: a refusal is shown on the card, beside its fields.
      approveLock.move("settled");
      setStepActionLoading(false);
      setApproveConfirmOpen(false);
    }
  };

  // Approver steps: Send Back for Revision — the flowchart's "Approved? = No".
  //
  // Opens a new round server-side and leaves `loans.status` at `for_review`;
  // the loan goes back on an earlier desk rather than being killed. `remarks`
  // is required by the endpoint, and `targetStepOrder` is a prior step's
  // `index`, not its position in the array.
  const handleStepSendBack = async (targetStepOrder: number) => {
    if (!currentStep || currentStep.kind !== "approve") return;
    if (!assertCanActOnStep("send back this loan")) return;
    const remarks = stepRemarks.trim();
    if (!remarks) {
      toast.error("Please enter a reason before sending back for revision");
      return;
    }
    const targetStep = approvalSteps.find((s) => s.index === targetStepOrder);
    if (!targetStep || targetStep.index >= currentStep.index) {
      toast.error("Invalid send-back target");
      return;
    }
    try {
      setStepActionLoading(true);
      await loanApprovalService.sendBack(loan.id, currentStep.id, {
        target_step_order: targetStep.index,
        remarks,
      });
      await refreshAfterStepAction();
      setStepRemarks("");
      toast.success(
        `${currentStep.name} sent the loan back to ${targetStep.name} for revision.`
      );
    } catch (err) {
      const conflict = stepConflictMessage(err);
      if (conflict) {
        await showStepConflict(conflict);
        return;
      }
      notifyError(err, "We couldn't send this back for revision. Please try again.");
    } finally {
      setStepActionLoading(false);
    }
  };

  // Release step (Cashier / General Bookkeeper): open the existing Release Loan
  // dialog. `handleRelease()` makes the real call and then refreshes the chain.
  const handleStepRelease = () => {
    if (!currentStep || currentStep.kind !== "release") return;
    if (releaseHeldReason !== null) return;
    if (!assertCanActOnStep("release this loan")) return;
    setReleaseOpen(true);
  };

  // ── Repayment Handlers ──

  // A partial payment asks "Extend loan?" only on a loan that can be extended
  // (offersExtendOnPartialPayment), and only then does it wait for the
  // server's preview, which needs payments:view.
  const recordPayment = recordPaymentGate(offersExtendOnPartialPayment(loan), can);

  // Loan Extension is offered only on one-month-term loans, whatever the
  // product. The API decides: eligibility depends on the loan's ORIGINAL term,
  // and once an extension is applied `term` no longer describes the loan as
  // agreed — each extension increments it — so this cannot be derived from the
  // payload. Reimplementing it here would hide the button after one use even
  // though the API still allows more.
  const isOneMonthTermLoan = loan?.is_one_month_term ?? false;
  // What the Extend dialog calls one cycle: a month on monthly and
  // upon-maturity loans (anchored months), a cycle on any other frequency.
  const extendCycleUnit = extensionCycleUnit(loan?.frequency ?? loan?.payment_frequency);

  // Posts a payment and, unless `refresh` is false, re-reads what it changed.
  // "Yes, extend" passes false: it extends straight afterwards and re-reads
  // once for both.
  const submitRepayment = async (
    data: RecordPaymentPayload,
    { refresh = true }: { refresh?: boolean } = {},
  ): Promise<boolean> => {
    setActionLoading(true);
    try {
      const repayment = await repaymentService.create(loan.id, data);
      setShareCapitalVersion((v) => v + 1);
      setCashPaymentsSaved((n) => n + 1);
      toast.success(
        paymentMode === "advance" ? "Advance payment recorded" : "Payment recorded",
        { action: { label: "View Receipt", onClick: () => router.push(`/payments/${repayment.id}`) } }
      );
      setRecordPaymentOpen(false);
      setPaymentAmount("");
      setPaymentRemarks("");
      setPaymentMethod(DEFAULT_PAYMENT_METHOD);
      setPaymentReference("");
      setPaymentDate(todayDate());
      setPaymentPreview(null);
      setPaymentMode("regular");
      setAdvancePeriods(1);
      // Refresh independently — don't let any single failure block the others
      // or pollute the catch block (payment already succeeded at this point).
      if (refresh) {
        const loanId = loan.id;
        await Promise.allSettled([
          fetchSchedule(loanId),
          fetchLoanSummary(loanId),
          fetchRepayments(loanId),
          fetchLedger(loanId),
          loadLoan(loanId, loan).then(setLoan),
        ]);
      }
      return true;
    } catch (err) {
      toast.error(recordPaymentErrorMessage(err));
      const dateRefusal = paymentDateRefusal(validationErrors(err));
      if (dateRefusal !== null) setPaymentDateServerError({ day: data.payment_date, message: dateRefusal });
      return false;
    } finally {
      setActionLoading(false);
    }
  };

  const handleRecordPayment = async () => {
    const amountPaid = checkPaymentAmount(paymentAmount).amount;
    if (amountPaid === null || amountPaid <= 0) return;
    if (paymentReferenceProblem !== null) return;
    // Annotate the remarks so the receipt/audit log preserves the
    // cashier's intent. There is no dedicated "is_advance" column, so the
    // tag in remarks is the audit trail for advance payments.
    const tag =
      paymentMode === "advance"
        ? `[ADVANCE: ${advancePeriods} period${advancePeriods === 1 ? "" : "s"}]`
        : null;
    const composedRemarks = tag
      ? paymentRemarks.trim()
        ? `${paymentRemarks.trim()}\n${tag}`
        : tag
      : paymentRemarks || undefined;
    const payload = {
      payment_date: formatDateISO(paymentDate),
      amount_paid: amountPaid,
      remarks: composedRemarks,
      ...paymentMethodFields(paymentMethod, paymentReference),
    };

    // A loan that can be extended (a one-month loan, as the server says): if
    // the server's preview for this amount and date calls it partial
    // (premium owed counted), prompt to extend instead of silently posting a
    // partial payment. Until that preview has answered for exactly this
    // amount and date, the payment is not posted at all. Any other loan's
    // payment, a defaulted loan's included, is simply recorded.
    if (paymentMode === "regular" && offersExtendOnPartialPayment(loan)) {
      const decision = shouldPromptExtend({
        hasOpenPeriod: amountDueNow === null || dueNowHasOpenPeriod(amountDueNow),
        preview: paymentPreview,
        previewIsCurrent: previewIsCurrent(
          { answeredKey: paymentPreviewKey, loading: paymentPreviewLoading },
          payload.amount_paid,
          payload.payment_date,
        ),
        previewFailed:
          !paymentPreviewLoading &&
          paymentPreviewFailedKey === previewRequestKey(payload.amount_paid, payload.payment_date),
      });
      if (decision === "failed") {
        toast.error("We couldn't check this payment with the server. Try again.");
        setPaymentPreviewRound((round) => round + 1);
        return;
      }
      if (decision === "unknown") {
        toast.error("We're still checking this payment with the server. Wait for the allocation preview, then try again.");
        return;
      }
      if (decision === "prompt") {
        setPendingPayment(payload);
        setPartialExtendOpen(true);
        return;
      }
    }

    await submitRepayment(payload);
  };

  // ── Loan Extension Handlers (Upon Maturity) ──

  const extendReferenceProblem = extensionReferenceError(extendInterestOption, extendMethod, extendReference);

  const handleExtendLoan = async () => {
    if (extendReferenceProblem !== null) return;
    setActionLoading(true);
    try {
      // The API collects the interest itself when "pay" is chosen, in the same
      // transaction as the extension. That replaced a client-side repayment
      // call followed by extend(): if the extend failed, the payment was
      // already committed, and the only thing stopping a second charge was a
      // ref that reset whenever this dialog was reopened.
      // "pay" says how the collection was received; "defer" sends neither.
      await loanService.extend(loan.id, {
        remarks: extendRemarks.trim() || undefined,
        interest_option: extendInterestOption,
        ...extensionMethodFields(extendInterestOption, extendMethod, extendReference),
      });
      toast.success(
        extendInterestOption === "pay"
          ? "Payment collected and loan extended"
          : "Loan extended — interest carried forward",
      );
      setExtendOpen(false);
      setExtendRemarks("");
      setCashPaymentsSaved((n) => n + 1);
    } catch (err) {
      // Nothing was charged: a failed extension rolls the interest payment
      // back with it, so retrying is safe. The dialog stays open, so ask for
      // a fresh preview: Confirm waits for it rather than offering figures the
      // refusal may have made stale.
      notifyError(err, "We couldn't extend this loan. Please try again.");
      setExtendPreviewRound((round) => round + 1);
    } finally {
      try {
        setLoan(await loadLoan(loan.id, loan));
        await fetchSchedule(loan.id);
        await fetchLoanSummary(loan.id);
        await fetchRepayments(loan.id);
        // An extension adds Ledger rows (its interest charge, and its payment
        // when "pay" collects the interest): re-read the server's Ledger.
        await fetchLedger(loan.id);
        // Refresh the extension/adjustment history too — the effect that loads
        // adjustments only runs when the loan first has server data, so an
        // extension wouldn't trigger it, leaving the history card stale.
        await fetchAdjustments(loan.id);
      } catch {
        // non-fatal — dialog state above already reflects the outcome
      }
      setActionLoading(false);
    }
  };

  // "Yes, extend" on the partial-payment prompt: record the payment, then extend.
  const recordPaymentAndExtend = async (payload: NonNullable<typeof pendingPayment>) => {
    // Pay first — this posts the cashier's originally-entered amount against
    // the CURRENT period (before it rolls over), then extend. Reversing this
    // order (as the old code did) posted the payment against the already-
    // extended period instead of paying down the period it was meant to settle.
    const paid = await submitRepayment(payload, { refresh: false });
    if (!paid) return;
    setActionLoading(true);
    try {
      // On "defer": the cashier's payment was just posted on the line above,
      // so the API must not collect interest again (partialExtendPayload).
      await loanService.extend(loan.id, partialExtendPayload(payload.amount_paid));
      toast.success("Loan extended");
    } catch (err) {
      notifyError(err, "We couldn't extend this loan. Please try again.");
    } finally {
      // One re-read for the payment AND the extension: what Extend Loan reads,
      // which covers what the payment changed. Also when the extension fails,
      // because the payment above stands either way.
      await Promise.allSettled([
        loadLoan(loan.id, loan).then(setLoan),
        fetchSchedule(loan.id),
        fetchLoanSummary(loan.id),
        fetchRepayments(loan.id),
        fetchLedger(loan.id),
        fetchAdjustments(loan.id),
      ]);
      setActionLoading(false);
    }
  };

  // The "Extend loan?" prompt's three buttons. Every choice closes it and
  // clears the pending payment; what runs is dispatchPartialExtend's: Cancel
  // nothing, "Record partial payment" the payment only, "Yes, extend" both.
  const handlePartialExtendChoice = async (choice: PartialExtendChoice) => {
    const payload = pendingPayment;
    setPartialExtendOpen(false);
    setPendingPayment(null);
    await dispatchPartialExtend(choice, payload, {
      record: (payment) => submitRepayment(payment),
      recordAndExtend: recordPaymentAndExtend,
    });
  };

  // ── Auto Pay (Upon Maturity) ──

  const handleAutoPayConfirm = async () => {
    const amount = loanTotalOutstanding;
    if (amount === null || amount <= 0) return;
    setAutoPayProcessing(true);
    try {
      const repayment = await repaymentService.create(loan.id, {
        payment_date: todayISO(),
        amount_paid: amount,
        remarks: "[AUTO PAY]",
      });
      setAutoPayConfirmOpen(false);
      toast.success("Auto pay processed");
      router.push(`/payments/${repayment.id}`);
    } catch {
      toast.error("We couldn't process auto pay. Please try again.");
    } finally {
      setAutoPayProcessing(false);
    }
  };


  // A Ledger row's Void asks for the reason in its dialog.
  const handleVoidRepayment = (repaymentId: number) => {
    setVoidTarget(repaymentId);
    setVoidOpen(true);
  };

  // The Void dialog's confirm, with the reason the server requires and the
  // person's own password. A refusal (e.g. a payment made before an extension)
  // rejects, so the dialog keeps it on screen in the server's words, beside
  // the reason typed.
  const voidPayment = async (repaymentId: number, reason: string, password: string) => {
    await repaymentService.void(repaymentId, { void_reason: reason, password });
    setShareCapitalVersion((v) => v + 1);
    toast.success("Payment voided");
    // A void undoes a payment, so re-read what recording one re-reads.
    // Settled rather than thrown, since the void already stands and a failed
    // re-read must not be reported as a failed void.
    await Promise.allSettled([
      loadLoan(loan.id, loan).then(setLoan),
      fetchSchedule(loan.id),
      fetchLoanSummary(loan.id),
      fetchRepayments(loan.id),
      fetchLedger(loan.id),
    ]);
  };

  const handleVoidLoan = async () => {
    try {
      setActionLoading(true);
      await loanService.void(loan.id);
      toast.success("Loan voided");
      setRegisteredVoidOpen(false);
      // A voided loan owes nothing: drop the pre-void figures at once, then
      // re-read the server's (null) ones with the loan. Settled rather than
      // thrown: the void already stands, and a failed re-read must not be
      // reported as a failed void.
      setLoanSummary(null);
      await Promise.allSettled([loadLoan(loan.id, loan).then(setLoan), fetchLoanSummary(loan.id)]);
    } catch (err) {
      // The server's words: a registered loan with Lendy activity, one no
      // longer being repaid, a closed month, or a collision.
      toast.error(voidLoanRefusal(err));
    } finally {
      setActionLoading(false);
    }
  };

  // ── Loan Adjustment Handlers ──

  /** Clear every adjustment field so the next "New Adjustment" starts from scratch. */
  const resetAdjustmentForm = () => {
    setAdjType("balance_adjustment");
    setAdjDescription("");
    setAdjRemarks("");
    resetAdjustmentValueFields();
  };

  /** Clear only the type-specific value fields — used when the type changes mid-form. */
  const resetAdjustmentValueFields = () => {
    setAdjTargetPrincipal("");
    setAdjAdditionalMonths("");
  };

  const handleCreateAdjustment = async () => {
    // Build new_values from user-friendly fields based on type
    const newValues: Record<string, unknown> = {};
    if (adjType === "balance_adjustment") {
      // The server works out and stores the adjustment from the target
      // principal; the dialog only repeats its preview.
      if (adjTarget === null) { toast.error("Enter the target principal balance (up to 2 decimals)"); return; }
      if (adjPreview.preview === null) { toast.error("Wait for the preview of this adjustment"); return; }
      if (adjPreview.preview.adjustment === 0) { toast.error("That is already the outstanding principal"); return; }
      Object.assign(newValues, balanceAdjustmentNewValues(adjTarget));
    } else if (adjType === "penalty_waiver") {
      // The API waives a schedule's penalty in full — there is no partial
      // amount waiver — so it takes `waive_all` or a list of `schedule_ids`,
      // never a peso figure. Sending an amount used to leave the handler with
      // no selection at all, which waived the penalty on *every* open schedule.
      newValues.waive_all = true;
    } else if (adjType === "term_extension") {
      const extraWhat = extendsByMonth ? "months" : "instalments";
      if (!adjAdditionalMonths) { toast.error(`Please enter the additional ${extraWhat}`); return; }
      const extraMonths = parseInt(adjAdditionalMonths);
      if (!Number.isFinite(extraMonths) || extraMonths < 1) { toast.error(`Additional ${extraWhat} must be at least 1`); return; }
      // `additional_terms` is the number of extra periods, not the resulting
      // term — `term` is the restructure field and is ignored here.
      newValues.additional_terms = extraMonths;
    }
    try {
      setActionLoading(true);
      await loanAdjustmentService.create(loan.id, {
        adjustment_type: adjType,
        new_values: newValues,
        description: adjDescription || undefined,
        remarks: adjRemarks || undefined,
      });
      toast.success("Adjustment created");
      setCreateAdjustmentOpen(false);
      resetAdjustmentForm();
      fetchAdjustments(loan.id);
    } catch (err) {
      notifyError(err, "We couldn't create the adjustment. Please try again.");
    } finally {
      setActionLoading(false);
    }
  };

  // Approve and Reject ask for remarks in their dialog.
  const askAdjustmentDecision = (decision: { adjustment: LoanAdjustment; action: "approve" | "reject" }) => {
    setAdjustmentDecision(decision);
    setAdjustmentDecisionOpen(true);
  };

  // The dialog's confirm: remarks are optional on an approval and asked for
  // on a rejection (adjustmentDecisionDialog). A refusal (e.g. a request
  // decided by someone else meanwhile) rejects, so the dialog keeps it on
  // screen in the server's words.
  const decideAdjustment = async (adjId: number, action: "approve" | "reject", remarks: string) => {
    if (action === "approve") {
      await loanAdjustmentService.approve(adjId, { remarks: remarks || undefined });
      toast.success("Adjustment approved");
    } else {
      await loanAdjustmentService.reject(adjId, { remarks: remarks || undefined });
      toast.success("Adjustment rejected");
    }
    await fetchAdjustments(loan.id);
  };

  // Cancel an approved adjustment before it is applied, with a reason. A
  // refusal (applied or cancelled meanwhile, a 409 on a race) rejects, so the
  // dialog keeps it on screen in the server's words. Nothing on the loan
  // changes, so only the list is read again.
  const cancelAdjustment = async (adjId: number, reason: string) => {
    await loanAdjustmentService.cancel(adjId, { reason });
    toast.success("Adjustment cancelled");
    await fetchAdjustments(loan.id);
  };

  const handleApplyAdjustment = async (adjId: number) => {
    try {
      setActionLoading(true);
      await loanAdjustmentService.apply(adjId);
      toast.success("Adjustment applied");
      // Applying rewrites the loan's open schedule rows, and with them its
      // balances, and adds its row to the Ledger. Settled rather than
      // thrown: a failed re-read is not a failed apply.
      await Promise.allSettled([
        loadLoan(loan.id, loan).then(setLoan),
        fetchSchedule(loan.id),
        fetchLoanSummary(loan.id),
        fetchLedger(loan.id),
      ]);
      fetchAdjustments(loan.id);
    } catch (err) {
      // The server explains a refusal (e.g. a reduction larger than the unpaid
      // principal); show it rather than a bare "try again" that can't succeed.
      toast.error(getErrorMessage(err, "We couldn't apply the adjustment. Please try again."));
    } finally {
      setActionLoading(false);
    }
  };

  // ── Statement of Account ──
  const handleOpenStatementOfAccount = async () => {
    if (!loan) return;
    setSoaOpen(true);
    setSoaLoading(true);
    setSoaDoc(null);
    try {
      // The Reports screen's own Statement of Account, loaded on open so the
      // report builders stay out of this page's bundle. Every figure in it is
      // the server's; a total the server did not send shows a dash.
      const [res, { buildStatementOfAccountDoc }] = await Promise.all([
        reportService.statementOfAccount(loan.id),
        import("@/app/(app)/reports/_lib/report-builders"),
      ]);
      const payload = res && typeof res === "object" && "data" in (res as Record<string, unknown>)
        ? (res as { data: unknown }).data
        : res;
      setSoaDoc(buildStatementOfAccountDoc(payload ?? {}, { from: "", to: todayISO() }));
    } catch {
      toast.error("We couldn't load the statement of account. Please try again.");
      setSoaDoc(null);
    } finally {
      setSoaLoading(false);
    }
  };

  // ── Printable documents ──
  //
  // Every document below is built by the shared printables catalog — the same
  // builders `/printables` uses — so a template fix reaches this page without a
  // second implementation to keep in step.
  //
  // What used to sit here was an API call guarded on `apiData.borrower_name`, a
  // key the disclosure/promissory-note endpoints have never returned, plus a
  // ~120-line inline reconstruction of the loan for when that guard "failed".
  // The guard was always false, so the reconstruction was the only path that
  // ever ran. The catalog's builders degrade to a blank, printable form on a
  // failed request, which is that failsafe done once and tested.

  // A release voucher records a disbursement that has happened, and a demand
  // letter presupposes arrears. Outside those states the entry is shown but
  // disabled with the reason on it — hiding it only makes staff hunt for it.
  const isDisbursed = hasServerLoanData;
  const isInArrears =
    loan.status === "past_due" ||
    loan.status === "defaulted" ||
    (loanSummary?.overdue_amount ?? 0) > 0;
  const printUnavailable: Partial<Record<PrintableId, string>> = {
    ...(isDisbursed
      ? {}
      : { release_voucher: "Available once the loan is released" }),
    ...(isInArrears
      ? {}
      : { demand_letter: "Available once the loan falls past due" }),
  };


  const displayStatus = loanDisplayStatus(loan);
  // The number the loan is shown by (an imported loan's Loan No. from the
  // file, which has no LN- number), and whether it came in by Data Import.
  const loanNumber = loanNumberLabel(loan);
  const loanIsImported = isImportedLoan(loan);
  const loanIsRegistered = isRegisteredExistingLoan(loan);
  // The approver only names a step while the loan is under approval; at approved
  // the label comes from the pending Release step. Past Due is the server's.
  const headerStatusBadge = (
    <Badge
      variant="outline"
      className={cn("text-sm px-3 py-1", LOAN_STATUS_COLORS[displayStatus])}
    >
      {loanStatusLabel(
        displayStatus,
        currentStep?.name ?? loan.current_approver,
        currentStep ? currentStep.status_label : loan.current_status_label,
      )}
    </Badge>
  );

  return (
    <PageFill>
      {/* Header */}
      <div className="space-y-4">
        <Link
          href="/loans"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Loans
        </Link>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            {loanNumber !== loan.application_number && (
              <div className="flex items-center gap-2 mb-1">
                <span className="font-mono text-xl font-bold text-brand-orange">
                  {loanNumber}
                </span>
                {headerStatusBadge}
              </div>
            )}
            <div className="flex items-center gap-3 flex-wrap">
              <span className={cn(
                "font-mono font-semibold",
                loanNumber !== loan.application_number ? "text-sm text-muted-foreground" : "text-lg text-brand-orange"
              )}>
                {loan.application_number}
              </span>
              {loanNumber === loan.application_number && headerStatusBadge}
            </div>
            <p className="text-lg text-foreground">{loanBorrowerName}</p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:self-start">
            {canSendBackApproved(loan) && (
              <Button
                variant="outline"
                onClick={() => setSendBackApprovedOpen(true)}
                className="w-full sm:w-auto"
              >
                <Undo2 className="mr-2 h-4 w-4" />
                Send back for approval
              </Button>
            )}
            {/* Shown to everyone on a loan that can be extended; disabled, with
                the reason, for a role without loans:extend, as Void is. */}
            {isOneMonthTermLoan &&
              ["released", "ongoing", "current", "past_due"].includes(loan.status) &&
              (loanTotalOutstanding ?? 0) > 0 && (
                <PermissionButton
                  permission={LOAN_EXTEND_GATE.permission}
                  tooltip={LOAN_EXTEND_GATE.tooltip}
                  wrapperClassName="w-full sm:w-auto"
                  onClick={() => {
                    setExtendInterestOption("pay");
                    setExtendPreviewRound((round) => round + 1);
                    setExtendOpen(true);
                  }}
                  className="w-full sm:w-auto bg-brand-blue text-brand-blue-foreground shadow-sm hover:bg-brand-blue-dark hover:shadow-md transition-all"
                >
                  <CalendarPlus className="mr-2 h-4 w-4" />
                  Extend Loan
                </PermissionButton>
              )}
          </div>
        </div>
      </div>

      {/* The header stays put; the loan's cards scroll under it. Dialogs sit
          outside the box. */}
      <ScrollBox className="space-y-6 p-px">
        {/* Reprint after a change: a printed document's terms no longer match
            the loan, so the signed copy is out of date until it is printed
            again. The server says which; Release waits until then. */}
        {reprintNoticeText !== null && (
          <Card
            role="alert"
            className="border-amber-300 bg-amber-50/50 dark:border-amber-700 dark:bg-amber-900/10"
          >
            <CardContent className="py-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="flex-1 space-y-1">
                  <p className="font-semibold text-amber-700 dark:text-amber-400">
                    Print again before release
                  </p>
                  <p className="text-sm text-amber-700/80 dark:text-amber-300/80">{reprintNoticeText}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        <LoanCollateralsCard
          loanId={loan.id}
          summary={loan.collateral_summary ?? null}
        />

        {/* The chain is over for `rejected` and `void` loans — a voided draft used
            to keep rendering its orphaned chain, complete with a "pending" step on
            a loan struck from the record. While the chain is loading or
            unreadable the card still renders, saying which: an empty card would
            read as "nobody has approved anything". */}
        {!isApprovalChainHidden(loan.status) &&
          (approvalLoading ||
            approvalUnavailable ||
            approvalSteps.length > 0 ||
            // A DRAFT has no chain yet — it is seeded on submit — but the only
            // "Submit for Approval" control lives inside this card, so suppressing
            // it here left a draft with no way into the chain at all: the chain
            // seeds on submit, and submit needed the chain. Any draft not
            // auto-submitted by /loans/new was unrecoverable.
            loan.status === "draft" ||
            // Past draft the rows should exist. Empty here means they are
            // missing, not unwritten — say so rather than rendering nothing,
            // which reads as "this loan has no approval process".
            loanShouldHaveAChain(loan.status)) && (
          <Collapsible open={approvalStepsOpen} onOpenChange={setApprovalStepsOpen}>
            <Card id={APPROVAL_CARD_ID} className="scroll-mt-4">
              <CardHeader className="cursor-pointer select-none hover:bg-muted/30 transition-colors">
                <CollapsibleTrigger className="w-full text-left group/trigger">
                  <CardTitle className="text-sm font-medium flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
                    Loan Approval Process
                    <Badge variant="outline" className="text-xs font-normal">
                      {approvalChipLabel({
                        loading: approvalLoading,
                        unavailable: approvalUnavailable,
                        allApproved: allStepsApproved,
                        currentStepIndex,
                        stepCount: approvalSteps.length,
                        status: loan.status,
                        imported: loanIsImported,
                        registered: loanIsRegistered,
                        registeredLabel: registrationSourceLabel(loan),
                      })}
                    </Badge>
                    <ChevronDown className="ml-auto h-4 w-4 text-muted-foreground transition-transform group-aria-expanded/trigger:rotate-180 shrink-0" />
                  </CardTitle>
                </CollapsibleTrigger>
                {approvalRounds.length > 0 && (
                  <p className="text-xs text-muted-foreground mt-1">
                    Revision {approvalRounds.length + 1} — previously sent back{" "}
                    {approvalRounds.length} time{approvalRounds.length !== 1 ? "s" : ""}
                  </p>
                )}
              </CardHeader>
              <CollapsibleContent>
                <CardContent className="space-y-5">
              {approvalLoading && (
                <div
                  className="flex items-center gap-2 text-xs text-muted-foreground"
                  role="status"
                  aria-live="polite"
                >
                  <Spinner className="h-4 w-4" />
                  Loading the approval chain&hellip;
                </div>
              )}

              {/* An imported loan was approved in the cooperative's own records
                  before it came in, so it has no chain here: say so, instead of
                  "Approval chain unavailable" (finish run round 7). */}
              {!approvalLoading && loanIsImported && approvalSteps.length === 0 && (
                <div className="rounded-lg border border-dashed bg-muted/30 p-3 flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                  <div className="text-xs">
                    <p className="font-medium">{loanIsRegistered ? registeredApprovalTitle(loan) : IMPORTED_APPROVAL_TITLE}</p>
                    <p className="text-muted-foreground mt-0.5">
                      {loanIsRegistered ? registeredApprovalNote(loan) : importedApprovalNote(loan)}
                    </p>
                    {/* A registered loan with no Lendy activity can be voided
                        (backend Wave 2); the server refuses any other in words. */}
                    {offersRegisteredVoid(loan, canVoidLoan) && (
                      <Button
                        variant="destructive"
                        size="sm"
                        className="mt-2"
                        disabled={actionLoading}
                        onClick={() => setRegisteredVoidOpen(true)}
                      >
                        <Ban className="mr-2 h-4 w-4" />
                        Void Loan
                      </Button>
                    )}
                  </div>
                </div>
              )}

              {/* The read failed — 404 while the endpoint is still shipping, or a
                  loan whose chain was never seeded. Says so rather than drawing a
                  chain from `loans.status`: a chain assembled in the browser is a
                  claim about who signed off that nobody can check, which is the
                  whole reason this moved off localStorage. */}
              {!approvalLoading && !loanIsImported && approvalUnavailable && (
                <div className="rounded-lg border border-dashed bg-muted/30 p-3 flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                  <div className="text-xs">
                    <p className="font-medium">Approval chain unavailable</p>
                    <p className="text-muted-foreground mt-0.5">
                      We couldn&rsquo;t load the approval steps for this loan. Reload the
                      page to try again — approvals are recorded on the server, so
                      nothing has been lost.
                    </p>
                  </div>
                </div>
              )}

              {/* A draft has no chain yet — it is seeded on submit — so this is
                  the one place Submit for Approval can live. It used to sit inside
                  the active-step panel, which needs a `currentStep` that a draft
                  by definition does not have, so the card was suppressed and the
                  loan had no way in. */}
              {!approvalLoading && !approvalUnavailable && approvalSteps.length === 0
                && loan.status === "draft" && (
                <div className="rounded-lg border border-dashed bg-muted/30 p-3 space-y-3">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                    <div className="text-xs">
                      <p className="font-medium">Not yet submitted</p>
                      <p className="text-muted-foreground mt-0.5">
                        The approval chain is created when this loan is submitted for
                        approval. Nobody can sign off on it until then.
                      </p>
                    </div>
                  </div>
                  {canSubmitDraft && (
                    <ForwardToPicker
                      key={`forward-${loan.id}-draft`}
                      loanId={loan.id}
                      stepKey={forwardKey}
                      readCandidates={readForwardCandidates}
                      value={forwardTo}
                      onChange={handleForwardChange}
                      disabled={stepActionLoading}
                      error={forwardErrorMessage}
                    />
                  )}
                  {/* Void and Edit live in the submit-step panel below, which a
                      never-submitted draft never reaches — so without these the
                      draft could not be submitted, edited OR voided from its own
                      page. */}
                  <div className={APPROVAL_ACTIONS_ROW}>
                    {canVoidLoan && (
                      <Button
                        variant="destructive"
                        size="sm"
                        className="w-full sm:w-auto"
                        disabled={actionLoading}
                        onClick={handleVoidLoan}
                      >
                        <Ban className="mr-2 h-4 w-4" />
                        Void Loan
                      </Button>
                    )}
                    {canEditLoanApplication && loan && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full sm:w-auto"
                        disabled={stepActionLoading}
                        nativeButton={false}
                        render={<Link href={`/loans/new?edit=${loan.id}`} />}
                      >
                        <Pencil className="mr-2 h-4 w-4" />
                        Edit Loan Application
                      </Button>
                    )}
                    {canSubmitDraft && (
                      <Button
                        size="sm"
                        className="w-full sm:w-auto bg-brand-orange text-brand-orange-foreground hover:bg-brand-orange-dark"
                        disabled={stepActionLoading}
                        onClick={handleStepSubmit}
                      >
                        {stepActionLoading ? "Submitting…" : "Submit for Approval"}
                      </Button>
                    )}
                  </div>
                </div>
              )}

              {/* Past draft, the rows should already exist. Empty means missing,
                  not unwritten. The server answers 200 with empty arrays either
                  way, so the hook cannot tell them apart — the loan's own status
                  is what distinguishes them. */}
              {!approvalLoading && !loanIsImported && !approvalUnavailable && approvalSteps.length === 0
                && loanShouldHaveAChain(loan.status) && (
                <div className="rounded-lg border border-dashed bg-muted/30 p-3 flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                  <div className="text-xs">
                    <p className="font-medium">Approval chain unavailable</p>
                    <p className="text-muted-foreground mt-0.5">
                      This loan is {LOAN_STATUS_LABELS[displayStatus] ?? displayStatus}, but its approval
                      steps could not be found. Approvals are recorded on the server —
                      ask an administrator to check this loan rather than re-approving
                      it.
                    </p>
                  </div>
                </div>
              )}

              {/* Horizontal progress tracker — every step at a glance.
                  The step awaiting action is marked with an orange ring. */}
              {approvalSteps.length > 0 && (
              <div className="rounded-lg border bg-muted/20 p-3">
                <div className="flex items-center gap-1 overflow-x-auto pb-1">
                  {approvalChain.map((item, itemIndex) => {
                    const isLast = itemIndex === approvalChain.length - 1;
                    if (item.type === "left_out") {
                      return (
                        <div key={item.key} className="flex items-center shrink-0">
                          <LeftOutStepChip name={item.name} description={item.description} />
                          {!isLast && <div className="h-0.5 w-4 mx-0.5 shrink-0 bg-muted" />}
                        </div>
                      );
                    }
                    const { step, position: i } = item;
                    const state = approvalStepState(step.status);
                    const isCurrent = state === "current";
                    const isDone = state === "done";
                    const isSentBack = state === "sent_back";
                    // Closed when the loan was voided: neutral, never the waiting circle.
                    const isCancelled = state === "cancelled";
                    return (
                      <div
                        key={`mini-${step.index}`}
                        className="flex items-center shrink-0"
                      >
                        <div className="flex flex-col items-center gap-1 min-w-[68px]">
                          <div
                            className={cn(
                              "h-7 w-7 rounded-full flex items-center justify-center shrink-0 text-white text-[10px] font-semibold transition-all",
                              isCurrent && "bg-brand-orange ring-4 ring-brand-orange/20 scale-110",
                              isDone && "bg-green-600",
                              isSentBack && "bg-red-500",
                              isCancelled && "border border-dashed border-muted-foreground/40 bg-background text-muted-foreground",
                              state === "waiting" && "bg-muted text-muted-foreground"
                            )}
                          >
                            {isDone ? (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            ) : isCancelled ? (
                              <CircleSlash className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : isSentBack ? (
                              <XCircle className="h-3.5 w-3.5" />
                            ) : isCurrent ? (
                              step.kind === "submit" ? (
                                <Send className="h-3.5 w-3.5" />
                              ) : step.kind === "release" ? (
                                <Unlock className="h-3.5 w-3.5" />
                              ) : (
                                <Clock className="h-3.5 w-3.5" />
                              )
                            ) : (
                              <span>{i + 1}</span>
                            )}
                          </div>
                          <span
                            className={cn(
                              "text-[10px] text-center leading-tight font-medium",
                              isCurrent && "text-brand-orange",
                              isDone && "text-green-700",
                              isSentBack && "text-red-700",
                              (isCancelled || state === "waiting") && "text-muted-foreground"
                            )}
                          >
                            {step.name}
                            {isCancelled && (
                              <span className="block font-normal">
                                Cancelled
                              </span>
                            )}
                            {!isCancelled && assignedToText(step) && (
                              <span className="block font-normal text-muted-foreground">
                                {assignedToText(step)}
                              </span>
                            )}
                          </span>
                        </div>
                        {!isLast && (
                          <div
                            className={cn(
                              "h-0.5 w-4 mx-0.5 shrink-0 transition-colors",
                              isDone ? "bg-green-600" : "bg-muted"
                            )}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
                {leftOutSteps.length > 0 && (
                  <ul className="mt-2 space-y-0.5 border-t pt-2 text-[11px] text-muted-foreground">
                    {leftOutSteps.map((item) => (
                      <li key={item.key}>{item.description}</li>
                    ))}
                  </ul>
                )}
              </div>
              )}

              {/* Previous revision rounds (collapsed summary) */}
              {approvalRounds.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                    Previous Revisions
                  </p>
                  {approvalRounds.map((round) => {
                    // Any step kind can close a round, a release step included
                    // (an approved restructure sent back before release).
                    const view = revisionRoundView(round);
                    return (
                      <div
                        key={round.round}
                        className="rounded-lg border border-dashed bg-muted/30 p-3"
                      >
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <Badge variant="outline" className="text-[10px] h-4 px-1.5">
                            Round {round.round}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {view.heading} ·{" "}
                            {round.sent_back_at ? formatDateTime(round.sent_back_at) : "—"}
                          </span>
                        </div>
                        {view.remarks !== null && (
                          <p className="text-xs italic text-muted-foreground pl-2 border-l-2 border-red-400/40 mb-2">
                            &ldquo;{view.remarks}&rdquo;
                          </p>
                        )}
                        <div className="flex flex-wrap gap-1">
                          {view.badges.map((badge) => (
                            <Badge
                              key={badge.key}
                              variant="outline"
                              className={cn(
                                "text-[10px] h-4 px-1.5",
                                badge.outcome === "approved"
                                  ? "bg-green-500/10 text-green-700 border-green-500/30"
                                  : "bg-red-500/10 text-red-700 border-red-500/30"
                              )}
                            >
                              {badge.text}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {/* Current step action panel — matches the original screenshot
                  design. Phase header (DRAFT / APPROVAL CHAIN / RELEASE) above,
                  then the orange-bordered step card with inline "You are acting
                  as X" section, remarks textarea, and action buttons. */}
              {currentStep && canActOnCurrentStep && (
                <div>
                  {/* Phase header */}
                  <div className="flex items-center gap-2 mb-2">
                    <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                      {currentStep.kind === "submit"
                        ? "Draft Preparation"
                        : currentStep.kind === "release"
                          ? "Release"
                          : "Approval Chain"}
                    </p>
                    <div className="flex-1 h-px bg-border" />
                  </div>

                  {/* Step card with orange border */}
                  <div className="rounded-lg border border-brand-orange/40 bg-brand-orange/5 overflow-hidden">
                    {/* Header row */}
                    <div className="flex items-center gap-3 p-3">
                      <div className="h-9 w-9 rounded-full bg-brand-orange text-white flex items-center justify-center shrink-0">
                        {currentStep.kind === "submit" ? (
                          <Send className="h-4 w-4" />
                        ) : currentStep.kind === "release" ? (
                          <Unlock className="h-4 w-4" />
                        ) : (
                          <Clock className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-bold">{currentStep.name}</p>
                          <Badge
                            variant="outline"
                            className="text-[10px] px-1.5 py-0 h-4 bg-brand-orange/10 text-brand-orange border-brand-orange/30"
                          >
                            Pending your action
                          </Badge>
                          {currentStepIsMine && (
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1.5 py-0 h-4"
                            >
                              Forwarded to you
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Divider */}
                    <div className="h-px bg-brand-orange/20" />

                    {/* Action body */}
                    <div className="p-4 space-y-3">
                      <div>
                        <p className="text-xs font-semibold">
                          You are acting as{" "}
                          <span className="text-brand-orange">{currentStep.name}</span>
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Signed in as {currentUserDisplayName}
                          {currentStep.kind === "submit" &&
                            " — submit the draft to forward it to the Manager for approval."}
                          {currentStep.kind === "approve" &&
                            (!isConfirmationStep && nextStep
                              ? ` — on approve, the loan will be forwarded to ${
                                  nextStep.name
                                }.${
                                  sendBackTargets.length > 1
                                    ? " You may send it back to any earlier step for revision."
                                    : " Send back for revision to return it to the Loan Processor."
                                }`
                              : ` — this is the final approver. Approve to forward for release${
                                  sendBackTargets.length > 1
                                    ? ", or send the loan back to any earlier step for revision."
                                    : "."
                                }`)}
                          {/* While Release is held for a reprint, it says the release waits. */}
                          {currentStep.kind === "release" && ` — ${releaseStepInstruction(outdatedDocuments)}`}
                        </p>
                        {showsApprovalEdit && (
                          <p className="text-xs text-muted-foreground mt-1">
                            You can edit the loan&rsquo;s amount, rate, term and payment schedule here
                            before you approve or forward it. Every change is recorded in the audit trail.
                          </p>
                        )}
                        {!clientCanActOnCurrentStep && (
                          <p
                            className="text-xs text-amber-700 dark:text-amber-400 mt-1"
                            role="status"
                          >
                            {currentStepForwardedElsewhere ? (
                              <>
                                This step was forwarded to{" "}
                                <span className="font-medium">{currentStep.assigned_to?.name}</span>
                                , so the actions below are disabled.
                              </>
                            ) : (
                              <>
                                Your signed-in roles don&rsquo;t include{" "}
                                <span className="font-medium">{roleLabel(currentStep.role)}</span>
                                , so the actions below are disabled. Sign in again if your
                                access changed recently.
                              </>
                            )}
                          </p>
                        )}
                      </div>

                      {currentStep.kind !== "release" && (
                        <div className="space-y-1.5">
                          <Label htmlFor="current-step-remarks" className="text-xs">
                            {currentStep.kind === "submit"
                              ? "Processing notes (optional)"
                              : "Remarks"}{" "}
                            <span className="text-muted-foreground font-normal">
                              {currentStep.kind === "approve"
                                ? "(required for send-back)"
                                : ""}
                            </span>
                          </Label>
                          <Textarea
                            id="current-step-remarks"
                            placeholder={
                              currentStep.kind === "submit"
                                ? "Any notes for the approvers..."
                                : `${currentStep.name}: enter your remarks...`
                            }
                            value={stepRemarks}
                            onChange={(e) => setStepRemarks(e.target.value)}
                            className="min-h-[80px] text-sm bg-background"
                          />
                        </div>
                      )}

                      {currentStep.kind === "approve" && signOffErrorMessage && (
                        <div
                          className="rounded-md border border-red-200 bg-red-50 p-2.5 flex items-start gap-2 text-xs text-red-700 dark:border-red-800/40 dark:bg-red-900/10 dark:text-red-400"
                          role="alert"
                        >
                          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                          <p>{signOffErrorMessage}</p>
                        </div>
                      )}

                      {currentStep.kind !== "release" && clientCanActOnCurrentStep && (
                        <ForwardToPicker
                          key={`forward-${loan.id}-${currentStep.id}`}
                          loanId={loan.id}
                          stepKey={forwardKey}
                          readCandidates={readForwardCandidates}
                          value={forwardTo}
                          onChange={handleForwardChange}
                          disabled={stepActionLoading}
                          error={forwardErrorMessage}
                        />
                      )}

                      <div className={APPROVAL_ACTIONS_ROW}>
                        {currentStep.kind === "submit" && (
                          <>
                            {canVoidLoan && (
                              <Button
                                variant="destructive"
                                size="sm"
                                className="w-full sm:w-auto"
                                disabled={actionLoading}
                                onClick={handleVoidLoan}
                              >
                                <Ban className="mr-2 h-4 w-4" />
                                Void Loan
                              </Button>
                            )}
                            {canEditLoanApplication && loan && (
                              <Button
                                variant="outline"
                                size="sm"
                                className="w-full sm:w-auto"
                                disabled={stepActionLoading}
                                nativeButton={false}
                                render={<Link href={`/loans/new?edit=${loan.id}`} />}
                              >
                                <Pencil className="mr-2 h-4 w-4" />
                                Edit Loan Application
                              </Button>
                            )}
                            <Button
                              size="sm"
                              className="w-full sm:w-auto bg-brand-orange text-brand-orange-foreground hover:bg-brand-orange-dark"
                              onClick={handleStepSubmit}
                              disabled={stepActionLoading || !clientCanActOnCurrentStep}
                            >
                              <Send className="mr-2 h-4 w-4" />
                              Submit for Approval
                            </Button>
                          </>
                        )}
                        {currentStep.kind === "approve" && (
                          <>
                            {/* 32 px, like the send-back select in the same row. */}
                            {showsApprovalEdit && (
                              <Button
                                variant="outline"
                                className="w-full sm:w-auto"
                                disabled={stepActionLoading}
                                nativeButton={false}
                                render={<Link href={approvalEditHref(loan.id)} />}
                              >
                                <Pencil className="mr-2 h-4 w-4" />
                                Edit Loan
                              </Button>
                            )}
                            {sendBackTargets.length > 1 && (
                              <div className="flex items-center gap-2 w-full sm:w-auto">
                                <Label
                                  htmlFor="send-back-target"
                                  className="text-xs text-muted-foreground whitespace-nowrap"
                                >
                                  Send back to
                                </Label>
                                <Select
                                  items={sendBackTargetItems}
                                  value={String(sendBackTargetIndex)}
                                  onValueChange={(v) =>
                                    setSendBackTargetIndex(Number(v))
                                  }
                                  disabled={stepActionLoading}
                                >
                                  <SelectTrigger
                                    id="send-back-target"
                                    className="w-full sm:w-[180px] text-xs"
                                  >
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {sendBackTargets.map((t) => (
                                      <SelectItem
                                        key={t.index}
                                        value={String(t.index)}
                                      >
                                        {t.name}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                            )}
                            <Button
                              variant="outline"
                              className="w-full sm:w-auto border-red-500/30 text-red-700 hover:bg-red-50 dark:text-red-400"
                              onClick={() =>
                                handleStepSendBack(
                                  sendBackTargets.length > 1
                                    ? sendBackTargetIndex
                                    : sendBackTargets[0]?.index ?? 0
                                )
                              }
                              disabled={
                                stepActionLoading ||
                                !stepRemarks.trim() ||
                                !clientCanActOnCurrentStep ||
                                sendBackTargets.length === 0
                              }
                            >
                              <XCircle className="mr-2 h-4 w-4" />
                              Send Back for Revision
                            </Button>
                            <Button
                              ref={approveButtonRef}
                              className="w-full sm:w-auto bg-green-600 text-white hover:bg-green-700"
                              onClick={openApproveConfirm}
                              disabled={
                                stepActionLoading || !clientCanActOnCurrentStep || approvingCurrentStep
                              }
                              focusableWhenDisabled
                            >
                              <CheckCircle2 className="mr-2 h-4 w-4" />
                              {isConfirmationStep ? "Confirm & Forward" : "Approve & Forward"}
                            </Button>
                          </>
                        )}
                        {currentStep.kind === "release" && (
                          <DisabledReason reason={releaseHeldReason} wrapperClassName="w-full sm:w-auto">
                            <Button
                              size="sm"
                              className="w-full sm:w-auto bg-brand-orange text-brand-orange-foreground hover:bg-brand-orange-dark"
                              onClick={handleStepRelease}
                              disabled={stepActionLoading || !clientCanActOnCurrentStep || releaseHeldReason !== null}
                            >
                              <Unlock className="mr-2 h-4 w-4" />
                              Release Loan
                            </Button>
                          </DisabledReason>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* "Not your turn" message — current step exists but current user lacks the required role */}
              {currentStep && !canActOnCurrentStep && (
                <div className="rounded-lg border bg-muted/40 p-3">
                  <div className="flex items-start gap-2">
                    <Clock className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                    <div className="text-xs">
                      <p className="font-medium">
                        Waiting for{" "}
                        {currentStep.assigned_to
                          ? `${currentStep.assigned_to.name} (${currentStep.name})`
                          : currentStep.name}{" "}
                        {currentStep.kind === "submit"
                          ? "to submit the draft"
                          : currentStep.kind === "release"
                            ? waitingForReleasePhrase(outdatedDocuments)
                            : "to approve"}
                      </p>
                      <p className="text-muted-foreground mt-0.5">
                        {currentStep.assigned_to ? (
                          <>
                            This step was forwarded to{" "}
                            <span className="font-medium">{currentStep.assigned_to.name}</span>
                            , who acts on it with the{" "}
                            <span className="font-medium">{roleLabel(currentStep.role)}</span>{" "}
                            role. You are signed in as{" "}
                          </>
                        ) : (
                          <>
                            Only users with the{" "}
                            <span className="font-medium">{roleLabel(currentStep.role)}</span>{" "}
                            role can act on this step. You are signed in as{" "}
                          </>
                        )}
                        {currentUserDisplayName}
                        {currentUser?.roles && currentUser.roles.length > 0
                          ? ` (${currentUser.roles.map((role) => roleLabel(role)).join(", ")})`
                          : " (no role assigned)"}
                        .
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Ready for release, or, while Release is held for a reprint, waiting
                  on it: one line, from the same list as the button. */}
              {releaseReady === "ready" && (
                <div className="rounded-lg border border-green-200 bg-green-50 p-3 flex items-start gap-2 dark:border-green-800/40 dark:bg-green-900/10">
                  <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 shrink-0" />
                  <p className="text-sm text-green-700 dark:text-green-400">
                    All approvers have signed off. The loan is ready for release.
                  </p>
                </div>
              )}
              {releaseReady === "waiting_for_reprint" && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 flex items-start gap-2 dark:border-amber-700 dark:bg-amber-900/10">
                  <AlertTriangle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
                  <p className="text-sm text-amber-700 dark:text-amber-400">
                    {waitingForReprintLine(outdatedDocuments)}
                  </p>
                </div>
              )}
                </CardContent>
              </CollapsibleContent>
            </Card>
          </Collapsible>
        )}

        {loan.status === "rejected" && (
          <Card>
            <CardContent className="pt-6">
              <div className="rounded-lg border border-red-200 bg-red-50 p-4 space-y-2">
                <div className="flex items-center gap-2">
                  <Ban className="h-5 w-5 text-red-600" />
                  <span className="font-semibold text-red-700">
                    Loan Rejected
                  </span>
                </div>
                <p className="text-sm text-red-600">
                  Rejected by{" "}
                  <span className="font-medium">{loan.rejected_by ?? "—"}</span> on{" "}
                  {loan.rejected_at ? formatDateTime(loan.rejected_at) : "N/A"}
                </p>
                {loan.rejection_remarks && (
                  <p className="text-sm text-red-600 italic">
                    &ldquo;{loan.rejection_remarks}&rdquo;
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Policy Exception Banner */}
        {loan.policy_exception && (
          <Card className="border-amber-300 bg-amber-50/50 dark:border-amber-700 dark:bg-amber-900/10">
            <CardContent className="py-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="flex-1 space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-amber-700 dark:text-amber-400">Policy Exception</span>
                    <Badge variant="outline" className="bg-amber-500/10 text-amber-700 border-amber-500/30 text-xs">
                      Full BOD Approval Required
                    </Badge>
                  </div>
                  {loan.policy_exception_details && (
                    <p className="text-sm text-amber-700/80 dark:text-amber-300/80">
                      {loan.policy_exception_details}
                    </p>
                  )}
                  {loan.policy_exception_letter && (
                    <a
                      href={loan.policy_exception_letter}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs text-brand-orange hover:underline"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      View Policy Exception Letter
                    </a>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Loan Details Cards */}
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Card 1: Loan Information */}
          <CollapsibleCard
            title="Loan Information"
            icon={<FileText className="h-4 w-4 text-muted-foreground" />}
            contentClassName="space-y-4"
          >
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-muted-foreground">
                    Application Number
                  </p>
                  <p className="text-sm font-medium font-mono">
                    {loan.application_number}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Loan Product</p>
                  <p className="text-sm font-medium">
                    {loanProductName || "N/A"}
                  </p>
                </div>
                {fileLoanNo && (
                  <div className="col-span-2">
                    <p className="text-xs text-muted-foreground">{loanIsRegistered ? REGISTERED_LOAN_NO_LABEL : IMPORTED_LOAN_NO_LABEL}</p>
                    <p className="text-sm font-medium font-mono break-all">{fileLoanNo}</p>
                  </div>
                )}
                {loan.purpose && (
                  <div className="col-span-2">
                    <p className="text-xs text-muted-foreground">Purpose</p>
                    <p className="text-sm font-medium">{loan.purpose}</p>
                  </div>
                )}
              </div>

              <Separator />

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    Principal Amount
                    {isLocked && <Lock className="h-3 w-3 text-muted-foreground" />}
                  </p>
                  <p className="text-sm font-semibold">
                    {formatCurrency(loan.principal_amount)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    Interest Amount
                    {isLocked && <Lock className="h-3 w-3 text-muted-foreground" />}
                  </p>
                  <p className="text-sm font-semibold">
                    {loanInterestAmount === null ? "—" : formatCurrency(loanInterestAmount)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    Interest Rate
                    {isLocked && <Lock className="h-3 w-3 text-muted-foreground" />}
                  </p>
                  <p className="text-sm font-medium">
                    {rateWithPeriod(loan.interest_rate, loan.interest_rate_frequency)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    Interest Type
                    {isLocked && <Lock className="h-3 w-3 text-muted-foreground" />}
                  </p>
                  <p className="text-sm font-medium">
                    {loanInterestType ? interestMethodLabel(loanInterestType) : "N/A"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    Term
                    {isLocked && <Lock className="h-3 w-3 text-muted-foreground" />}
                  </p>
                  <p className="text-sm font-medium">
                    {loanTermLabel}
                  </p>
                </div>
                {(loan.scb_amount ?? 0) > 0 && (
                  <div>
                    <p className="text-xs text-muted-foreground">
                      Share Capital Build-Up
                    </p>
                    <p className="text-sm font-semibold">
                      {storedSchedule.length > 0
                        ? currencyOrDash(storedScheduleTotals.shareCapitalBuildUp)
                        : "—"}
                    </p>
                  </div>
                )}
                <div>
                  <p className="text-xs text-muted-foreground">
                    Payment Frequency
                  </p>
                  <p className="text-sm font-medium">
                    {(PAYMENT_FREQUENCY_LABELS[loanFrequency as keyof typeof PAYMENT_FREQUENCY_LABELS] ?? loanFrequency) || "N/A"}
                  </p>
                </div>
                {/* The penalty terms the loan was created with, from the server. */}
                {penaltyConfigs && (
                  <div>
                    <p className="text-xs text-muted-foreground">Penalty</p>
                    <PenaltyTerms loan={loan} className="font-medium" />
                  </div>
                )}
              </div>

              <Separator />

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-muted-foreground">Total Payable</p>
                  <p className="text-sm font-semibold">
                    {currencyOrDash(loanTotalPayable)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Contract Total</p>
                  <p className="text-sm font-semibold">{currencyOrDash(loanContractTotal)}</p>
                </div>
                {/* A restructure pays nothing out: what is collected from the
                    member and Paid out, in place of Net Proceeds. Each figure
                    is the server's (the preview before release, the loan's
                    own after), a dash when it sent none. */}
                {proceedsFigures(!!loan.is_restructure, {
                  totalDeductions: cardPreview
                    ? cardPreview.status === "loaded"
                      ? cardPreview.preview.total_deductions
                      : null
                    : loan.total_deductions,
                  netProceeds: cardPreview
                    ? cardPreview.status === "loaded"
                      ? cardPreview.preview.net_proceeds
                      : null
                    : loan.net_proceeds,
                  restructure:
                    cardSource === "release-preview" && releasePreview.status === "loaded"
                      ? releasePreview.preview.restructure
                      : null,
                }).map((figure) => (
                  <div key={figure.label}>
                    <p className="text-xs text-muted-foreground">{figure.label}</p>
                    <p className="text-sm font-semibold">{currencyOrDash(figure.amount)}</p>
                    {cardEstimated && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Estimated until release
                      </p>
                    )}
                  </div>
                ))}
                {/* Insurance premium left unpaid at release: part of the
                    server's Total Payable, collected before anything else. */}
                {insuranceOwed !== null && (
                  <div className="col-span-2">
                    <p className="text-xs text-muted-foreground">{INSURANCE_OWED_LABEL}</p>
                    <p className="text-sm font-semibold">{formatCurrency(insuranceOwed)}</p>
                  </div>
                )}
              </div>

              <Separator />

              {/* Deductions */}
              <div className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">Deductions</p>
                  {cardEstimated && (
                    <p className="text-xs text-muted-foreground">Estimated until release</p>
                  )}
                </div>
                {/* Before release: what the release will withhold, as the server
                    works it out with the Release dialog's own code. */}
                {cardPreview ? (
                  cardPreview.status === "loaded" ? (
                    cardPreview.preview.deductions.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No fees will be withheld.</p>
                    ) : cardPreview.preview.deductions.map((item, index) => (
                      <div key={`${item.name}-${index}`} className="flex items-center justify-between gap-4">
                        <span className="text-sm text-muted-foreground">
                          {item.name}
                          {item.fee_id != null && <span className="ml-1.5 text-xs">from Fees settings</span>}
                          <FormulaSnapshot item={item} />
                        </span>
                        <span className="text-sm font-medium">{formatCurrencyExact(item.amount)}</span>
                      </div>
                    ))
                  ) : cardPreview.status === "loading" ? (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Spinner className="size-4" />
                      Getting the release figures…
                    </div>
                  ) : (
                    <div role="alert" className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm text-destructive">{cardPreview.message}</p>
                      <Button type="button" variant="outline" size="sm" onClick={reloadCardPreview}>
                        Try again
                      </Button>
                    </div>
                  )
                ) : (() => {
                  // Render every backend-computed deduction as its own line —
                  // including configured fees like "Insurance Premium" — so
                  // product-specific fees aren't silently folded into "Other".
                  const named = deductionsArray
                    .filter((d) => (d?.name ?? "").trim() && Number(d.amount ?? 0) !== 0)
                    .map((d) => ({ label: d.name as string, amount: Number(d.amount ?? 0), snapshot: d }));
                  // The server's unitemised remainder, signed; its own line when not 0.
                  const other = Number(loan.unitemised_deductions ?? 0);
                  const rows = named.length > 0
                    ? named
                    : [
                        { label: "Processing Fee", amount: loanProcessingFee },
                        { label: "Service Fee", amount: loanServiceFee },
                      ];
                  return (
                    <>
                      {rows.map((r) => (
                        <div key={r.label} className="flex items-center justify-between">
                          <span className="text-sm text-muted-foreground">
                            {r.label}
                            {"snapshot" in r && <FormulaSnapshot item={r.snapshot} />}
                          </span>
                          <span className="text-sm font-medium">{formatCurrency(r.amount)}</span>
                        </div>
                      ))}
                      {other !== 0 && (
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-muted-foreground">Other Deductions</span>
                          <span className="text-sm font-medium">{formatCurrency(other)}</span>
                        </div>
                      )}
                    </>
                  );
                })()}
                <Separator />
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">Total Deductions</span>
                  <span className="text-sm font-semibold">
                    {cardPreview
                      ? cardPreview.status === "loaded"
                        ? formatCurrencyExact(cardPreview.preview.total_deductions)
                        : "—"
                      : currencyOrDash(loan.total_deductions)}
                  </span>
                </div>
              </div>
          </CollapsibleCard>

          {/* Card 2: Borrower's Active Loans */}
          <BorrowerActiveLoans
            loans={borrowerLoans}
            loading={borrowerLoansLoading}
            truncated={borrowerLoansTruncated}
            approvalSteps={approvalSteps}
            approvalRounds={approvalRounds}
            loanStatus={loan.status}
            loan={loan}
          />

          {/* Card 3: Member & Co-Maker */}
          <Collapsible open={memberCoMakerOpen} onOpenChange={setMemberCoMakerOpen}>
            <Card>
              <CardHeader className="cursor-pointer select-none hover:bg-muted/30 transition-colors">
                <CollapsibleTrigger className="w-full text-left group/trigger">
                  <CardTitle className="text-sm font-medium flex items-center gap-2">
                    <UserCheck className="h-4 w-4 text-muted-foreground" />
                    Member & Co-Maker
                    <ChevronDown className="ml-auto h-4 w-4 text-muted-foreground transition-transform group-aria-expanded/trigger:rotate-180 shrink-0" />
                  </CardTitle>
                </CollapsibleTrigger>
              </CardHeader>
              <CollapsibleContent>
                <CardContent className="space-y-4">
              <div>
                <p className="text-xs text-muted-foreground">Member</p>
                <p className="text-sm font-medium">
                  {loanBorrowerName || "N/A"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">
                  Co-Maker{loanCoMakers.length > 1 ? "s" : ""}
                </p>
                {loanCoMakers.length === 0 ? (
                  <p className="text-sm font-medium">None</p>
                ) : (
                  <ul className="space-y-0.5">
                    {loanCoMakers.map((cm) => (
                      <li key={cm.id} className="text-sm font-medium">
                        {coMakerName(cm) || "—"}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <Separator />
              <div>
                <div className="flex items-center justify-between mb-1">
                  <p className="text-xs text-muted-foreground">Account Officer (AO)</p>
                  {!aoEditing && canUpdateLoan && (
                    <button
                      type="button"
                      onClick={() => setAoEditing(true)}
                      className="text-xs text-brand-orange hover:underline flex items-center gap-1"
                    >
                      <Pencil className="h-3 w-3" />
                      {loan.account_officer_id ? "Change" : "Assign"}
                    </button>
                  )}
                </div>
                {aoEditing ? (
                  <div className="space-y-2">
                    <StaffPicker
                      aria-label="Account officer"
                      value={loan.account_officer ?? null}
                      onChange={(officer) => {
                        if (officer) handleSaveAO(officer.id);
                      }}
                      disabled={aoSaving}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setAoEditing(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <p className="text-sm font-medium">
                    {loan.account_officer?.full_name ?? "Not assigned"}
                  </p>
                )}
              </div>
                </CardContent>
              </CollapsibleContent>
            </Card>
          </Collapsible>

          {/* Share Capital — current balance for the loan's member */}
          <ShareCapitalCard
            borrowerId={loan.borrower?.id ?? loan.borrower_id ?? null}
            version={shareCapitalVersion}
          />

          {/* Auto-Pay Status Card: the loans the backend's toggle accepts
              (Loan::ACTIVE_STATUSES, released and ongoing), which both read
              "Current". */}
          {parts.autoPay && ["released", "ongoing", "current"].includes(loan.status) && (
            <CollapsibleCard
              title="Auto-Pay"
              headerExtra={
                loan.auto_pay_enabled ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:border-blue-800 dark:bg-blue-950/20 dark:text-blue-300">
                    ● Enabled
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/50 px-2.5 py-0.5 text-xs text-muted-foreground">
                    ○ Disabled
                  </span>
                )
              }
              contentClassName="space-y-3 text-sm"
            >
                {loan.auto_pay_enabled && (
                  <>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">CBS Reference</span>
                      <span className="font-mono font-medium">
                        {loan.auto_pay_cbs_reference ?? "—"}
                      </span>
                    </div>
                    {loan.auto_pay_enabled_at && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Enabled on</span>
                        <span>{formatDate(loan.auto_pay_enabled_at)}</span>
                      </div>
                    )}
                  </>
                )}
                <PermissionButton
                  permission="auto_pay:toggle"
                  tooltip="Turning Auto-Pay on or off needs permission to manage Auto-Pay"
                  variant="outline"
                  size="sm"
                  className="w-full"
                  wrapperClassName="w-full"
                  onClick={() => {
                    setAutoPayIsPostRelease(false);
                    setAutoPayDialogOpen(true);
                  }}
                >
                  {loan.auto_pay_enabled ? "Disable Auto-Pay" : "Enable Auto-Pay"}
                </PermissionButton>
            </CollapsibleCard>
          )}

          {/* Card 4: Workflow History */}
          <Collapsible open={workflowHistoryOpen} onOpenChange={setWorkflowHistoryOpen}>
            <Card>
              <CardHeader className="cursor-pointer select-none hover:bg-muted/30 transition-colors">
                <CollapsibleTrigger className="w-full text-left group/trigger">
                  <CardTitle className="text-sm font-medium flex items-center gap-2">
                    <Clock className="h-4 w-4 text-muted-foreground" />
                    Workflow History
                    <ChevronDown className="ml-auto h-4 w-4 text-muted-foreground transition-transform group-aria-expanded/trigger:rotate-180 shrink-0" />
                  </CardTitle>
                </CollapsibleTrigger>
              </CardHeader>
              <CollapsibleContent>
                <CardContent>
                  <WorkflowHistory loan={loan} rounds={approvalRounds} steps={approvalSteps} />
                </CardContent>
              </CollapsibleContent>
            </Card>
          </Collapsible>
        </div>

        {/* Release Details — only for released+ loans */}
        {isLocked && loan.release_date && (
          <CollapsibleCard
            icon={<Unlock className="h-4 w-4 text-cyan-600" />}
            title={
              <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                Release Details
                {loanSummary && (
                  <Badge variant="outline" className="text-[10px] bg-green-500/10 text-green-700 border-green-500/30">
                    Server-verified
                  </Badge>
                )}
              </span>
            }
            headerExtra={
              // A phone gets the short label, so the button is never cut off;
              // its name stays "Statement of Account" for screen readers.
              <Button
                variant="outline"
                size="sm"
                aria-label="Statement of Account"
                onClick={handleOpenStatementOfAccount}
              >
                <FileText className="mr-2 h-4 w-4" />
                <span className="sm:hidden">Statement</span>
                <span className="hidden sm:inline">Statement of Account</span>
              </Button>
            }
          >
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <p className="text-xs text-muted-foreground">Release Date</p>
                  <p className="text-sm font-medium">{formatDate(loan.release_date)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Release Method</p>
                  <p className="text-sm font-medium">{loanReleaseMethod.method}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Release Reference</p>
                  <p className="text-sm font-medium break-all">{loanReleaseMethod.reference}</p>
                </div>
                {loan.maturity_date && (
                  <div>
                    <p className="text-xs text-muted-foreground">Maturity Date</p>
                    <p className="text-sm font-medium">{formatDate(loan.maturity_date)}</p>
                  </div>
                )}
                <div>
                  <p className="text-xs text-muted-foreground">Next Due Date</p>
                  <p className="text-sm font-medium">
                    {(() => {
                      // Upon-maturity loans have a single payment due at maturity,
                      // so the next due date IS the maturity date — never a
                      // monthly increment off the release date.
                      const isUponMaturity =
                        loanFrequency === "upon_maturity" ||
                        loan.interest_method === "upon_maturity" ||
                        loan.interest_type === "upon_maturity";
                      const nextDue = isUponMaturity
                        ? loan.maturity_date ?? loanSummary?.next_due_date ?? loan.next_due_date
                        : loanSummary?.next_due_date ?? loan.next_due_date;
                      return nextDue ? formatDate(nextDue) : "—";
                    })()}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Outstanding Balance</p>
                  <p className="text-sm font-semibold">{currencyOrDash(loanTotalOutstanding)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Principal Balance</p>
                  <p className="text-sm font-medium">{currencyOrDash(loanPrincipalBalance)}</p>
                </div>
              </div>
              {loanSummary && (
                <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-4 pt-4 border-t">
                  <div>
                    <p className="text-xs text-muted-foreground">Total Paid</p>
                    <p className="text-sm font-medium">{currencyOrDash(loanSummary.total_repaid)}</p>
                    {totalPaidNote && <p className="text-xs text-muted-foreground">{totalPaidNote}</p>}
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Principal Paid</p>
                    <p className="text-sm font-medium">{currencyOrDash(loanSummary.principal_paid)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Interest Paid</p>
                    <p className="text-sm font-medium">{currencyOrDash(loanSummary.interest_paid)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Overdue (incl. penalty)</p>
                    <p className="text-sm font-semibold text-red-600">
                      {currencyOrDash(loanSummary.overdue_amount)}
                    </p>
                    <PenaltyMonthsNote note={summaryPenaltyNote} className="text-xs" />
                  </div>
                </div>
              )}
          </CollapsibleCard>
        )}


        {/* Amortization Schedule — collapsible, open by default. Shown for
            every loan that has a server schedule to read, rows or not: loading,
            failed and empty each say so in place of the rows. */}
        {scheduleSource !== null && (
          <Card>
            <CardHeader
              className="cursor-pointer select-none"
              onClick={() => setScheduleOpen((o) => !o)}
            >
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <FileText className="h-4 w-4 text-muted-foreground" />
                  Amortization Schedule
                  {["draft", "for_review", "approved"].includes(loan.status) && (
                    <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-yellow-700 dark:text-yellow-400 border-yellow-500/40 bg-yellow-500/10">
                      Preview
                    </Badge>
                  )}
                </CardTitle>
                <div className="flex items-center gap-2">
                  {(() => {
                    const isUponMaturity =
                      loan.frequency === "upon_maturity" ||
                      loan.interest_method === "upon_maturity" ||
                      loan.interest_type === "upon_maturity";
                    const canAutoPay =
                      isUponMaturity &&
                      ["released", "ongoing", "current", "past_due"].includes(loan.status) &&
                      (loanTotalOutstanding ?? 0) > 0;
                    if (!canAutoPay) return null;
                    return (
                      <Button
                        size="sm"
                        className="h-7 px-2.5 text-xs bg-brand-orange text-brand-orange-foreground hover:bg-brand-orange-dark"
                        onClick={(e) => {
                          e.stopPropagation();
                          setAutoPayConfirmOpen(true);
                        }}
                      >
                        <Zap className="h-3.5 w-3.5 mr-1" />
                        Auto Pay
                      </Button>
                    );
                  })()}
                  {scheduleOpen ? (
                    <ChevronUp className="h-4 w-4 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-muted-foreground" />
                  )}
                </div>
              </div>
            </CardHeader>
            {scheduleOpen && (
              <CardContent className="pt-0">
                {(() => {
                  const isReleased = hasServerLoanData;
                  const hasScb = scheduleHasScb;
                  // In place of the rows on both tabs when there are none to draw.
                  const scheduleNotice =
                    storedSchedule.length > 0 ? null : (
                      <ScheduleNotice load={scheduleLoad} loan={loan} onRetry={retrySchedule} />
                    );

                  // A restructured loan with rows left (paid ones) still shows
                  // the two write-off figures above them.
                  const scheduleTable = scheduleNotice ?? (
                    <div className="space-y-3">
                      <RestructuredBalanceFigures loan={loan} />
                      {/* Its own box at fit, so the headings and totals stay in view. */}
                      <ScrollBox className="fit:max-h-[min(32rem,calc(100dvh-23rem))]">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead className="w-12 text-center">#</TableHead>
                              <TableHead>Due Date</TableHead>
                              <TableHead className="text-right">Principal Due</TableHead>
                              <TableHead className="text-right">Interest</TableHead>
                              {hasScb && <TableHead className="text-right">Share Capital Build-Up</TableHead>}
                              <TableHead className="text-right">Total Payment</TableHead>
                              <TableHead className="text-right">Balance</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {storedSchedule.map((row) => (
                              <TableRow key={row.period}>
                                <TableCell className="text-center">{row.periodNumber ?? row.period}</TableCell>
                                <TableCell>
                                  {formatDateObj(row.dueDate)}
                                  <PenaltyMonthsNote note={row.penaltyNote} />
                                </TableCell>
                                <TableCell className="text-right">{currencyOrDash(row.principal)}</TableCell>
                                <TableCell className="text-right">{currencyOrDash(row.interest)}</TableCell>
                                {hasScb && (
                                  <TableCell className="text-right text-brand-orange">
                                    {currencyOrDash(row.shareCapitalBuildUp)}
                                  </TableCell>
                                )}
                                <TableCell className="text-right font-medium">{currencyOrDash(row.totalPayment)}</TableCell>
                                <TableCell className="text-right">{formatCurrency(row.balance)}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                          <TableFooter>
                            <TableRow>
                              <TableCell colSpan={2} className="font-semibold">Total</TableCell>
                              <TableCell className="text-right font-semibold">{currencyOrDash(storedScheduleTotals.principal)}</TableCell>
                              <TableCell className="text-right font-semibold">{currencyOrDash(storedScheduleTotals.interest)}</TableCell>
                              {hasScb && (
                                <TableCell className="text-right font-semibold text-brand-orange">
                                  {currencyOrDash(storedScheduleTotals.shareCapitalBuildUp)}
                                </TableCell>
                              )}
                              <TableCell className="text-right font-bold">{currencyOrDash(storedScheduleTotals.totalPayment)}</TableCell>
                              <TableCell />
                            </TableRow>
                          </TableFooter>
                        </Table>
                      </ScrollBox>
                    </div>
                  );

                  const balancesTable = (
                    <div className="space-y-3">
                      {loanSummary && (
                        <div className="flex flex-wrap gap-4 px-1">
                          <div>
                            <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Current Outstanding</p>
                            <p className="text-base font-bold text-brand-orange tabular-nums">
                              {currencyOrDash(loanTotalOutstanding)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Total Paid</p>
                            <p className="text-base font-bold tabular-nums">{currencyOrDash(loanSummary.total_repaid)}</p>
                            {totalPaidNote && <p className="text-xs text-muted-foreground">{totalPaidNote}</p>}
                          </div>
                          {(loanSummary.overdue_amount ?? 0) > 0 && (
                            <div>
                              <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Overdue</p>
                              <p className="text-base font-bold text-destructive tabular-nums">
                                {currencyOrDash(loanSummary.overdue_amount)}
                              </p>
                              <PenaltyMonthsNote note={summaryPenaltyNote} />
                            </div>
                          )}
                        </div>
                      )}
                      <RestructuredBalanceFigures loan={loan} />
                      <AmortizationBalanceTable loan={loan} refreshKey={loanSummary} />
                    </div>
                  );

                  if (!isReleased) return scheduleTable;

                  return (
                    <Tabs value={scheduleTab} onValueChange={(v) => setScheduleTab(String(v))} className="gap-3">
                      <TabsList>
                        <TabsTrigger value="schedule">Schedule</TabsTrigger>
                        <TabsTrigger value="balances">Amortization Balance</TabsTrigger>
                      </TabsList>
                      <TabsContent value="schedule">{scheduleTable}</TabsContent>
                      <TabsContent value="balances">{balancesTable}</TabsContent>
                    </Tabs>
                  );
                })()}
              </CardContent>
            )}
          </Card>
        )}

        {/* Loan Documents — only for approved+ loans */}
        {loan.status !== "draft" && loan.status !== "for_review" && (
          <CollapsibleCard
            title="Generated Documents"
            icon={<FileText className="h-4 w-4 text-muted-foreground" />}
          >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-muted-foreground">
                  Open a document on your cooperative&apos;s letterhead, ready to
                  print.
                </p>
                <PrintableMenu
                  subjectId={loan.id}
                  unavailable={printUnavailable}
                  ids={[
                    "disclosure_statement",
                    "promissory_note",
                    "release_voucher",
                    "amortization_schedule",
                    "demand_letter",
                  ]}
                />
              </div>
          </CollapsibleCard>
        )}

        {/* Attached documents — available for every loan, including drafts so
            the policy exception letter is reachable from the very first save. */}
        <LoanDocumentsCard loanId={loan.id} canUpload={canUpdateLoan} canDelete={canDeleteDocuments} />
        {parts.creditAssessment && <CreditAssessmentCard loanId={loan.id} status={loan.status} />}

        {/* Reminders need a schedule, so only released loans have any. */}
        {hasServerLoanData && parts.reminders && <LoanRemindersCard loanId={loan.id} />}

        {/* Ledger — shown for every status that has server-side repayment data
            (incl. current / past_due), matching the Adjustments & History card. */}
        {hasServerLoanData && (
          <CollapsibleCard
            title="Ledger"
            icon={<BookOpen className="h-4 w-4 text-muted-foreground" />}
            contentClassName="p-0"
            headerExtra={
              <>
                  {["released", "ongoing"].includes(loan.status) && (
                    <PermissionButton
                      permission={LOAN_ADJUSTMENT_CREATE_GATE.permission}
                      tooltip={LOAN_ADJUSTMENT_CREATE_GATE.tooltip}
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        // Start every adjustment from a clean form, however many
                        // have already been raised on this loan.
                        resetAdjustmentForm();
                        setCreateAdjustmentOpen(true);
                      }}
                    >
                      <Plus className="mr-1 h-3 w-3" />
                      New Adjustment
                    </PermissionButton>
                  )}
                  {canRecordPaymentOn(loan.status) && (
                    // Recording needs payments:create; an upon-maturity payment
                    // is also checked against the server's payment preview,
                    // which needs payments:view. A defaulted loan takes recovery
                    // payments too.
                    <PermissionButton
                      permission={recordPayment.permission}
                      tooltip={recordPayment.tooltip}
                      size="sm"
                      className="bg-brand-orange text-brand-orange-foreground hover:bg-brand-orange-dark"
                      onClick={() => setRecordPaymentOpen(true)}
                    >
                      <Plus className="mr-1 h-3 w-3" />
                      Record Payment
                    </PermissionButton>
                  )}
              </>
            }
          >
              {repaymentsShortfall && !repaymentsLoading && (
                <IncompleteListNotice
                  className="m-4"
                  shown={repaymentsShortfall.shown}
                  total={repaymentsShortfall.total}
                  noun="payments"
                  consequence="Ledger rows for the payments not loaded show no receipt number or amount paid and can't be voided here. The figures and balances are the server's and are complete."
                />
              )}
              {readsHistory && historicalFailed && (
                <p role="alert" className="border-b px-4 py-2 text-xs text-destructive">
                  We couldn&rsquo;t load the payments recorded at registration. The ledger below still lists them.
                </p>
              )}
              {readsHistory && <HistoricalPayments rows={historicalPayments} />}
              <LedgerTable
                ledger={ledger}
                loading={ledgerLoading}
                failed={ledgerFailed}
                onRetry={() => void fetchLedger(loan.id)}
                hasScb={ledgerShowsScb(scheduleHasScb, ledger)}
                loanStatus={loan.status}
                repaymentsById={repaymentsById}
                onVoid={handleVoidRepayment}
                actionLoading={actionLoading}
              />
          </CollapsibleCard>
        )}

        {/* Adjustments & Extension History — shown for every status that has
            server-side loan data (incl. current / past_due), matching the set
            fetchAdjustments loads for. */}
        {hasServerLoanData && (
          <CollapsibleCard
            title={<>Adjustments &amp; History</>}
            icon={<FileText className="h-4 w-4 text-muted-foreground" />}
            contentClassName="p-0"
          >
              {adjustmentsLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Spinner className="size-5 text-muted-foreground" />
                </div>
              ) : adjustments.length === 0 ? (
                <p className="px-4 py-6 text-center text-sm text-muted-foreground">
                  No adjustments recorded for this loan yet.
                </p>
              ) : (
                <div className="divide-y">
                  {adjustments.map((adj) => (
                    <div key={adj.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline" className="text-xs">
                            {ADJUSTMENT_TYPE_LABELS[adj.adjustment_type] ?? adj.adjustment_type}
                          </Badge>
                          <Badge
                            variant="outline"
                            className={cn("text-xs", adjustmentStatusColors[adj.status])}
                          >
                            {ADJUSTMENT_STATUS_LABELS[adj.status] ?? adj.status}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {formatDate(adj.created_at)}
                          </span>
                        </div>
                        {(adj.description || adj.remarks) && (
                          <p
                            className="mt-1 text-sm text-muted-foreground truncate"
                            title={adj.description || adj.remarks}
                          >
                            {adj.description || adj.remarks}
                          </p>
                        )}
                        {cancellationLine(adj) !== null && (
                          <p className="mt-1 text-sm text-muted-foreground break-words">{cancellationLine(adj)}</p>
                        )}
                      </div>
                      {/* Disabled, with the reason, for a role without the
                          permission each request checks, as Void is. */}
                      {adj.adjustment_type !== "extension" && adj.status === "pending" && (
                        <div className="flex shrink-0 items-center gap-2">
                          <PermissionButton
                            permission={LOAN_ADJUSTMENT_DECIDE_GATE.permission}
                            tooltip={LOAN_ADJUSTMENT_DECIDE_GATE.tooltip}
                            size="sm"
                            variant="outline"
                            disabled={actionLoading}
                            onClick={() => askAdjustmentDecision({ adjustment: adj, action: "approve" })}
                          >
                            Approve
                          </PermissionButton>
                          <PermissionButton
                            permission={LOAN_ADJUSTMENT_DECIDE_GATE.permission}
                            tooltip={LOAN_ADJUSTMENT_DECIDE_GATE.tooltip}
                            size="sm"
                            variant="outline"
                            className="text-destructive hover:text-destructive"
                            disabled={actionLoading}
                            onClick={() => askAdjustmentDecision({ adjustment: adj, action: "reject" })}
                          >
                            Reject
                          </PermissionButton>
                        </div>
                      )}
                      {adj.adjustment_type !== "extension" && adj.status === "approved" && (
                        <div className="flex shrink-0 items-center gap-2">
                          <PermissionButton
                            permission={LOAN_ADJUSTMENT_APPLY_GATE.permission}
                            tooltip={LOAN_ADJUSTMENT_APPLY_GATE.tooltip}
                            size="sm"
                            className="bg-brand-blue text-brand-blue-foreground hover:bg-brand-blue-dark"
                            disabled={actionLoading}
                            onClick={() => handleApplyAdjustment(adj.id)}
                          >
                            Apply
                          </PermissionButton>
                          {offersCancel(adj) && (
                            <PermissionButton
                              permission={LOAN_ADJUSTMENT_DECIDE_GATE.permission}
                              tooltip="Your role doesn't have permission to cancel loan adjustments"
                              size="sm"
                              variant="outline"
                              className="text-destructive hover:text-destructive"
                              disabled={actionLoading || !cancelAllowed(adj)}
                              onClick={() => {
                                setAdjustmentToCancel(adj);
                                setCancelAdjustmentOpen(true);
                              }}
                            >
                              Cancel
                            </PermissionButton>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
          </CollapsibleCard>
        )}
      </ScrollBox>

      {/* ── Dialogs ── */}

      {/* Auto Pay Confirmation Dialog */}
      <Dialog open={autoPayConfirmOpen} onOpenChange={setAutoPayConfirmOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Zap className="h-5 w-5 text-brand-orange" />
              Confirm Auto Pay
            </DialogTitle>
            <DialogDescription>
              The full outstanding balance will be recorded as a payment for this upon-maturity loan.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center py-6">
            <p className="text-xs text-muted-foreground uppercase tracking-wider mb-2">Outstanding Balance</p>
            <p className="text-5xl font-bold text-brand-orange">
              {currencyOrDash(loanTotalOutstanding)}
            </p>
            <p className="text-sm text-muted-foreground mt-2">
              {loan?.borrower?.full_name ?? loan?.borrower?.name ?? "Member"}
            </p>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setAutoPayConfirmOpen(false)} disabled={autoPayProcessing}>
              Cancel
            </Button>
            <Button
              onClick={handleAutoPayConfirm}
              disabled={autoPayProcessing}
              className="bg-brand-orange text-brand-orange-foreground hover:bg-brand-orange-dark"
            >
              {autoPayProcessing ? (
                <>
                  <Spinner className="size-4 mr-2" />
                  Processing...
                </>
              ) : (
                <>
                  <CheckCircle2 className="mr-2 h-4 w-4" />
                  Confirm & Process
                </>
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Statement of Account Dialog */}
      <Dialog open={soaOpen} onOpenChange={setSoaOpen}>
        <DialogContent size="xl" className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Statement of Account</DialogTitle>
            <DialogDescription>
              Full transaction history and balance for{" "}
              <span className="font-medium">{loanNumber}</span>.
            </DialogDescription>
          </DialogHeader>
          {soaLoading ? (
            <div className="flex items-center justify-center py-12">
              <Spinner className="size-6 text-muted-foreground" />
            </div>
          ) : soaDoc ? (
            <div className="pt-2">
              <ReportPreview doc={soaDoc} />
            </div>
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No data available
            </p>
          )}
          <div className="flex justify-end pt-2">
            <Button variant="outline" onClick={() => setSoaOpen(false)}>
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Send an approved restructure back for approval */}
      <Dialog
        open={sendBackApprovedOpen}
        onOpenChange={(open) => {
          if (!sendBackApprovedLoading) setSendBackApprovedOpen(open);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send back for approval</DialogTitle>
            <DialogDescription>
              This restructure goes back to its approval chain and must be submitted and approved
              again before release. Its figures are taken again then.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="send-back-approved-reason">
              Reason <span className="text-red-500">*</span>
            </Label>
            <Textarea
              id="send-back-approved-reason"
              value={sendBackReason}
              onChange={(e) => setSendBackReason(e.target.value)}
              maxLength={SEND_BACK_REASON_MAX}
              rows={3}
              required
              disabled={sendBackApprovedLoading}
              aria-describedby="send-back-approved-hint"
              placeholder="e.g. the source loan was paid down after approval"
            />
            <p id="send-back-approved-hint" className="text-xs text-muted-foreground">
              {sendBackReasonProblem ?? `${sendBackReason.trim().length} of ${SEND_BACK_REASON_MAX} characters`}
            </p>
          </div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <Button
              variant="outline"
              onClick={() => setSendBackApprovedOpen(false)}
              disabled={sendBackApprovedLoading}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSendBackApproved}
              disabled={sendBackApprovedLoading || sendBackReasonProblem !== null}
            >
              {sendBackApprovedLoading ? (
                <Spinner className="mr-2 size-4" />
              ) : (
                <Undo2 className="mr-2 h-4 w-4" />
              )}
              {sendBackApprovedLoading ? "Sending back..." : "Send back for approval"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Release Dialog */}
      <Dialog open={releaseOpen} onOpenChange={setReleaseOpen}>
        <DialogContent size="xl" className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Release Loan</DialogTitle>
            <DialogDescription>
              Review the release details below before confirming. This action
              cannot be undone.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 pt-2">
            {/* Summary Grid */}
            <div className="rounded-lg border bg-muted/50 p-4 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-muted-foreground">Application Number</p>
                  <p className="text-sm font-medium font-mono">{loan.application_number}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Member</p>
                  <p className="text-sm font-medium">{loanBorrowerName}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Loan Product</p>
                  <p className="text-sm font-medium">{loanProductName || "N/A"}</p>
                </div>
              </div>

              <Separator />

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-muted-foreground">Principal Amount</p>
                  <p className="text-sm font-semibold">{formatCurrency(loan.principal_amount)}</p>
                </div>
                {releaseRestructureRows === null && (
                  <div>
                    <p className="text-xs text-muted-foreground">Net Proceeds</p>
                    <p className="text-sm font-semibold text-green-600">
                      {releaseAnswer && !releaseExceedsNet
                        ? currencyOrDash(releaseAnswer.net_proceeds_after_insurance)
                        : "—"}
                    </p>
                  </div>
                )}
                <div>
                  <p className="text-xs text-muted-foreground">Interest Rate / Type</p>
                  <p className="text-sm font-medium">
                    {rateWithPeriod(loan.interest_rate, loan.interest_rate_frequency)} / {loanInterestType ? interestMethodLabel(loanInterestType) : "N/A"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Term / Frequency</p>
                  <p className="text-sm font-medium">
                    {loanTermLabel} / {PAYMENT_FREQUENCY_LABELS[loanFrequency as keyof typeof PAYMENT_FREQUENCY_LABELS] ?? loanFrequency}
                  </p>
                </div>
              </div>
            </div>

            {/* A restructure: how the release settles the old loan, each
                figure the server's (a dash when it sent none). */}
            {releaseRestructureRows !== null && (
              <section aria-labelledby="release-restructure-title" className="rounded-lg border p-4 space-y-2">
                <h3 id="release-restructure-title" className="text-sm font-semibold">
                  Restructure settlement
                </h3>
                <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-sm">
                  {releaseRestructureRows.map((row) => (
                    <Fragment key={row.label}>
                      <dt className="text-muted-foreground">{row.label}</dt>
                      <dd className="text-right font-medium tabular-nums">{currencyOrDash(row.amount)}</dd>
                    </Fragment>
                  ))}
                </dl>
              </section>
            )}

            <ReleaseDeductions preview={releasePreview} onRetry={reloadReleasePreview} />

            <MethodReferenceFields
              idPrefix="release"
              methodLabel={releaseView.methodLabel}
              options={PAYMENT_METHOD_OPTIONS}
              method={releaseMethod}
              reference={releaseReference}
              onChange={(next) => {
                setReleaseMethod(next.method);
                setReleaseReference(next.reference);
              }}
              referenceRequired={releaseMethod !== "cash"}
              problem={releaseReferenceProblem}
              disabled={actionLoading}
            />

            <div className="space-y-2">
              <ReleaseCoMakers loan={loan} onLoanChange={setLoan} />
              <ReleaseReminder text={releaseCoMakerReminder} />
            </div>

            {/* Dates the release will store: the loan's maturity and the
                server schedule's first instalment. */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-muted-foreground">Maturity Date</p>
                <p className="text-sm font-medium">
                  {loan.maturity_date ? formatDate(loan.maturity_date) : "N/A"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">First Due Date</p>
                <p className="text-sm font-medium">
                  {storedSchedule.length > 0 ? formatDateObj(storedSchedule[0].dueDate) : "N/A"}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <InsurancePremiumSection
                mode={releaseInsuranceSection}
                value={insurancePremium}
                onChange={(next) => {
                  setInsurancePremium(next);
                  setInsurancePctError(null);
                }}
                view={insurancePreview}
                premiumAmount={insurancePremiumAmount}
                onRetry={retryInsurancePreview}
                percentageError={insurancePctError}
                disabled={actionLoading}
              />
              <ReleaseReminder text={releaseInsuranceReminder} />
            </div>

            {/* Amortization Preview: the server's preview rows */}
            <div className="space-y-2">
              <Label>Amortization Schedule Preview</Label>
              {storedSchedule.length === 0 ? (
                <ScheduleNotice load={scheduleLoad} loan={loan} onRetry={retrySchedule} />
              ) : (
                // The table's own wrapper would hold the pinned headings; this box scrolls them instead.
                <div className="overflow-x-auto max-h-60 overflow-y-auto rounded-md border [&_[data-slot=table-container]]:overflow-visible">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-10 text-center sticky top-0 bg-background">#</TableHead>
                        <TableHead className="sticky top-0 bg-background">Due Date</TableHead>
                        <TableHead className="text-right sticky top-0 bg-background">Principal</TableHead>
                        <TableHead className="text-right sticky top-0 bg-background">Interest</TableHead>
                        {scheduleHasScb && (
                          <TableHead className="text-right sticky top-0 bg-background">SCB</TableHead>
                        )}
                        <TableHead className="text-right sticky top-0 bg-background">Total</TableHead>
                        <TableHead className="text-right sticky top-0 bg-background">Balance</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {storedSchedule.map((row) => (
                        <TableRow key={row.period}>
                          <TableCell className="text-center text-xs">{row.periodNumber ?? row.period}</TableCell>
                          <TableCell className="text-xs">{formatDateObj(row.dueDate)}</TableCell>
                          <TableCell className="text-right text-xs">{currencyOrDash(row.principal)}</TableCell>
                          <TableCell className="text-right text-xs">{currencyOrDash(row.interest)}</TableCell>
                          {scheduleHasScb && (
                            <TableCell className="text-right text-xs text-brand-orange">
                              {currencyOrDash(row.shareCapitalBuildUp)}
                            </TableCell>
                          )}
                          <TableCell className="text-right text-xs font-medium">{currencyOrDash(row.totalPayment)}</TableCell>
                          <TableCell className="text-right text-xs">{formatCurrency(row.balance)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                    <TableFooter>
                      <TableRow>
                        <TableCell colSpan={2} className="font-semibold text-xs">Total</TableCell>
                        <TableCell className="text-right font-semibold text-xs">{currencyOrDash(storedScheduleTotals.principal)}</TableCell>
                        <TableCell className="text-right font-semibold text-xs">{currencyOrDash(storedScheduleTotals.interest)}</TableCell>
                        {scheduleHasScb && (
                          <TableCell className="text-right font-semibold text-xs text-brand-orange">
                            {currencyOrDash(storedScheduleTotals.shareCapitalBuildUp)}
                          </TableCell>
                        )}
                        <TableCell className="text-right font-bold text-xs">{currencyOrDash(storedScheduleTotals.totalPayment)}</TableCell>
                        <TableCell />
                      </TableRow>
                    </TableFooter>
                  </Table>
                </div>
              )}
            </div>

            {(releaseFeesStuck || releaseConfirm.status === "no_premium") && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3"
              >
                <p className="text-sm text-destructive">
                  {releaseFeesStuck
                    ? "The fees changed while these figures were being read, and they still disagree. Use Try again to read them again before confirming."
                    : "The server sent no premium for this insurance, so the release can't be confirmed."}
                </p>
                <Button type="button" variant="outline" size="sm" onClick={rereadRelease}>
                  Try again
                </Button>
              </div>
            )}

            {/* Warning */}
            {releaseExceedsNet ? (
              <div
                role="alert"
                className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 flex items-start gap-2"
              >
                <AlertCircle className="h-4 w-4 text-destructive mt-0.5 shrink-0" />
                <p className="text-sm text-destructive">
                  Insurance collected exceeds the loan net proceeds. Lower the
                  premium, or collect part of it now and the rest later.
                </p>
              </div>
            ) : (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 flex items-start gap-2">
                <AlertCircle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
                <p className="text-sm text-amber-700">
                  Releasing this loan will lock the principal, interest rate, and term.
                  {releaseAnswer && releaseRestructureRows !== null && (
                    <>
                      {" "}The member is paid out{" "}
                      <span className="font-semibold">{currencyOrDash(releaseAnswer.restructure?.paid_out)}</span>, and{" "}
                      <span className="font-semibold">{currencyOrDash(releaseAnswer.restructure?.collected_now)}</span>{" "}
                      is collected from the member now.
                    </>
                  )}
                  {releaseAnswer && releaseRestructureRows === null && (
                    <>
                      {" "}The member will receive{" "}
                      <span className="font-semibold">
                        {currencyOrDash(releaseAnswer.net_proceeds_after_insurance)}
                      </span>{" "}
                      as net proceeds
                      {releaseAnswer.insurance && Number(releaseAnswer.insurance.collected) > 0 && (
                        <>
                          {" "}(after {formatCurrencyExact(releaseAnswer.insurance.collected)} insurance premium)
                        </>
                      )}
                      .
                    </>
                  )}
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4">
            <Button
              variant="outline"
              onClick={() => {
                setReleaseOpen(false);
                setInsurancePremium(INSURANCE_PREMIUM_INITIAL);
              }}
            >
              Cancel
            </Button>
            <Button
              className="bg-brand-orange text-brand-orange-foreground hover:bg-brand-orange-dark"
              onClick={handleRelease}
              disabled={!canConfirmRelease}
            >
              {actionLoading ? (
                <Spinner className="mr-2 size-4" />
              ) : (
                <Unlock className="mr-2 h-4 w-4" />
              )}
              {actionLoading ? "Releasing..." : "Confirm Release"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Record Payment Dialog */}
      <Dialog open={recordPaymentOpen} onOpenChange={setRecordPaymentOpen}>
        <DialogContent className="w-[95vw] sm:w-full sm:max-w-3xl max-h-[90vh] overflow-y-auto p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2">
              <PhilippinePeso className="h-5 w-5 shrink-0" />
              <span>Record Payment</span>
              {paymentMode === "advance" && (
                <Badge className="bg-blue-600 hover:bg-blue-600 text-white">
                  Advance Payment
                </Badge>
              )}
            </DialogTitle>
            <DialogDescription className="break-words">
              {paymentMode === "advance"
                ? `Recording an advance payment for loan ${loanNumber}. Excess will be applied to upcoming scheduled installments.`
                : `Record a repayment for loan ${loanNumber}.`}
            </DialogDescription>
          </DialogHeader>

          <RecoveryPaymentNote status={loan.status} />

          {/* Loan / dues summary */}
          <div className="rounded-lg border bg-muted/30 p-3 sm:p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="font-semibold truncate">
                  {loan.borrower?.full_name ?? loan.borrower?.name ?? loan.borrower_name ?? "—"}
                </p>
                <p className="text-xs text-muted-foreground truncate">
                  {loanNumber} &middot;{" "}
                  {loan.loan_product?.name ?? loan.loan_product_name ?? "—"}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="min-w-0">
                <p className="text-[10px] text-muted-foreground uppercase">Outstanding</p>
                <p className="text-sm font-bold tabular-nums truncate">
                  {currencyOrDash(loanTotalOutstanding)}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-[10px] text-muted-foreground uppercase">Next Due</p>
                <p className="text-sm font-bold tabular-nums truncate">
                  {currencyOrDash(loanSummary?.next_due_amount)}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-[10px] text-muted-foreground uppercase">Overdue</p>
                <p
                  className={cn(
                    "text-sm font-medium tabular-nums truncate",
                    (loanSummary?.overdue_amount ?? 0) > 0 && "text-destructive"
                  )}
                >
                  {currencyOrDash(loanSummary?.overdue_amount)}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-[10px] text-muted-foreground uppercase">Penalty</p>
                <p
                  className={cn(
                    "text-sm font-medium tabular-nums truncate",
                    (loanSummary?.penalty_amount ?? 0) > 0 && "text-destructive"
                  )}
                >
                  {currencyOrDash(loanSummary?.penalty_amount)}
                </p>
                <PenaltyMonthsNote note={summaryPenaltyNote} />
              </div>
            </div>
          </div>

          {/* Insurance premium owed on the loan: the server takes it out of
              this payment before any period, so the amounts below are
              reached only after it. */}
          {insuranceOwed !== null && (
            <div
              role="note"
              className="flex gap-2 rounded-lg border border-purple-200 bg-purple-50 px-3 py-2 text-xs text-purple-900 dark:border-purple-800 dark:bg-purple-950/20 dark:text-purple-200"
            >
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <p>
                <span className="font-semibold tabular-nums">{formatCurrency(insuranceOwed)}</span>{" "}
                insurance premium is still owed on this loan (interest-free). This payment
                collects it first, before penalty, interest and principal.
              </p>
            </div>
          )}

          {/* Current Scheduled Payment — shows the single amortization
              installment the borrower currently needs to pay (the earliest
              unpaid period). Gives the cashier a clear "this is what's due
              right now" anchor before they enter an amount. */}
          {(() => {
            // Built on the server's amount due now, which also covers a loan
            // whose periods are all paid but still owes premium. The period
            // shown is the server's, matched to its row by schedule id or
            // period number for the due date and status.
            if (amountDueNow === null) return null;
            const currentTotal = amountDueOnPaymentDate?.amount ?? null;
            const dueParts = dueNowTiles(amountDueOnPaymentDate);
            const periodLabel = dueNowPeriodLabel(amountDueNow);
            // Several periods due: no single due date, status or per-period
            // verdict, only the server's range and its amounts.
            const isRange = dueNowIsRange(amountDueNow);
            const current =
              scheduleRows && periodLabel !== null
                ? rowForAllocation(scheduleRows, {
                    schedule_id: amountDueNow.scheduleId ?? undefined,
                    period: amountDueNow.periodNumber ?? undefined,
                  })
                : null;
            const isOverdue = current?.status === "overdue";
            const isPartial = current?.status === "partial";
            // If the cashier has already typed an amount, surface what
            // portion of THIS payment lands on the current period.
            // Matched by schedule id or the server's period number, never by
            // position: period numbers can skip after an extension.
            const currentAlloc =
              current === null || isRange || !paymentPreviewCurrent
                ? undefined
                : (paymentPreview?.allocations ?? []).find((a) => allocationMatches(a, current));
            // The row's due date and status only for one period on today's
            // date, the date the server's figure is for.
            const showPeriodDetail = current !== null && !isRange && amountDueOnPaymentDate !== null;
            // The server's amount applied and remaining balance; no verdict
            // without them.
            const currentApplied = currentAlloc?.amount_applied ?? null;
            const currentRemaining = currentAlloc?.remaining_balance ?? null;
            const willFullySettle =
              currentApplied !== null && currentApplied > 0 && currentRemaining !== null && currentRemaining <= 0;
            return (
              <div className="shrink-0 rounded-lg border overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-muted/40 border-b">
                  <p className="text-xs font-medium flex items-center gap-1.5">
                    <CalendarIcon className="size-3.5 shrink-0" />
                    {periodLabel === null
                      ? "Insurance Premium Owed"
                      : isRange
                        ? "Amount Due Now"
                        : "Current Scheduled Payment"}
                  </p>
                  {!showPeriodDetail ? null : isOverdue ? (
                    <span className="inline-flex items-center rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-medium text-red-700 dark:bg-red-900/30 dark:text-red-400">
                      Overdue
                    </span>
                  ) : isPartial ? (
                    <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
                      Partially Paid
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                      Pending
                    </span>
                  )}
                </div>
                <div className="px-3 sm:px-4 py-3 space-y-3">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch sm:justify-between">
                    {periodLabel !== null && (
                      <div className="min-w-0">
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wide">
                          {periodLabel}
                          {showPeriodDetail && <> &middot; Due</>}
                        </p>
                        {showPeriodDetail && current !== null && (
                          <p className="text-base font-semibold truncate">
                            {formatDateObj(current.dueDate)}
                          </p>
                        )}
                      </div>
                    )}
                    {/* Prominent "Amount to Pay" callout — the server's
                        amount due now (premium owed plus every period due,
                        or the next period), with a one-click fill into the
                        Amount input. */}
                    <div className="rounded-md border-2 border-emerald-300 bg-emerald-50 px-3 py-2 dark:border-emerald-700 dark:bg-emerald-950/30 sm:text-right">
                      <p className="text-[10px] text-emerald-800 dark:text-emerald-300 uppercase tracking-wide font-semibold">
                        Amount to Pay
                      </p>
                      <p className="text-2xl font-bold tabular-nums text-emerald-900 dark:text-emerald-200">
                        {currencyOrDash(currentTotal)}
                      </p>
                      {amountDueOnPaymentDate === null && (
                        <p className="mt-1 text-[11px] text-emerald-800 dark:text-emerald-300">
                          Shown for today&apos;s date only
                        </p>
                      )}
                      {currentTotal !== null && (
                        <button
                          type="button"
                          onClick={() => setPaymentAmount(currentTotal.toFixed(2))}
                          className="mt-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 underline-offset-2 hover:underline"
                        >
                          Use this amount →
                        </button>
                      )}
                    </div>
                  </div>

                  <div
                    className={cn(
                      "grid grid-cols-2 gap-2",
                      dueParts.length >= 5 ? "sm:grid-cols-5" : dueParts.length === 4 ? "sm:grid-cols-4" : "sm:grid-cols-3"
                    )}
                  >
                    {dueParts.map((part) => (
                      <div key={part.key} className="rounded-md border bg-background p-2 text-center min-w-0">
                        <p className="text-[10px] text-muted-foreground">{part.label}</p>
                        <p
                          className={cn(
                            "text-sm font-semibold tabular-nums truncate",
                            part.key === "insurance" && "text-purple-700 dark:text-purple-300",
                            part.key === "penalty" && (part.amount ?? 0) > 0 && "text-destructive",
                            part.key === "share_capital_build_up" && "text-brand-orange"
                          )}
                        >
                          {currencyOrDash(part.amount)}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* When an amount is entered, show the live verdict for
                      the current period: settled / partial / no impact. */}
                  {currentApplied !== null && currentApplied > 0 && (
                    <div
                      className={cn(
                        "rounded-md border px-3 py-2 text-xs flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between",
                        willFullySettle
                          ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300"
                          : "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-300"
                      )}
                    >
                      <span className="flex items-start gap-1.5 min-w-0">
                        <CheckCircle2 className="size-3.5 shrink-0 mt-0.5" />
                        <span className="break-words">
                          {willFullySettle
                            ? "This payment fully settles this scheduled period"
                            : `Partial: ${currencyOrDash(currentRemaining)} will still be owed for this period`}
                        </span>
                      </span>
                      <span className="font-semibold tabular-nums whitespace-nowrap shrink-0">
                        applying {formatCurrency(currentApplied)}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Payment mode toggle — declares the cashier's intent so it's
              auditable, and unlocks quick-fill helpers for paying ahead. */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-lg border bg-background p-3">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-xs font-medium">Payment Mode</p>
              <div className="inline-flex rounded-md border p-0.5 bg-muted/40">
                <button
                  type="button"
                  onClick={() => setPaymentMode("regular")}
                  className={cn(
                    "px-3 py-1 text-xs rounded-sm transition-colors",
                    paymentMode === "regular"
                      ? "bg-background shadow-sm font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Regular
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMode("advance")}
                  className={cn(
                    "px-3 py-1 text-xs rounded-sm transition-colors",
                    paymentMode === "advance"
                      ? "bg-background shadow-sm font-semibold text-blue-700 dark:text-blue-400"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Advance
                </button>
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground sm:text-right break-words">
              {paymentMode === "regular"
                ? "Settles current dues — excess cascades automatically"
                : "Pay ahead toward upcoming scheduled installments"}
            </p>
          </div>

          {/* Advance-mode helpers: quick presets that auto-fill the amount
              with the server's figure for paying N periods ahead (premium and
              penalty owed included), or for paying the loan off. The cashier
              can still edit the amount manually. */}
          {paymentMode === "advance" && scheduleRows && (() => {
            // The open periods count the "remaining" label and the remark's
            // period count only; every amount is the server's.
            const unpaid = openPeriods(scheduleRows);
            if (unpaid.length === 0) return null;
            // Only the presets the server sent (one on a Share Capital
            // Build-Up loan), then "Pay all remaining" when the server sent a
            // payoff amount (it sends none on a Build-Up loan).
            const buttons = presetButtons(loanSummary, unpaid.length);
            if (buttons.length === 0) return null;
            const fillAmount = (periods: number, amount: number) => {
              setAdvancePeriods(periods);
              setPaymentAmount(amount > 0 ? amount.toFixed(2) : "");
            };
            return (
              <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-3 dark:border-blue-900 dark:bg-blue-950/20 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-blue-800 dark:text-blue-300">
                    Pay ahead by
                  </p>
                  <span className="text-[10px] text-muted-foreground">
                    {unpaid.length} unpaid period{unpaid.length === 1 ? "" : "s"} remaining
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {buttons.map((b) => (
                    <Button
                      key={b.label}
                      type="button"
                      variant={advancePeriods === b.periods ? "default" : "outline"}
                      size="sm"
                      className={cn(
                        "h-8 text-xs whitespace-nowrap",
                        advancePeriods === b.periods &&
                          "bg-blue-600 hover:bg-blue-700 text-white"
                      )}
                      onClick={() => fillAmount(b.periods, b.amount)}
                    >
                      {b.label}
                      <span className="ml-1.5 opacity-80 text-[10px] tabular-nums">
                        ({currencyOrDash(b.amount)})
                      </span>
                    </Button>
                  ))}
                </div>
                <p className="text-[11px] text-blue-800/80 dark:text-blue-300/80 break-words">
                  Tap a preset to auto-fill the amount. You can still edit it
                  manually below — the allocation preview will recompute.
                </p>
              </div>
            );
          })()}

          {/* Form */}
          <div className="grid gap-3 sm:gap-4 sm:grid-cols-2 pt-2">
            <div className="space-y-1.5 min-w-0">
              <Label>Payment Date <span className="text-red-500">*</span></Label>
              <Popover open={paymentDatePickerOpen} onOpenChange={setPaymentDatePickerOpen}>
                <PopoverTrigger
                  render={
                    <button
                      type="button"
                      className="flex h-8 w-full items-center gap-2 rounded-lg border border-input bg-transparent px-3 text-sm transition-colors hover:bg-muted/50 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                    />
                  }
                >
                  <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                  <span>{formatDateObj(paymentDate)}</span>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={paymentDate}
                    disabled={(day) => paymentDayDisabled(formatDateISO(day), countedUntil, todayISO())}
                    onSelect={(date) => {
                      if (date) setPaymentDate(date);
                      setPaymentDatePickerOpen(false);
                    }}
                  />
                </PopoverContent>
              </Popover>
              {countedUntil !== null && (
                <p className="text-xs text-muted-foreground break-words">{countedUntilHint(countedUntil, loanIsRegistered)}</p>
              )}
              {paymentDateError !== null && (
                <p id="payment-date-error" role="alert" className="text-xs text-destructive break-words">
                  {paymentDateError}
                </p>
              )}
            </div>
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <Label htmlFor="payment-amount">
                  Amount <span className="text-red-500">*</span>
                </Label>
                {(() => {
                  const suggested = amountDueOnPaymentDate?.amount ?? null;
                  if (suggested === null || suggested <= 0) return null;
                  return (
                    <button
                      type="button"
                      onClick={() => setPaymentAmount(suggested.toFixed(2))}
                      className="text-[10px] font-medium text-brand-orange hover:underline tabular-nums"
                    >
                      Use {formatCurrency(suggested)}
                    </button>
                  );
                })()}
              </div>
              <Input
                id="payment-amount"
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
                aria-invalid={paymentAmountCheck.error !== null}
                aria-describedby={paymentAmountCheck.error !== null ? "payment-amount-error" : undefined}
                className="w-full"
              />
              {paymentAmountCheck.error !== null && (
                <p id="payment-amount-error" role="alert" className="text-xs text-destructive">
                  {paymentAmountCheck.error}
                </p>
              )}
              {paymentAmountCheck.amount !== null && paymentAmountCheck.amount > 0 && (
                <p className="text-[11px] text-muted-foreground tabular-nums">
                  Member will pay{" "}
                  <span className="font-semibold text-foreground">
                    {formatCurrency(paymentAmountCheck.amount)}
                  </span>
                </p>
              )}
            </div>
            <div className="space-y-1.5 min-w-0">
              <Label id="payment-method-label">
                Payment Method <span className="text-red-500">*</span>
              </Label>
              <Select
                value={paymentMethod}
                onValueChange={(value) => {
                  const next = readPaymentMethod(value, paymentMethod);
                  setPaymentReference(referenceAfterMethodChange(paymentMethod, next, paymentReference));
                  setPaymentMethod(next);
                }}
              >
                <SelectTrigger className="w-full" aria-labelledby="payment-method-label">
                  <SelectValue>
                    {(value: RecordPaymentMethod) => paymentMethodLabel(value)}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_METHOD_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 min-w-0">
              <Label htmlFor="payment-reference">
                Reference Number
                {paymentMethod !== "cash" && <span className="text-red-500"> *</span>}
              </Label>
              <Input
                id="payment-reference"
                placeholder={paymentAutoReference !== null ? CASH_REFERENCE_PLACEHOLDER : "Required for this method"}
                maxLength={100}
                value={paymentAutoReference?.value ?? paymentReference}
                readOnly={paymentAutoReference !== null}
                onChange={(e) => setPaymentReference(e.target.value)}
                required={paymentAutoReference === null && paymentMethod !== "cash"}
                aria-describedby={paymentReferenceHint !== null ? "payment-reference-hint" : undefined}
                className={paymentAutoReference !== null ? "w-full bg-muted font-mono text-muted-foreground" : "w-full"}
              />
              {paymentReferenceHint !== null && (
                <p id="payment-reference-hint" className="text-xs text-muted-foreground">
                  {paymentReferenceHint}
                </p>
              )}
            </div>
            <div className="space-y-1.5 sm:col-span-2 min-w-0">
              <Label htmlFor="payment-remarks">Remarks (optional)</Label>
              <Textarea
                id="payment-remarks"
                placeholder="Add notes about this payment..."
                value={paymentRemarks}
                onChange={(e) => setPaymentRemarks(e.target.value)}
                rows={2}
              />
            </div>
          </div>

          {/* Payment Application Order — explains the fixed hierarchy the
              backend uses when distributing the entered amount. Cashiers
              and auditors need to see *why* the breakdown lands where it
              does. The order matches the repayment engine on the server. */}
          {(() => {
            const loanHasScb = (loan?.scb_amount ?? 0) > 0;
            const steps: Array<{
              n: number;
              label: string;
              hint: string;
              cls: string;
            }> = [
              {
                n: 1,
                label: "Insurance Premium",
                hint: "Premium still owed on the loan, interest-free",
                cls: "border-purple-300 bg-purple-50 text-purple-800 dark:border-purple-700 dark:bg-purple-950/30 dark:text-purple-300",
              },
              {
                n: 2,
                label: "Penalty",
                hint: "Late-payment fees",
                cls: "border-destructive/40 bg-destructive/5 text-destructive",
              },
              {
                n: 3,
                label: "Overdue Interest",
                hint: "Interest on missed periods",
                cls: "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-300",
              },
              {
                n: 4,
                label: "Current Interest",
                hint: "Interest for the current period",
                cls: "border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-700 dark:bg-blue-950/30 dark:text-blue-300",
              },
              {
                n: 5,
                label: "Current Principal",
                hint: "Principal for the current period",
                cls: "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300",
              },
              loanHasScb
                ? {
                    n: 6,
                    label: "SCB (Excess)",
                    hint: "Share Capital Build-Up credit",
                    cls: "border-orange-300 bg-orange-50 text-orange-800 dark:border-orange-700 dark:bg-orange-950/30 dark:text-orange-300",
                  }
                : {
                    n: 6,
                    label: "Next Interest",
                    hint: "Advance toward next period",
                    cls: "border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-700 dark:bg-blue-950/30 dark:text-blue-300",
                  },
              {
                n: 7,
                label: loanHasScb ? "Next Interest" : "Next Principal",
                hint: loanHasScb
                  ? "If SCB is settled, future periods next"
                  : "Advance principal reduction",
                cls: "border-muted-foreground/30 bg-muted/40 text-foreground",
              },
            ];
            return (
              <div className="rounded-lg border bg-muted/20 p-3 space-y-2">
                <div className="flex items-center gap-1.5">
                  <CreditCard className="size-3.5 text-muted-foreground" />
                  <p className="text-xs font-semibold">Payment Application Order</p>
                  <span className="text-[10px] text-muted-foreground">
                    how each ₱ paid is distributed
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {steps.map((s, i) => (
                    <div key={s.n} className="flex items-center gap-1.5">
                      <div
                        className={cn(
                          "rounded-md border px-2 py-1 text-[10px] font-medium flex items-center gap-1.5",
                          s.cls
                        )}
                      >
                        <span className="inline-flex items-center justify-center rounded-full bg-background/80 size-4 text-[9px] font-bold">
                          {s.n}
                        </span>
                        <span className="whitespace-nowrap">{s.label}</span>
                      </div>
                      {i < steps.length - 1 && (
                        <span className="text-[10px] text-muted-foreground">→</span>
                      )}
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-muted-foreground leading-snug">
                  The system applies the entered amount in this order. Each
                  bucket must be fully covered before excess flows to the
                  next; insurance premium still owed on the loan is taken
                  before anything else. {loanHasScb
                    ? "Because this loan has SCB, leftover after current dues credits the member's Share Capital before advancing future periods."
                    : "This loan has no SCB, so leftover after current dues advances directly to upcoming periods."}
                </p>
              </div>
            );
          })()}

          {paymentRefusal !== null && paymentRefusal !== paymentDateError && paymentAmountCheck.amount !== null && paymentAmountCheck.amount > 0 && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive break-words"
            >
              {paymentRefusal}
            </p>
          )}

          {/* Allocation Preview */}
          {paymentPreview && paymentAmountCheck.amount !== null && paymentAmountCheck.amount > 0 && (
            <>
              <Separator />
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium flex flex-wrap items-center gap-2">
                    <CreditCard className="size-4 shrink-0" />
                    <span>Payment Allocation</span>
                    {paymentPreviewLoading && (
                      <span className="text-[10px] font-normal text-muted-foreground">checking…</span>
                    )}
                    {!paymentPreviewLoading && (
                      <Badge variant="outline" className="text-[10px] font-normal">
                        Server-verified
                      </Badge>
                    )}
                  </p>
                </div>

                {/* Component allocation totals. Insurance premium owed on the
                    loan is collected first, so it leads when there is any. */}
                <div
                  className={cn(
                    "grid grid-cols-2 gap-2",
                    PAYMENT_PREVIEW_GRID_COLUMNS[3 + paymentExcessCells.length + (paymentPreviewInsurance !== null ? 1 : 0)]
                  )}
                >
                  {paymentPreviewInsurance !== null && (
                    <div className="rounded-lg border p-2 sm:p-3 text-center min-w-0">
                      <p className="text-[10px] text-muted-foreground mb-1 uppercase tracking-wide">
                        {INSURANCE_PREMIUM_LABEL}
                      </p>
                      <p className="text-sm font-semibold tabular-nums truncate">
                        {formatCurrency(paymentPreviewInsurance)}
                      </p>
                    </div>
                  )}
                  <div className="rounded-lg border p-2 sm:p-3 text-center min-w-0">
                    <p className="text-[10px] text-muted-foreground mb-1 uppercase tracking-wide">Penalty</p>
                    <p
                      className={cn(
                        "text-sm font-semibold tabular-nums truncate",
                        (paymentPreview.total_penalty ?? 0) > 0 && "text-destructive"
                      )}
                    >
                      {currencyOrDash(paymentPreview.total_penalty)}
                    </p>
                  </div>
                  <div className="rounded-lg border p-2 sm:p-3 text-center min-w-0">
                    <p className="text-[10px] text-muted-foreground mb-1 uppercase tracking-wide">Interest</p>
                    <p className="text-sm font-semibold tabular-nums truncate">
                      {currencyOrDash(paymentPreview.total_interest)}
                    </p>
                  </div>
                  <div className="rounded-lg border p-2 sm:p-3 text-center min-w-0">
                    <p className="text-[10px] text-muted-foreground mb-1 uppercase tracking-wide">Principal</p>
                    <p className="text-sm font-semibold tabular-nums truncate">
                      {currencyOrDash(paymentPreview.total_principal)}
                    </p>
                  </div>
                  {paymentExcessCells.map((cell) => (
                    <div
                      key={cell.key}
                      className={cn(
                        "rounded-lg border p-2 sm:p-3 text-center min-w-0",
                        cell.key === "build_up" &&
                          paymentExcessTiles.some((tile) => tile.key === "build_up") &&
                          "border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-900/20"
                      )}
                    >
                      <p className="text-[10px] text-muted-foreground mb-1 uppercase tracking-wide">{cell.label}</p>
                      <p
                        className={cn(
                          "text-sm font-semibold tabular-nums truncate",
                          cell.key === "build_up" &&
                            paymentExcessTiles.some((tile) => tile.key === "build_up") &&
                            "text-amber-700 dark:text-amber-400"
                        )}
                      >
                        {cell.amount}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Per-schedule allocation table */}
                {Array.isArray(paymentPreview.allocations) && paymentPreview.allocations.length > 0 && (() => {
                  const loanHasScb = (loan?.scb_amount ?? 0) > 0;
                  // A dash with no schedule on screen to read the build-up from.
                  const periodScb = (allocation: { schedule_id?: number; period?: number }) => {
                    if (storedSchedule.length === 0 || !scheduleRows) return "—";
                    // The period's own server row (by schedule id, else the
                    // server's period number), never the merged upon-maturity
                    // row and never by position; a dash when there is none.
                    return currencyOrDash(allocationBuildUp(scheduleRows, allocation));
                  };
                  return (
                  <div className="rounded-lg border overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-muted/40 border-b">
                      <p className="text-xs font-medium flex items-center gap-1.5">
                        <ReceiptText className="size-3.5 shrink-0" />
                        Schedule Periods Covered
                      </p>
                      <span className="text-[10px] text-muted-foreground">
                        {paymentPreview.allocations.length} period
                        {paymentPreview.allocations.length === 1 ? "" : "s"}
                      </span>
                    </div>
                    <div className="overflow-x-auto -mx-px">
                      <Table className={cn("min-w-[640px]", loanHasScb && "min-w-[720px]")}>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-12 text-center text-[10px] uppercase">#</TableHead>
                            <TableHead className="text-[10px] uppercase">Due Date</TableHead>
                            <TableHead className="text-right text-[10px] uppercase">Principal</TableHead>
                            <TableHead className="text-right text-[10px] uppercase">Interest</TableHead>
                            {loanHasScb && (
                              <TableHead className="text-right text-[10px] uppercase">SCB</TableHead>
                            )}
                            <TableHead className="text-right text-[10px] uppercase">Penalty</TableHead>
                            <TableHead className="text-right text-[10px] uppercase">Applied</TableHead>
                            <TableHead className="text-right text-[10px] uppercase">Remaining</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {paymentPreview.allocations.map((a, idx) => {
                            const applied = a.amount_applied ?? null;
                            const remaining = a.remaining_balance ?? null;
                            const isFullySettled =
                              remaining !== null && remaining <= 0 && applied !== null && applied > 0;
                            return (
                              <TableRow key={`${a.schedule_id ?? idx}-${a.period ?? idx}`}>
                                <TableCell className="text-center text-xs font-medium">
                                  {a.period ?? "—"}
                                </TableCell>
                                <TableCell className="text-xs">
                                  {a.due_date ? formatDate(a.due_date) : "—"}
                                </TableCell>
                                <TableCell className="text-right text-xs tabular-nums">
                                  {currencyOrDash(a.principal)}
                                </TableCell>
                                <TableCell className="text-right text-xs tabular-nums">
                                  {currencyOrDash(a.interest)}
                                </TableCell>
                                {loanHasScb && (
                                  <TableCell className="text-right text-xs tabular-nums text-brand-orange">
                                    {periodScb(a)}
                                  </TableCell>
                                )}
                                <TableCell
                                  className={cn(
                                    "text-right text-xs tabular-nums",
                                    (a.penalty ?? 0) > 0 && "text-destructive"
                                  )}
                                >
                                  {currencyOrDash(a.penalty)}
                                  {scheduleRows && (
                                    <PenaltyMonthsNote note={allocationPenaltyNoteFor(scheduleRows, a)} />
                                  )}
                                </TableCell>
                                <TableCell className="text-right text-xs font-semibold tabular-nums">
                                  {currencyOrDash(applied)}
                                </TableCell>
                                <TableCell className="text-right text-xs tabular-nums">
                                  {isFullySettled ? (
                                    <span className="inline-flex items-center rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
                                      Settled
                                    </span>
                                  ) : (
                                    <span className="text-muted-foreground">
                                      {currencyOrDash(remaining)}
                                    </span>
                                  )}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                    {!loanHasScb && (
                      <div className="px-3 py-2 bg-muted/20 border-t text-[11px] text-muted-foreground">
                        This loan has no Share Capital Build-Up configured, so
                        the SCB column is hidden. Loans with SCB will show a
                        per-period SCB column here.
                      </div>
                    )}
                  </div>
                  );
                })()}

                {/* Outcome summary */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border bg-background p-3 min-w-0">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-1">
                      New Outstanding Balance
                    </p>
                    <p className="text-lg font-bold tabular-nums break-words">
                      {currencyOrDash(previewOutstandingAfter(paymentPreview))}
                    </p>
                    <p className="text-[10px] text-muted-foreground mt-0.5 truncate">
                      was {currencyOrDash(previewOutstandingBefore(paymentPreview))}
                    </p>
                  </div>

                  {paymentExcessTiles.map((tile) => (
                    <div
                      key={tile.key}
                      className={cn(
                        "rounded-lg border p-3 min-w-0",
                        tile.key === "build_up"
                          ? "border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-900/20"
                          : "border-blue-300 bg-blue-50 dark:border-blue-700 dark:bg-blue-900/20"
                      )}
                    >
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-1">{tile.label}</p>
                      <p
                        className={cn(
                          "text-lg font-bold tabular-nums break-words",
                          tile.key === "build_up"
                            ? "text-amber-700 dark:text-amber-400"
                            : "text-blue-700 dark:text-blue-400"
                        )}
                      >
                        {formatCurrency(tile.amount)}
                      </p>
                      {tile.note && <p className="text-[10px] text-muted-foreground mt-0.5 break-words">{tile.note}</p>}
                    </div>
                  ))}
                </div>

                {/* Reconciliation footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-dashed bg-muted/30 px-3 py-2 text-xs">
                  <span className="text-muted-foreground">Total Recorded</span>
                  <span className="font-bold tabular-nums">
                    {formatCurrency(paymentAmountCheck.amount ?? 0)}
                  </span>
                </div>
              </div>
            </>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 sticky bottom-0 bg-background -mx-4 px-4 sm:-mx-6 sm:px-6 pb-1">
            <Button
              variant="outline"
              className="w-full sm:w-auto"
              onClick={() => setRecordPaymentOpen(false)}
            >
              Cancel
            </Button>
            <Button
              className="w-full sm:w-auto bg-brand-orange text-brand-orange-foreground hover:bg-brand-orange-dark"
              onClick={handleRecordPayment}
              disabled={
                actionLoading ||
                paymentAmountCheck.amount === null ||
                paymentAmountCheck.amount <= 0 ||
                paymentReferenceProblem !== null ||
                paymentRefusal !== null ||
                paymentDayIsCounted
              }
            >
              {actionLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Posting...
                </>
              ) : (
                <>
                  <PhilippinePeso className="mr-2 h-4 w-4" />
                  Record Payment
                </>
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Extend Loan Dialog (Upon Maturity — Process 1: manual extension) */}
      <AlertDialog
        open={extendOpen}
        onOpenChange={(open) => {
          setExtendOpen(open);
          // Always reopen on the safer default rather than remembering a
          // previous "defer".
          if (open) setExtendInterestOption("pay");
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <CalendarPlus className="h-5 w-5 text-muted-foreground" />
              Extend Loan
            </AlertDialogTitle>
            <AlertDialogDescription>
              {extensionMoveDescription(extendPreview.preview?.cycles ?? null, extendCycleUnit)} The
              principal and any remaining balance are unchanged.{" "}
              {extendInterestOption === "pay"
                ? "The amount below will be collected as a payment before the loan extends."
                : "The interest due below stays unpaid and is added to the new period's interest."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {/* Every figure here is the server's extension preview for the
              option chosen; nothing is worked out in the browser. */}
          <div
            className="rounded-md border-2 border-emerald-300 bg-emerald-50 px-3 py-2 dark:border-emerald-700 dark:bg-emerald-950/30"
            aria-live="polite"
            aria-busy={extendPreview.loading}
          >
            {extendPreview.loading ? (
              <p className="flex items-center gap-2 py-2 text-sm text-emerald-800 dark:text-emerald-300">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Getting the extension figures...
              </p>
            ) : extendPreview.preview === null ? (
              <p className="py-2 text-sm text-red-700 dark:text-red-400" role="alert">
                {extendPreview.error ?? "We couldn't preview this extension. Please try again."}
              </p>
            ) : (
              <>
                <p className="text-[10px] text-emerald-800 dark:text-emerald-300 uppercase tracking-wide font-semibold">
                  {extendPreview.preview.collectNow
                    ? "Collected now to extend"
                    : "Interest Due — carried into the new period"}
                </p>
                <p className="text-2xl font-bold tabular-nums text-emerald-900 dark:text-emerald-200">
                  {currencyOrDash(
                    extendPreview.preview.collectNow
                      ? extendPreview.preview.collectNow.amount
                      : extendPreview.preview.carryInterest,
                  )}
                </p>
                {extendPreview.preview.collectNow && (
                  // Each part the server collects, in the order it takes
                  // them, and its total: as sent, a dash when missing,
                  // never added up here.
                  <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-xs text-emerald-900 dark:text-emerald-200">
                    {collectNowRows(extendPreview.preview.collectNow).map((row) => (
                      <Fragment key={row.label}>
                        <dt>{row.label}</dt>
                        <dd className="text-right tabular-nums">{currencyOrDash(row.amount)}</dd>
                      </Fragment>
                    ))}
                    <dt className="font-semibold">Total collected now</dt>
                    <dd className="text-right font-semibold tabular-nums">
                      {currencyOrDash(extendPreview.preview.collectNow.amount)}
                    </dd>
                  </dl>
                )}
                {(extendPreview.preview.collectNow?.insurancePart ?? 0) > 0 && (
                  <p className="mt-1 text-xs text-emerald-800 dark:text-emerald-300">
                    The insurance premium still owed on the loan is collected first (interest-free).
                  </p>
                )}
                <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 border-t border-emerald-200 pt-2 text-xs text-emerald-900 dark:border-emerald-800 dark:text-emerald-200">
                  <dt>Interest carried over</dt>
                  <dd className="text-right tabular-nums">{formatCurrency(extendPreview.preview.carryInterest)}</dd>
                  <dt>{freshInterestLabel(extendPreview.preview.cycles, extendCycleUnit)}</dt>
                  <dd className="text-right tabular-nums">{formatCurrency(extendPreview.preview.freshInterest)}</dd>
                  <dt>New period&apos;s interest</dt>
                  <dd className="text-right tabular-nums">{formatCurrency(extendPreview.preview.newInterestDue)}</dd>
                  <dt className="font-semibold">New period&apos;s total due</dt>
                  <dd className="text-right font-semibold tabular-nums">{formatCurrency(extendPreview.preview.newTotalDue)}</dd>
                </dl>
                {(() => {
                  // With the new period's figures, not under what "pay"
                  // collects now: these months' interest is owed later.
                  const sentence = extensionCyclesSentence(extendPreview.preview.cycles, extendCycleUnit);
                  return sentence === null ? null : (
                    <p className="mt-1 text-xs font-medium text-emerald-900 dark:text-emerald-200">{sentence}</p>
                  );
                })()}
              </>
            )}
          </div>
          <div className="space-y-2">
            <Label className="text-xs">Interest Due Option</Label>
            <Select
              value={extendInterestOption}
              onValueChange={(v) => setExtendInterestOption(v as ExtensionInterestOption)}
            >
              <SelectTrigger className="w-full">
                {/* Render function, else the trigger shows the raw value */}
                <SelectValue>
                  {(value: string | null) =>
                    value === "defer" ? "Defer Outstanding Interest" : "Pay what's owed now"
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pay">
                  <span className="font-medium">Pay what&apos;s owed now</span>
                  <span className="block text-xs text-muted-foreground">
                    Pay the premium owed, late penalty and interest before extension
                  </span>
                </SelectItem>
                <SelectItem value="defer">
                  <span className="font-medium">Defer Outstanding Interest</span>
                  <span className="block text-xs text-muted-foreground">
                    Outstanding interest remains unpaid and is added to the total interest due
                  </span>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          {extendInterestOption === "pay" && (
            <MethodReferenceFields
              idPrefix="extend"
              options={PAYMENT_METHOD_OPTIONS}
              method={extendMethod}
              reference={extendReference}
              onChange={(next) => {
                setExtendMethod(next.method);
                setExtendReference(next.reference);
              }}
              referenceRequired={extendMethod !== "cash"}
              problem={extendReferenceProblem}
              autoReference={extendAutoReference}
              disabled={actionLoading}
            />
          )}
          <div className="space-y-2">
            <Label className="text-xs">Extension Details</Label>
            {/* Both from the server's preview; a dash until it answers, and
                for the cycles when it sent none. */}
            <dl className="grid grid-cols-2 gap-2">
              <div className="rounded-md border bg-muted/30 px-3 py-2">
                <dt className="text-xs text-muted-foreground">Due Date Moves</dt>
                <dd className="text-sm font-medium tabular-nums">
                  {extensionCyclesLabel(extendPreview.preview?.cycles ?? null, extendCycleUnit)}
                </dd>
              </div>
              <div className="rounded-md border bg-muted/30 px-3 py-2">
                <dt className="text-xs text-muted-foreground">New Due Date</dt>
                <dd className="text-sm font-medium">
                  {extendPreview.preview ? formatDate(extendPreview.preview.newDueDate) : "—"}
                </dd>
              </div>
            </dl>
          </div>
          <div className="space-y-2">
            <Label htmlFor="extend-remarks" className="text-xs">
              Remarks (optional)
            </Label>
            <Textarea
              id="extend-remarks"
              value={extendRemarks}
              onChange={(e) => setExtendRemarks(e.target.value)}
              placeholder="e.g. member requested extension"
              rows={2}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={actionLoading}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleExtendLoan}
              disabled={
                actionLoading || extendReferenceProblem !== null || !canConfirmExtension(extendPreview.preview)
              }
              className="bg-brand-blue text-brand-blue-foreground shadow-sm hover:bg-brand-blue-dark hover:shadow-md transition-all"
            >
              {actionLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Extending...
                </>
              ) : (
                <>
                  <CalendarPlus className="mr-2 h-4 w-4" />
                  Confirm Extension
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Partial-payment "Extend loan?" prompt (Process 2), shared with Payment Entry */}
      <PartialExtendPrompt
        open={partialExtendOpen}
        busy={actionLoading}
        memberStatus={loan.borrower?.status ?? null}
        onChoice={(choice) => void handlePartialExtendChoice(choice)}
      />

      {/* Void a payment: the reason is required, as the server requires it */}
      {approveTarget && (
        <ApproveConfirmDialog
          open={approveConfirmOpen}
          {...approveTarget.text}
          busy={approveLock.phase !== "idle"}
          onCancel={() => setApproveConfirmOpen(false)}
          onConfirm={() => void handleStepApprove()}
          opener={approveButtonRef}
        />
      )}

      {/* Void a registered existing loan: a confirm first, since it reverses its opening position. */}
      <ConfirmDeleteDialog
        open={registeredVoidOpen}
        {...registeredVoidConfirm(loanNumber)}
        busy={actionLoading}
        confirmLabel="Void Loan"
        onCancel={() => setRegisteredVoidOpen(false)}
        onConfirm={() => void handleVoidLoan()}
      />

      <ReasonDialog
        open={voidOpen}
        onOpenChange={setVoidOpen}
        {...voidPaymentDialog(voidTarget === null ? undefined : repaymentsById.get(voidTarget))}
        maxLength={LOAN_DECISION_NOTE_MAX}
        askPassword
        onConfirm={(reason, password) => (voidTarget === null ? Promise.resolve() : voidPayment(voidTarget, reason, password))}
      />

      {/* Approve or reject a pending adjustment, with remarks */}
      <ReasonDialog
        open={adjustmentDecisionOpen}
        onOpenChange={setAdjustmentDecisionOpen}
        {...adjustmentDecisionDialog(
          adjustmentDecision?.action ?? "approve",
          adjustmentDecision ? ADJUSTMENT_TYPE_LABELS[adjustmentDecision.adjustment.adjustment_type] : undefined,
        )}
        maxLength={LOAN_DECISION_NOTE_MAX}
        onConfirm={(remarks) =>
          adjustmentDecision === null
            ? Promise.resolve()
            : decideAdjustment(adjustmentDecision.adjustment.id, adjustmentDecision.action, remarks)
        }
      />

      {/* Cancel an approved adjustment before it is applied, with a reason */}
      <ReasonDialog
        open={cancelAdjustmentOpen}
        onOpenChange={setCancelAdjustmentOpen}
        {...cancelAdjustmentDialog(
          adjustmentToCancel ? ADJUSTMENT_TYPE_LABELS[adjustmentToCancel.adjustment_type] : undefined,
        )}
        maxLength={ADJUSTMENT_CANCEL_REASON_MAX}
        onConfirm={(reason) =>
          adjustmentToCancel === null ? Promise.resolve() : cancelAdjustment(adjustmentToCancel.id, reason)
        }
      />

      {/* Create Adjustment Dialog */}
      <Dialog open={createAdjustmentOpen} onOpenChange={setCreateAdjustmentOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Loan Adjustment</DialogTitle>
            <DialogDescription>
              Submit an adjustment request for loan {loanNumber}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label>Adjustment Type <span className="text-red-500">*</span></Label>
              <Select
                value={adjType}
                onValueChange={(v) => {
                  setAdjType(v as LoanAdjustmentType);
                  // Each type collects different figures — don't carry the
                  // previous type's numbers over.
                  resetAdjustmentValueFields();
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select adjustment type">
                    {(value: string | null) =>
                      value
                        ? (ADJUSTMENT_TYPE_LABELS[value] ?? value)
                        : "Select adjustment type"
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="penalty_waiver">Penalty Waiver</SelectItem>
                  <SelectItem value="balance_adjustment">Balance Adjustment</SelectItem>
                  <SelectItem value="term_extension">Term Extension</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="adj-description">Description</Label>
              <Input
                id="adj-description"
                placeholder="Brief description of the adjustment"
                value={adjDescription}
                onChange={(e) => setAdjDescription(e.target.value)}
              />
            </div>
            {/* Dynamic fields based on adjustment type */}
            {adjType === "balance_adjustment" && (
              <div className="space-y-1.5">
                <Label htmlFor="adj-target-principal">
                  Target Principal Balance <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="adj-target-principal"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  placeholder="0.00"
                  step="0.01"
                  value={adjTargetPrincipal}
                  onChange={(e) => setAdjTargetPrincipal(e.target.value)}
                  aria-describedby="adj-target-principal-help adj-target-principal-preview"
                />
                <p id="adj-target-principal-help" className="text-xs text-muted-foreground">
                  The principal the loan should carry after this adjustment. Interest and penalty are not entered here.
                </p>
                <BalanceAdjustmentPreviewBox
                  id="adj-target-principal-preview"
                  typed={adjTargetPrincipal.trim() !== ""}
                  valid={adjTarget !== null}
                  {...adjPreview}
                />
              </div>
            )}
            {adjType === "penalty_waiver" && (
              // The API waives a schedule's penalty in full — there is no
              // partial-amount waiver — so this states what will happen rather
              // than asking for a figure it would have to ignore.
              <div className="space-y-1.5">
                <Label>Penalties to Waive</Label>
                <div className="rounded-md border border-border bg-muted/40 px-3 py-2.5 text-sm">
                  <p className="font-medium">
                    All outstanding penalties on this loan will be waived.
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Penalties are waived in full per schedule; a partial amount cannot be waived.
                    This still requires approval before it is applied.
                  </p>
                </div>
              </div>
            )}
            {adjType === "term_extension" && (
              <div className="space-y-1.5">
                <Label htmlFor="adj-extend-term">
                  {extendsByMonth ? "Additional Months" : "Additional Instalments"} <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="adj-extend-term"
                  type="number"
                  min="1"
                  placeholder="e.g. 3"
                  value={adjAdditionalMonths}
                  onChange={(e) => setAdjAdditionalMonths(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Current term is {loanTerm ?? "—"} {loanTermUnitWord}
                  {adjAdditionalMonths && Number(adjAdditionalMonths) > 0
                    ? extendsByMonth
                      ? ` — this extends it to ${(loanTerm ?? 0) + Number(adjAdditionalMonths)} months.`
                      : ` — this adds ${Number(adjAdditionalMonths)} instalment(s).`
                    : "."}
                </p>
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="adj-remarks">Remarks</Label>
              <Textarea
                id="adj-remarks"
                placeholder="Additional notes..."
                value={adjRemarks}
                onChange={(e) => setAdjRemarks(e.target.value)}
              />
            </div>
          </div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4">
            <Button variant="outline" onClick={() => setCreateAdjustmentOpen(false)}>
              Cancel
            </Button>
            <Button
              className="bg-brand-orange text-brand-orange-foreground hover:bg-brand-orange-dark"
              onClick={handleCreateAdjustment}
              disabled={
                actionLoading ||
                (adjType === "balance_adjustment" &&
                  (adjPreview.preview === null || adjPreview.preview.adjustment === 0))
              }
            >
              <Plus className="mr-2 h-4 w-4" />
              Submit Adjustment
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Auto-Pay Dialog */}
      {loan && (
        <AutoPayToggleDialog
          loanId={loan.id}
          loanAccountNumber={loanNumber}
          currentEnabled={loan.auto_pay_enabled ?? false}
          currentCbsReference={loan.auto_pay_cbs_reference}
          open={autoPayDialogOpen}
          onOpenChange={(open) => {
            setAutoPayDialogOpen(open);
            if (!open) setAutoPayIsPostRelease(false);
          }}
          isPostRelease={autoPayIsPostRelease}
          onSuccess={(settings) => {
            setLoan((prev) => (prev ? applyAutoPaySettings(prev, settings) : prev));
            setAutoPayIsPostRelease(false);
          }}
        />
      )}
    </PageFill>
  );
}
