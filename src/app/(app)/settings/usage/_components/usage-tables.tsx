import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCurrency, formatDateTime } from "@/lib/format";
import type { UsageEvent, UsageEventsMeta } from "@/types/usage";
import { reversalNote, shortRef } from "../_lib/usage-view";

/** The month's figures per event type and its net list amount, as the server sends them. */
export function UsageTotals({ meta }: { meta: UsageEventsMeta }) {
  return (
    <section aria-label={`Totals for ${meta.month_label}`} className="shrink-0 space-y-2">
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {meta.totals.map((t) => (
          <div key={t.event_type} className="rounded-lg border p-3">
            <dt className="text-xs text-muted-foreground">{t.label}</dt>
            <dd className="text-lg font-semibold tabular-nums">{formatCurrency(t.list_amount)}</dd>
            <dd className="text-xs text-muted-foreground">
              {t.count} net · {t.charges} {t.charges === 1 ? "charge" : "charges"}, {t.reversals}{" "}
              {t.reversals === 1 ? "reversal" : "reversals"}
            </dd>
          </div>
        ))}
        <div className="rounded-lg border bg-muted/30 p-3">
          <dt className="text-xs text-muted-foreground">{meta.month_label}, list amount</dt>
          <dd className="text-lg font-semibold tabular-nums">{formatCurrency(meta.list_amount)}</dd>
        </div>
      </dl>
    </section>
  );
}

/** The month's events on this page, oldest first, each reversal naming the charge it undoes. */
export function UsageEventsTable({ events, monthLabel }: { events: readonly UsageEvent[]; monthLabel: string }) {
  if (events.length === 0) {
    return <p className="py-10 text-center text-sm text-muted-foreground">No billable events in {monthLabel}.</p>;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Date and time</TableHead>
          <TableHead>Event</TableHead>
          <TableHead>Entry</TableHead>
          <TableHead>Billing month</TableHead>
          <TableHead>Loan</TableHead>
          <TableHead>Reference</TableHead>
          <TableHead className="text-right">List amount</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {events.map((event) => {
          const note = reversalNote(event, events);
          return (
            <TableRow key={event.uuid}>
              <TableCell className="whitespace-nowrap">{formatDateTime(event.occurred_at)}</TableCell>
              <TableCell>{event.event_type_label}</TableCell>
              <TableCell>
                <Badge variant={event.entry === "reversal" ? "destructive" : "outline"}>{event.entry_label}</Badge>
                {note ? <p className="mt-1 text-xs text-muted-foreground">{note}</p> : null}
              </TableCell>
              <TableCell>{event.billing_period}</TableCell>
              <TableCell>{event.loan_display_number ?? "—"}</TableCell>
              <TableCell className="font-mono text-xs" title={event.uuid}>
                {shortRef(event.uuid)}
              </TableCell>
              <TableCell className="text-right tabular-nums">{formatCurrency(event.list_amount)}</TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
