"use client";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { loanNumberLabel } from "@/lib/loan-number";
import { ArrowDown, ArrowUp, ArrowUpDown, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { PermissionButton } from "@/components/common";
import { hasIllustration, Illustration } from "@/components/common/illustration";
import type { EmptyIllustrationName } from "@/lib/illustrations";
import { AUTO_PAY_TOGGLE_GATE } from "@/lib/lending-write-gates";
import { formatCurrency, formatDate } from "@/lib/format";
import {
  LOAN_STATUS_COLORS,
  PAYMENT_FREQUENCY_LABELS,
} from "@/constants";
import { loanDisplayStatus, loanRowStatusLabel } from "@/constants/loan-status";
import type { Loan } from "@/types/loan";
import {
  loanBorrowerName,
  loanOutstandingText,
  loanProductName,
  loanTerm,
  offersAutoPay,
  type LoanSortKey,
  type SortDir,
} from "./utils";

export interface LoanTableProps {
  loans: Loan[];
  sort: { key: LoanSortKey; dir: SortDir };
  onSortChange: (key: LoanSortKey) => void;
  onRowClick: (id: number) => void;
  /** Turns Auto-Pay on or off; without it (Menu Visibility hides Auto-Pay) the column is left out. */
  onAutoPayClick?: (loan: Loan) => void;
  /** The picture over the "nothing found" row: the module's while unfiltered. */
  emptyIllustration?: EmptyIllustrationName;
}

interface ColumnDef {
  key: LoanSortKey;
  label: string;
  align?: "left" | "right";
}

const COLUMNS: ColumnDef[] = [
  { key: "application_number", label: "Application #" },
  { key: "borrower", label: "Member" },
  { key: "product", label: "Product" },
  { key: "amount", label: "Amount", align: "right" },
  { key: "term", label: "Term" },
  { key: "status", label: "Status" },
  { key: "created_at", label: "Date" },
];

export function LoanTable({
  loans,
  sort,
  onSortChange,
  onRowClick,
  onAutoPayClick,
  emptyIllustration,
}: LoanTableProps) {
  // The page puts the table in a ScrollBox, which scrolls it and pins its headings.
  return (
    <Table>
      <TableHeader>
        <TableRow>
          {/* The loan's own number (EXST-, LN- or an imported Loan No.); the list sorts only by application number, so this heading isn't a sort button. */}
          <TableHead>Loan No.</TableHead>
          {COLUMNS.map((col) => {
            const isActive = sort.key === col.key;
            const Icon = !isActive
              ? ArrowUpDown
              : sort.dir === "asc"
                ? ArrowUp
                : ArrowDown;
            return (
              <TableHead
                key={col.key}
                className={cn(col.align === "right" && "text-right")}
                aria-sort={isActive ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
              >
                <button
                  type="button"
                  onClick={() => onSortChange(col.key)}
                  className={cn(
                    "inline-flex items-center gap-1.5 hover:text-foreground transition-colors",
                    col.align === "right" && "ml-auto",
                    isActive ? "text-foreground" : "text-muted-foreground",
                  )}
                  aria-label={`Sort by ${col.label}`}
                >
                  {col.label}
                  <Icon className="h-3.5 w-3.5" />
                </button>
              </TableHead>
            );
          })}
          <TableHead className="text-right">Outstanding Balance</TableHead>
          {onAutoPayClick && <TableHead>Auto-Pay</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {loans.map((loan) => (
          <TableRow
            key={loan.id}
            className="cursor-pointer hover:bg-muted/50"
            onClick={() => onRowClick(loan.id)}
          >
            <TableCell className="font-mono text-sm font-medium">
              {loanNumberLabel(loan)}
            </TableCell>
            <TableCell className="font-mono text-sm text-muted-foreground">
              {loan.application_number}
            </TableCell>
            <TableCell className="font-medium">
              {loanBorrowerName(loan) || "—"}
            </TableCell>
            <TableCell className="text-muted-foreground">
              {loanProductName(loan) || "—"}
            </TableCell>
            <TableCell className="text-right font-medium">
              {formatCurrency(loan.principal_amount)}
            </TableCell>
            <TableCell className="text-muted-foreground">
              {loanTerm(loan) ?? 0}mo /{" "}
              {(PAYMENT_FREQUENCY_LABELS[
                (loan.frequency ?? loan.payment_frequency ?? "") as keyof typeof PAYMENT_FREQUENCY_LABELS
              ] ??
                loan.frequency ??
                loan.payment_frequency) ||
                "—"}
            </TableCell>
            <TableCell>
              <Badge variant="outline" className={LOAN_STATUS_COLORS[loanDisplayStatus(loan)]}>
                {loanRowStatusLabel(loan)}
              </Badge>
            </TableCell>
            <TableCell className="text-muted-foreground">
              {formatDate(loan.created_at)}
            </TableCell>
            <TableCell className="text-right font-medium tabular-nums">
              {loanOutstandingText(loan)}
            </TableCell>
            {onAutoPayClick && (
              <TableCell onClick={(e) => e.stopPropagation()}>
                {offersAutoPay(loan.status) ? (
                  <PermissionButton
                    permission={AUTO_PAY_TOGGLE_GATE.permission}
                    tooltip={AUTO_PAY_TOGGLE_GATE.tooltip}
                    variant="outline"
                    size="xs"
                    className="gap-1.5 rounded-full px-2.5 font-medium"
                    onClick={() => onAutoPayClick(loan)}
                  >
                    <Zap
                      className={cn(
                        "h-3 w-3",
                        loan.auto_pay_enabled
                          ? "text-blue-600"
                          : "text-muted-foreground",
                      )}
                    />
                    <span
                      className={
                        loan.auto_pay_enabled
                          ? "text-blue-700 dark:text-blue-300"
                          : "text-muted-foreground"
                      }
                    >
                      {loan.auto_pay_enabled ? "Enabled" : "Enable"}
                    </span>
                  </PermissionButton>
                ) : (
                  <span className="text-xs text-muted-foreground">—</span>
                )}
              </TableCell>
            )}
          </TableRow>
        ))}
        {loans.length === 0 && (
          <TableRow>
            <TableCell
              colSpan={COLUMNS.length + (onAutoPayClick ? 3 : 2)}
              className="h-24 text-center text-muted-foreground"
            >
              {emptyIllustration && hasIllustration(emptyIllustration) && (
                <Illustration name={emptyIllustration} className="mx-auto mb-3 block" />
              )}
              No loan applications found.
            </TableCell>
          </TableRow>
        )}
      </TableBody>
    </Table>
  );
}
