"use client";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { notifyError } from "@/lib/notify";
import { repaymentService } from "@/services";
import { PermissionButton, RouteGuard, TablePagination } from "@/components/common";
import { PageFill, ScrollBox } from "@/components/common/page-fill";
import { hasIllustration, Illustration } from "@/components/common/illustration";
import { OwnPasswordField } from "@/components/common/own-password-field";
import { emptyArt } from "@/lib/illustrations";
import { FIT_CLASSES } from "@/lib/page-fill";
import { useOwnPassword } from "@/hooks/use-own-password";
import { SEARCH_DEBOUNCE_MS } from "@/hooks/use-search-page";
import { useSubmitGuard } from "@/hooks/use-submit-guard";
import type { Repayment } from "@/types";
import { Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Search,
  ReceiptText,
  Ban,
  AlertTriangle,
  Eye,
  CheckCircle2,
  XCircle,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  PAYMENT_PAGE_SIZE,
  pageToStepBackTo,
  paymentAmountFigures,
  paymentListKey,
  paymentListParams,
  paymentRemarks,
  paymentStatusBreakdown,
  readPaymentPage,
  shownPaymentPage,
  totalFigure,
  voidedByName,
  type PaymentPage,
} from "./_lib/payment-history";
import {
  formatCurrency as formatPHP,
  formatDate,
  formatDateTime,
} from "@/lib/format";
import { loanNumberLabel } from "@/lib/loan-number";

// ── Types ──

type PaymentMethod = "cash" | "bank_transfer" | "gcash" | "maya" | "online";
type PaymentStatus = "completed" | "voided";

interface MockPayment {
  id: number;
  receipt_number: string;
  borrower_name: string;
  borrower_id: number;
  loan_account: string;
  loan_id: number;
  date: string;
  amount: number;
  penalty_amount: number;
  insurance_applied: number;
  method: PaymentMethod;
  status: PaymentStatus;
  collected_by: string;
  balance_before: number;
  balance_after: number;
  reference_number?: string;
  remarks?: string;
  void_reason?: string;
  voided_by?: string;
  voided_at?: string;
}

function mapRepaymentToRow(r: Repayment): MockPayment {
  const p = r as Repayment & Record<string, unknown>;
  const loanRel = p.loan as
    | {
        id?: number;
        display_number?: string | null;
        loan_account_number?: string;
        external_loan_no?: string | null;
        application_number?: string;
        borrower?: { id?: number; full_name?: string; name?: string; first_name?: string; last_name?: string };
        borrower_id?: number;
        borrower_name?: string;
      }
    | undefined;
  const borrowerRel = p.borrower as
    | { id?: number; full_name?: string; name?: string; first_name?: string; last_name?: string }
    | undefined;
  return {
    id: p.id,
    receipt_number: (p.receipt_number as string) || `RCP-${String(p.id).padStart(8, "0")}`,
    borrower_name:
      loanRel?.borrower?.full_name ||
      loanRel?.borrower?.name ||
      loanRel?.borrower_name ||
      borrowerRel?.full_name ||
      borrowerRel?.name ||
      (p.borrower_name as string) ||
      "—",
    borrower_id:
      loanRel?.borrower?.id ??
      loanRel?.borrower_id ??
      borrowerRel?.id ??
      (p.borrower_id as number) ??
      0,
    loan_account:
      (p.loan_display_number as string) ||
      loanNumberLabel(loanRel, "") ||
      (p.loan_account_number as string) ||
      (p.loan_account as string) ||
      "—",
    loan_id: p.loan_id ?? loanRel?.id ?? 0,
    date: p.payment_date,
    amount:
      (p.amount as number) ||
      p.amount_paid ||
      0,
    penalty_amount:
      (p.penalty_applied as number) ||
      (p.penalty_paid as number) ||
      (p.penalty_amount as number) ||
      0,
    insurance_applied: Number(p.insurance_applied ?? 0) || 0,
    method: ((p.method as PaymentMethod) || "cash"),
    status: (p.status === "voided" ? "voided" : "completed") as PaymentStatus,
    collected_by: (p.collected_by as string) || "—",
    balance_before: (p.balance_before as number) || 0,
    balance_after: (p.balance_after as number) || 0,
    reference_number: p.reference_number as string | undefined,
    remarks: paymentRemarks(p.remarks),
    void_reason: p.void_reason || undefined,
    voided_by: p.status === "voided" ? voidedByName(p) : undefined,
    voided_at: p.voided_at || undefined,
  };
}

// ── Helpers ──

const METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Cash",
  bank_transfer: "Bank Transfer",
  gcash: "GCash",
  maya: "Maya",
  online: "Online",
};

/** Why Void is disabled for a role without `payments:void`. */
const VOID_DENIED_TOOLTIP = "Your role doesn't have permission to void payments";

// ── Void Payment Dialog ──

interface VoidDialogProps {
  payment: MockPayment | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Rejects when the payment wasn't voided. */
  onVoid: (id: number, reason: string, password: string) => Promise<void>;
}

function VoidPaymentDialog({
  payment,
  open,
  onOpenChange,
  onVoid,
}: VoidDialogProps) {
  const [reason, setReason] = useState("");
  const ownPassword = useOwnPassword();
  const { submitting, run } = useSubmitGuard();

  const canSubmit = reason.trim().length > 0 && ownPassword.entered && !submitting;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payment || !canSubmit) return;
    // A refused password keeps the window and the reason; its words show
    // beside the field. Any other failure closes the window with a message.
    const close = await run(() =>
      ownPassword
        .attempt((password) => onVoid(payment.id, reason.trim(), password))
        .catch((err: unknown) => {
          // The server explains a refusal (e.g. a payment made before an extension).
          notifyError(err, "We couldn't void the payment. Please try again.");
          return true;
        }),
    );
    if (!close) return;
    setReason("");
    onOpenChange(false);
  };

  const handleClose = (v: boolean) => {
    if (submitting) return;
    if (!v) {
      setReason("");
      ownPassword.clear();
    }
    onOpenChange(v);
  };

  if (!payment) return null;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <Ban className="h-5 w-5" />
            Void Payment
          </DialogTitle>
          <DialogDescription>
            This will reverse the payment and restore the loan balance.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Payment Summary */}
          <div className="rounded-lg border bg-muted/40 p-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Receipt #</span>
              <span className="font-mono font-medium">
                {payment.receipt_number}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Member</span>
              <span className="font-medium">{payment.borrower_name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Loan Account</span>
              <span className="font-mono">{payment.loan_account}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Amount</span>
              <span className="font-bold text-green-700">
                {paymentAmountFigures(payment).amount}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Date</span>
              <span>{formatDate(payment.date)}</span>
            </div>
            <Separator />
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Principal Balance Before</span>
              <span>{formatPHP(payment.balance_before)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Principal Balance After Void</span>
              <span className="text-brand-orange font-medium">
                {formatPHP(payment.balance_before)}
              </span>
            </div>
          </div>

          {/* Reason */}
          <div className="space-y-2">
            <Label htmlFor="void-reason">
              Reason for Voiding{" "}
              <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id="void-reason"
              placeholder="Explain why this payment is being voided..."
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            />
          </div>

          {/* Warning */}
          <div className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
            <p>
              This action requires admin authorization and cannot be undone. The
              loan&apos;s principal balance will be restored to{" "}
              <strong>{formatPHP(payment.balance_before)}</strong>
              {payment.insurance_applied > 0 ? (
                <>
                  , and the <strong>{formatPHP(payment.insurance_applied)}</strong> insurance
                  premium this payment collected will be owed again.
                </>
              ) : (
                "."
              )}
            </p>
          </div>

          <OwnPasswordField {...ownPassword.field} />

          <div className="flex justify-end gap-3 pt-1">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => handleClose(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!canSubmit}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 mr-1 animate-spin" aria-hidden="true" />
              ) : (
                <Ban className="h-4 w-4 mr-1" />
              )}
              {submitting ? "Voiding..." : "Void Payment"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Status Badge ──

function StatusBadge({ status }: { status: PaymentStatus }) {
  if (status === "completed") {
    return (
      <Badge className="bg-green-100 text-green-700 border border-green-200 gap-1">
        <CheckCircle2 className="h-3 w-3" />
        Completed
      </Badge>
    );
  }
  return (
    <Badge className="bg-red-100 text-red-700 border border-red-200 gap-1">
      <XCircle className="h-3 w-3" />
      <span className="line-through">Voided</span>
    </Badge>
  );
}

// ── Mobile Payment Card ──

function PaymentCard({
  payment,
  onVoidClick,
}: {
  payment: MockPayment;
  onVoidClick: (p: MockPayment) => void;
}) {
  const isVoided = payment.status === "voided";

  return (
    <Card className={cn("overflow-hidden", isVoided && "opacity-75")}>
      <CardContent className="p-4 space-y-3">
        {/* Header row */}
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-mono text-xs text-muted-foreground">
              {payment.receipt_number}
            </p>
            <p className="font-semibold text-sm mt-0.5">
              {payment.borrower_name}
            </p>
            <p className="font-mono text-xs text-muted-foreground">
              {payment.loan_account}
            </p>
          </div>
          <StatusBadge status={payment.status} />
        </div>

        <Separator />

        {/* Details grid */}
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div>
            <p className="text-xs text-muted-foreground">Date</p>
            <p className="font-medium">{formatDate(payment.date)}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Amount</p>
            <p
              className={cn(
                "font-bold",
                isVoided
                  ? "text-muted-foreground line-through"
                  : "text-green-700"
              )}
            >
              {paymentAmountFigures(payment).amount}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Method</p>
            <p className="font-medium">{METHOD_LABELS[payment.method]}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Collected By</p>
            <p className="font-medium text-xs">{payment.collected_by}</p>
          </div>
        </div>

        {/* Void audit trail */}
        {isVoided && payment.voided_by && (
          <div className="rounded bg-red-50 border border-red-100 p-2 text-xs text-red-700">
            <p className="font-medium">
              Voided by {payment.voided_by} on{" "}
              {payment.voided_at ? formatDateTime(payment.voided_at) : "—"}
            </p>
            <p className="mt-0.5 text-red-600">
              Reason: {payment.void_reason}
            </p>
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-2 pt-1">
          <Link href={`/payments/${payment.id}`} className="flex-1">
            <Button variant="outline" size="sm" className="w-full gap-1">
              <Eye className="h-3 w-3" />
              View Receipt
            </Button>
          </Link>
          {!isVoided && (
            <PermissionButton
              permission="payments:void"
              tooltip={VOID_DENIED_TOOLTIP}
              wrapperClassName="flex-1"
              variant="outline"
              size="sm"
              className="flex-1 gap-1 text-destructive border-destructive/30 hover:bg-destructive/5"
              onClick={() => onVoidClick(payment)}
            >
              <Ban className="h-3 w-3" />
              Void
            </PermissionButton>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

// ── Main Page ──

function PaymentHistoryContent() {
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [statusTab, setStatusTab] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [voidTarget, setVoidTarget] = useState<MockPayment | null>(null);
  const [voidDialogOpen, setVoidDialogOpen] = useState(false);

  // One request per settled change: the rows, the count and the cards all come
  // from its answer. Only the latest request's answer is kept, so a slow answer
  // never replaces a newer one.
  const params = useMemo(
    () => paymentListParams({ search, dateFrom, dateTo, status: statusTab, page }),
    [search, dateFrom, dateTo, statusTab, page]
  );
  const requestKey = paymentListKey(params, reload);
  const [request, setRequest] = useState(() => ({ key: requestKey, params }));
  const [answer, setAnswer] = useState<PaymentPage<MockPayment> | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(
      () => setRequest((prev) => (prev.key === requestKey ? prev : { key: requestKey, params })),
      SEARCH_DEBOUNCE_MS
    );
    return () => clearTimeout(t);
  }, [requestKey, params]);

  useEffect(() => {
    let current = true;
    repaymentService
      .listPage(request.params)
      .then((body) => {
        if (!current) return;
        const rows = (body?.data ?? []).map(mapRepaymentToRow);
        const stepBack = pageToStepBackTo({
          rows: rows.length,
          page: Number(request.params.page),
          lastPage: body?.meta?.last_page,
        });
        if (stepBack !== null) {
          setPage(stepBack);
          return;
        }
        setAnswer(readPaymentPage({ data: rows, meta: body?.meta }, request.key));
        setFailedKey(null);
      })
      .catch((err) => {
        if (!current) return;
        setAnswer(readPaymentPage<MockPayment>(null, request.key));
        setFailedKey(request.key);
        notifyError(err, "We couldn't load the payment history. Please try again.");
      });
    return () => {
      current = false;
    };
  }, [request]);

  const shown = shownPaymentPage(answer, requestKey);
  // The module's picture while nothing is searched or filtered.
  const emptyPicture = emptyArt(
    "emptyPayments",
    search.trim() !== "" || dateFrom !== "" || dateTo !== "" || statusTab !== "all"
  );
  const payments = shown.rows;
  const loading = shown.pending;
  const failed = !loading && failedKey === requestKey;

  const changeFilter = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setPage(1);
  };

  const handleVoidClick = (p: MockPayment) => {
    setVoidTarget(p);
    setVoidDialogOpen(true);
  };

  const handleVoid = async (id: number, reason: string, password: string) => {
    await repaymentService.void(id, { void_reason: reason, password });
    toast.success("Payment voided");
    setReload((n) => n + 1);
  };

  return (
    <PageFill className="gap-4 fit:gap-3">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Payment History</h1>
        <p className="text-muted-foreground">
          View and manage all payment transactions
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="fit:gap-1 fit:py-3">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">
              Total Collected
            </CardTitle>
            <CheckCircle2 className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold fit:text-xl text-green-700">
              {totalFigure(shown.totals?.collected)}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              From completed payments
            </p>
          </CardContent>
        </Card>

        <Card className="fit:gap-1 fit:py-3">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Voided</CardTitle>
            <XCircle className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold fit:text-xl text-destructive">
              {totalFigure(shown.totals?.voided)}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Reversed transactions
            </p>
          </CardContent>
        </Card>

        <Card className="fit:gap-1 fit:py-3">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Insurance Premium Collected</CardTitle>
            <ShieldCheck className="h-4 w-4 text-purple-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold fit:text-xl text-purple-700 dark:text-purple-300">
              {totalFigure(shown.totals?.insurance)}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Included in Total Collected
            </p>
          </CardContent>
        </Card>

        <Card className="fit:gap-1 fit:py-3">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">
              Transactions Count
            </CardTitle>
            <ReceiptText className="h-4 w-4 text-brand-orange" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold fit:text-xl">{shown.total ?? "—"}</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {paymentStatusBreakdown(shown.stats, { search, dateFrom, dateTo })}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Status Tabs + Table */}
      <Card className={cn(FIT_CLASSES.section, "fit:gap-3 fit:py-3")}>
        <CardHeader className="pb-0">
          {/* The title, the status tabs and the filters share one row on wide
              screens, so the table keeps the height. */}
          <div className="flex flex-col gap-4 lg:flex-row lg:flex-wrap lg:items-end">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 lg:justify-start lg:gap-4">
              <CardTitle className="text-sm font-medium">
                Transactions ({shown.total ?? "—"})
              </CardTitle>
              <Tabs value={statusTab} onValueChange={changeFilter(setStatusTab)}>
                <TabsList>
                  <TabsTrigger value="all">All</TabsTrigger>
                  <TabsTrigger value="completed">Completed</TabsTrigger>
                  <TabsTrigger value="voided">Voided</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end lg:min-w-0 lg:flex-1">
              {/* Search */}
              <div className="min-w-48 flex-1 space-y-1.5">
                <Label className="text-xs text-muted-foreground">Search</Label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Receipt #, member name, or loan account..."
                    value={search}
                    onChange={(e) => changeFilter(setSearch)(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>

              {/* Date range */}
              <div className="flex gap-2 items-end">
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">From</Label>
                  <Input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => changeFilter(setDateFrom)(e.target.value)}
                    className="w-36"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">To</Label>
                  <Input
                    type="date"
                    value={dateTo}
                    onChange={(e) => changeFilter(setDateTo)(e.target.value)}
                    className="w-36"
                  />
                </div>
              </div>

              {/* Reset filters */}
              {(search || dateFrom || dateTo) && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSearch("");
                    setDateFrom("");
                    setDateTo("");
                    setPage(1);
                  }}
                >
                  Clear
                </Button>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className={cn("pt-4 fit:pt-0 transition-opacity", FIT_CLASSES.section, loading && payments.length > 0 && "opacity-60")} aria-busy={loading}>
          {/* Desktop Table */}
          <ScrollBox className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Receipt #</TableHead>
                  <TableHead>Member</TableHead>
                  <TableHead>Loan Account</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payments.map((payment) => {
                  const isVoided = payment.status === "voided";
                  const figures = paymentAmountFigures(payment);
                  return (
                    <TableRow
                      key={payment.id}
                      className={cn(isVoided && "opacity-60")}
                    >
                      <TableCell>
                        <span className="font-mono text-xs">
                          {payment.receipt_number}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div>
                          <p className="font-medium text-sm">
                            {payment.borrower_name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            ID #{payment.borrower_id}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="font-mono text-xs">
                          {payment.loan_account}
                        </span>
                      </TableCell>
                      <TableCell className="text-sm">
                        {formatDate(payment.date)}
                      </TableCell>
                      <TableCell className="text-right">
                        <span
                          className={cn(
                            "font-semibold tabular-nums",
                            isVoided
                              ? "text-muted-foreground line-through"
                              : "text-green-700"
                          )}
                        >
                          {figures.amount}
                        </span>
                        {figures.penaltyNote && (
                          <p className="text-xs text-amber-600 text-right">
                            {figures.penaltyNote}
                          </p>
                        )}
                        {figures.insuranceNote && (
                          <p className="text-xs text-muted-foreground text-right">
                            {figures.insuranceNote}
                          </p>
                        )}
                      </TableCell>
                      <TableCell>
                        <span className="text-sm">
                          {METHOD_LABELS[payment.method]}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="space-y-1">
                          <StatusBadge status={payment.status} />
                          {isVoided && payment.voided_by && (
                            <p className="text-xs text-muted-foreground">
                              by {payment.voided_by}
                            </p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-2">
                          <Link href={`/payments/${payment.id}`}>
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 gap-1 text-xs"
                            >
                              <Eye className="h-3 w-3" />
                              Receipt
                            </Button>
                          </Link>
                          {!isVoided && (
                            <PermissionButton
                              permission="payments:void"
                              tooltip={VOID_DENIED_TOOLTIP}
                              variant="outline"
                              size="sm"
                              className="h-7 gap-1 text-xs text-destructive border-destructive/30 hover:bg-destructive/5"
                              onClick={() => handleVoidClick(payment)}
                            >
                              <Ban className="h-3 w-3" />
                              Void
                            </PermissionButton>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {loading && payments.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className="h-32 text-center text-muted-foreground"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="size-4 animate-spin" />
                        Loading payments...
                      </span>
                    </TableCell>
                  </TableRow>
                )}
                {!loading && payments.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className="h-32 text-center text-muted-foreground"
                    >
                      {!failed && hasIllustration(emptyPicture) && (
                        <Illustration name={emptyPicture} className="mx-auto mb-3 block" />
                      )}
                      {failed ? "The payments couldn't be loaded." : "No payments found."}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>

            {/* Void audit details under the table */}
            {payments.some((p) => p.status === "voided") && (
              <div className="mt-4 space-y-2">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  Void Audit Trail
                </p>
                {payments
                  .filter((p) => p.status === "voided")
                  .map((p) => (
                    <div
                      key={p.id}
                      className="flex items-start gap-3 rounded-lg border border-red-100 bg-red-50/50 px-4 py-2 text-xs"
                    >
                      <XCircle className="h-3.5 w-3.5 mt-0.5 text-red-500 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <span className="font-mono text-red-700">
                          {p.receipt_number}
                        </span>{" "}
                        —{" "}
                        <span className="text-red-600">
                          Voided by {p.voided_by} on{" "}
                          {p.voided_at ? formatDateTime(p.voided_at) : "—"}
                        </span>
                        <span className="text-muted-foreground">
                          {" "}
                          — Reason: {p.void_reason}
                        </span>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </ScrollBox>

          {/* Mobile Cards */}
          <div className="grid gap-3 md:hidden">
            {payments.map((payment) => (
              <PaymentCard
                key={payment.id}
                payment={payment}
                onVoidClick={handleVoidClick}
              />
            ))}
            {loading && payments.length === 0 && (
              <div className="py-12 text-center text-muted-foreground text-sm inline-flex w-full items-center justify-center gap-2">
                <Loader2 className="size-4 animate-spin" />
                Loading payments...
              </div>
            )}
            {!loading && payments.length === 0 && (
              <div className="py-12 text-center text-muted-foreground text-sm">
                {!failed && hasIllustration(emptyPicture) && (
                  <Illustration name={emptyPicture} className="mx-auto mb-3 block" />
                )}
                {failed ? "The payments couldn't be loaded." : "No payments found."}
              </div>
            )}
          </div>

          {answer?.total != null && (
            <TablePagination
              page={page}
              perPage={PAYMENT_PAGE_SIZE}
              total={answer.total}
              perPageOptions={[PAYMENT_PAGE_SIZE]}
              onPageChange={setPage}
              onPerPageChange={() => setPage(1)}
            />
          )}
        </CardContent>
      </Card>

      {/* Void Payment Dialog */}
      <VoidPaymentDialog
        payment={voidTarget}
        open={voidDialogOpen}
        onOpenChange={setVoidDialogOpen}
        onVoid={handleVoid}
      />
    </PageFill>
  );
}

export default function PaymentHistoryPage() {
  return (
    <RouteGuard permission="payments:view" pageName="Payment History">
      <PaymentHistoryContent />
    </RouteGuard>
  );
}
