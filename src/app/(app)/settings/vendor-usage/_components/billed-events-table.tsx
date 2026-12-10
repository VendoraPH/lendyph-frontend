import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCurrency, formatDateTime } from "@/lib/format";
import type { VendorUsageBilledEvent, VendorUsageCounts } from "@/types/vendor-usage";
import { countRows, countText, entryLabel, kindLabel, shortRef } from "../_lib/vendor-usage-view";
import { CopyButton } from "./copy-button";

/** The month's counts by kind and entry, as `meta.counts` sends them. */
export function BilledEventCounts({ counts, monthLabel }: { counts: VendorUsageCounts; monthLabel: string }) {
  return (
    <dl aria-label={`Counts for ${monthLabel}`} className="grid shrink-0 grid-cols-1 gap-3 sm:grid-cols-3">
      {countRows(counts).map((row) => (
        <div key={row.kind} className="rounded-lg border p-3">
          <dt className="text-xs text-muted-foreground">{row.label}</dt>
          <dd className="text-sm font-medium tabular-nums">{countText(row.charge, row.reversal)}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The month's billed events with this site's own loan numbers and each
 * reference, so any line on Vendora's statement can be checked here. The
 * principal is the server's figure, only formatted.
 */
export function BilledEventsTable({ events, monthLabel }: { events: readonly VendorUsageBilledEvent[]; monthLabel: string }) {
  if (events.length === 0) {
    return <p className="py-10 text-center text-sm text-muted-foreground">No billed events in {monthLabel}.</p>;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Date and time</TableHead>
          <TableHead>Kind</TableHead>
          <TableHead>Entry</TableHead>
          <TableHead>Loan</TableHead>
          <TableHead>Reference</TableHead>
          <TableHead className="text-right">Principal</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {events.map((event) => (
          <TableRow key={event.id}>
            <TableCell className="whitespace-nowrap">{formatDateTime(event.occurred_at)}</TableCell>
            <TableCell>{kindLabel(event.kind)}</TableCell>
            <TableCell>
              <Badge variant={event.entry === "reversal" ? "destructive" : "outline"}>{entryLabel(event.entry)}</Badge>
            </TableCell>
            <TableCell className="whitespace-nowrap">{event.loan_display_number ?? "—"}</TableCell>
            <TableCell>
              <span className="flex items-center gap-1">
                <code className="font-mono text-xs" title={event.ref ?? undefined}>
                  {shortRef(event.ref)}
                </code>
                {event.ref !== null && (
                  <CopyButton text={event.ref} label="Copy the whole reference" copied="Reference copied" />
                )}
              </span>
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {event.principal === null ? "—" : formatCurrency(event.principal)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
