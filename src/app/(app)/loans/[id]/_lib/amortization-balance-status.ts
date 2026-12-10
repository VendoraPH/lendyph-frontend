import { currencyOrDash, toNumber } from "@/lib/report-format";
import type { AmortizationBalancePeriod } from "@/types/loan";

export type BalanceStatus = "paid" | "overdue" | "partial" | "upcoming" | "voided";

/**
 * The Amortization Balance tab's status for one period, from the server's
 * answer alone.
 *
 * Late is the server's `is_late` (unpaid past the grace period, the test
 * behind the summary's Overdue figure), never a comparison with today's date
 * here, which ignored the grace period. It outranks partial: a part-paid
 * period past its grace is still overdue.
 *
 * On a voided loan, which owes nothing (#450), a period that wasn't paid reads
 * "voided", never "upcoming" or "partial": nothing on it is still to come. A
 * paid period keeps "paid", as history.
 */
export function balanceStatus(
  period: Pick<AmortizationBalancePeriod, "status" | "is_late">,
  loanVoided = false,
): BalanceStatus {
  if (period.status === "paid") return "paid";
  if (loanVoided) return "voided";
  if (period.is_late) return "overdue";
  if (period.status === "partial") return "partial";
  return "upcoming";
}

/**
 * One owed figure on the Amortization Balance tab, as the server sent it. A
 * voided loan owes nothing (#450), so its balances come as null and read a
 * dash, never ₱0.00; a zero the server sent still reads ₱0.00.
 */
export function balanceFigure(value: number | string | null | undefined): string {
  return currencyOrDash(value);
}

/** Whether a period's penalty balance is owed (above zero); null owes nothing. */
export function penaltyOwed(value: number | string | null | undefined): boolean {
  return (toNumber(value) ?? 0) > 0;
}
