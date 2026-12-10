/**
 * Settings → Usage (Existing Loans plan §4): the deployment's billable events
 * for one billing month, Manila time. Every amount is the server's list
 * amount, a two-decimal string (a reversal's is negative); the browser adds
 * nothing up.
 */
export interface UsageEvent {
  uuid: string;
  event_type: string;
  event_type_label: string;
  /** `charge` or `reversal`. */
  entry: string;
  entry_label: string;
  /** ISO 8601 with the Manila offset. */
  occurred_at: string;
  /** `YYYY-MM`. */
  billing_period: string;
  list_amount: string;
  currency: string;
  /** The charge a reversal undoes; null on a charge. */
  reverses_uuid: string | null;
  loan_display_number: string | null;
}

/** One event type's figures for the month (every type is listed, zero when it has none). */
export interface UsageTypeTotal {
  event_type: string;
  label: string;
  charges: number;
  reversals: number;
  /** Charges less reversals. */
  count: number;
  list_amount: string;
}

export interface UsageEventsMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
  month: string;
  month_label: string;
  totals: UsageTypeTotal[];
  /** The month's net list amount. */
  list_amount: string;
}

/** `GET /usage/events?month=YYYY-MM`. */
export interface UsageEventsResponse {
  data: UsageEvent[];
  meta: UsageEventsMeta;
}
