"use client";

import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatDate } from "@/lib/format";
import { historyShowsBuildUp, type HistoricalPaymentView } from "../_lib/historical-payments";

const money = (value: string | null) => (value === null ? "—" : formatCurrency(value));

/**
 * A registered existing loan's payments from before Lendy, above its Ledger:
 * each with its date, amount, method and reference, and the parts the release
 * engine allocated, as the server sends them. They are no receipts, so they
 * have no receipt, Void or share action.
 */
export function HistoricalPayments({ rows }: { rows: readonly HistoricalPaymentView[] }) {
  if (rows.length === 0) return null;
  const buildUp = historyShowsBuildUp(rows);
  return (
    <section aria-labelledby="historical-payments-title" className="border-b">
      <div className="px-4 pt-3 pb-2">
        <h3 id="historical-payments-title" className="text-sm font-medium">
          Payments before Lendy
        </h3>
        <p className="text-xs text-muted-foreground">
          Recorded at registration from the cooperative&rsquo;s records. They have no Lendy receipt and can&rsquo;t be voided.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-y bg-muted/50 text-muted-foreground">
              <th className="px-3 py-2 text-left">Date</th>
              <th className="px-3 py-2 text-left">Reference</th>
              <th className="px-3 py-2 text-left">Method</th>
              <th className="px-3 py-2 text-right">Amount</th>
              <th className="px-3 py-2 text-right">Principal</th>
              <th className="px-3 py-2 text-right">Interest</th>
              <th className="px-3 py-2 text-right">Penalty</th>
              <th className="px-3 py-2 text-right">Insurance Premium</th>
              {buildUp && <th className="px-3 py-2 text-right">Build-Up</th>}
              <th className="px-3 py-2 text-left">Remarks</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b last:border-b-0">
                <td className="px-3 py-2 whitespace-nowrap">{row.date ? formatDate(row.date) : "—"}</td>
                <td className="px-3 py-2">{row.reference ?? "—"}</td>
                <td className="px-3 py-2">{row.method}</td>
                <td className="px-3 py-2 text-right font-semibold tabular-nums">{money(row.amount)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{money(row.principal)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{money(row.interest)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{money(row.penalty)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{money(row.insurance)}</td>
                {buildUp && <td className="px-3 py-2 text-right tabular-nums">{money(row.buildUp)}</td>}
                <td className="px-3 py-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline" className="shrink-0 text-[10px] px-1 py-0">
                      {row.label}
                    </Badge>
                    {row.remarks ? <span className="text-muted-foreground">{row.remarks}</span> : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
