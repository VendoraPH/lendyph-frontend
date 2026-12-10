/**
 * Settings → Vendora Billing Link (CRM sales wave S4, contract B): the site's
 * usage feed for Vendora's billing. Money is the server's two-decimal peso
 * string; the browser adds nothing up. Date-times are ISO 8601 as the API
 * serialises them; dates are `Y-m-d`.
 */

/** What a feed record is: `new_release`, `restructure_release` or `existing_loan_registration`. */
export type VendorUsageKind = "new_release" | "restructure_release" | "existing_loan_registration";

/** A charge, or the reversal of one (a voided registration). */
export type VendorUsageEntry = "charge" | "reversal";

/** The feed endpoint a pull read. */
export type VendorUsageEndpoint = "events" | "daily-totals" | "key";

/** The active usage token, by its prefix only: the token itself is shown once, when issued. */
export interface VendorUsageToken {
  active: boolean;
  /** e.g. `vu_ab12`. */
  prefix: string;
  issued_at: string | null;
  issued_by: string | null;
  last_used_at: string | null;
}

/** `GET /settings/vendor-usage`, and the answer to every change. */
export interface VendorUsageSettings {
  /** The site's feed switch. */
  enabled: boolean;
  /** Whether each record also carries the loan's principal. */
  amounts_shared: boolean;
  /** IPv4/IPv6 addresses or CIDR ranges; empty means any address. */
  allowed_ips: string[];
  token: VendorUsageToken | null;
  /** The first 16 hex of the CSV signing key's SHA-256; null until the key exists. */
  public_key_fingerprint: string | null;
  /** e.g. `https://api.<host>/api/vendor-usage/v1`. */
  feed_url: string;
  /** Whether the administrator override is open for this sign-in. */
  override_open: boolean;
  /** When this sign-in's administrator override closes; null when it isn't open. */
  override_expires_at?: string | null;
  first_event_at: string | null;
}

/** `PATCH /settings/vendor-usage`: only the fields being changed. */
export interface VendorUsageChanges {
  enabled?: boolean;
  amounts_shared?: boolean;
  allowed_ips?: string[];
}

/** `POST /settings/vendor-usage/token`: the only time the token is shown. */
export interface VendorUsageIssuedToken {
  token: string;
  settings: VendorUsageSettings;
}

/** One feed read, from the site's audit trail. */
export interface VendorUsagePull {
  id: number;
  at: string;
  endpoint: VendorUsageEndpoint;
  count: number | null;
  window_from: string | null;
  window_to: string | null;
  description: string;
}

/** One billed event, with the site's own loan number. */
export interface VendorUsageBilledEvent {
  id: number;
  occurred_at: string;
  kind: VendorUsageKind;
  entry: VendorUsageEntry;
  loan_id: number | null;
  loan_display_number: string | null;
  /**
   * 64 lowercase hex: what the CRM's statement line carries. Null until the
   * site's keys exist (the feed was never turned on and no token was issued).
   */
  ref: string | null;
  /** Two-decimal pesos, as the server sent it. */
  principal: string | null;
}

/** `meta.counts`: per kind, the month's charges and reversals. */
export type VendorUsageCounts = Partial<Record<VendorUsageKind, { charge: number; reversal: number }>>;

/** A page of a list, read from Laravel's paginator. */
export interface VendorUsagePage<T> {
  rows: T[];
  page: number;
  lastPage: number;
  perPage: number;
  total: number;
}

export interface VendorUsageBilledEventsPage extends VendorUsagePage<VendorUsageBilledEvent> {
  counts: VendorUsageCounts;
}

/** The signed monthly CSV. */
export interface VendorUsageExportFile {
  blob: Blob;
  filename: string | null;
}
