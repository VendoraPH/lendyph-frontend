import { currencyOrDash } from "@/lib/report-format";

interface TotalAmountDueProps {
  /** The server's amount due now (`amount_due_now`), shown as sent; null reads "—". */
  amount: number | null | undefined;
  /** Which periods it covers, from the server's figure ("Periods 3–4"). */
  periodLabel: string | null;
  /** The server answered only for today's date, not the picked payment date. */
  todayOnly: boolean;
}

/**
 * The Record Payment popup's Total Amount Due (ClickUp 14zfbg0fcda): the figure
 * the cashier checks before recording, set apart from the other amounts in a
 * brand-tinted panel with a large, bold amount. It shows the server's figure as
 * it comes, the same one the Total Dues Breakdown below splits into its parts;
 * nothing is added up here.
 *
 * Phones: the label sits above the amount; from `sm` they share a line.
 */
export function TotalAmountDue({ amount, periodLabel, todayOnly }: TotalAmountDueProps) {
  return (
    <div
      role="group"
      aria-labelledby="total-amount-due-label"
      className="flex flex-col gap-1 rounded-lg border-2 border-brand-orange/40 bg-brand-orange/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
    >
      <div className="min-w-0">
        <p
          id="total-amount-due-label"
          className="text-xs font-semibold uppercase tracking-wide text-orange-800 dark:text-orange-300"
        >
          Total Amount Due
        </p>
        {periodLabel !== null && <p className="text-xs text-muted-foreground break-words">{periodLabel}</p>}
        {todayOnly && <p className="text-xs text-muted-foreground">Shown for today&apos;s date only</p>}
      </div>
      <p className="text-2xl font-bold tabular-nums text-foreground sm:text-right sm:text-3xl">
        {currencyOrDash(amount)}
      </p>
    </div>
  );
}
