/**
 * Settings → Vendora Billing Link, as the page shows it (CRM sales wave S4).
 * Words for the server's keys, the month it reads, the allow-list's working
 * copy and the shown-once token. Every figure is the server's; nothing is
 * added up here. Pure, so it runs under `tsx --test`.
 */
import { validationErrors } from "@/lib/api-error";
import { formatDate } from "@/lib/format";
import type {
  VendorUsageCounts,
  VendorUsageEndpoint,
  VendorUsageEntry,
  VendorUsageKind,
  VendorUsageSettings,
} from "@/types/vendor-usage";

/** The page's title and its Settings menu entry: the Billing Link and the Settings Link share it. */
export const PAGE_TITLE = "Vendora Link";

export const KIND_ORDER: readonly VendorUsageKind[] = ["new_release", "restructure_release", "existing_loan_registration"];

export const KIND_LABELS: Readonly<Record<VendorUsageKind, string>> = {
  new_release: "New loan release",
  restructure_release: "Restructure release",
  existing_loan_registration: "Existing loan registration",
};

export const ENTRY_LABELS: Readonly<Record<VendorUsageEntry, string>> = {
  charge: "Charge",
  reversal: "Reversal",
};

export const ENDPOINT_LABELS: Readonly<Record<VendorUsageEndpoint, string>> = {
  events: "Usage events",
  "daily-totals": "Daily totals",
  key: "Public key",
};

/** A key the page has no words for yet, in words all the same ("new_kind" → "New kind"), never raw. */
function inWords(key: string): string {
  const words = key.replace(/[_-]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Unknown";
}

const labelFrom = <K extends string>(map: Readonly<Record<K, string>>, key: string): string =>
  Object.prototype.hasOwnProperty.call(map, key) ? map[key as K] : inWords(key);

export const kindLabel = (kind: string): string => labelFrom(KIND_LABELS, kind);
export const entryLabel = (entry: string): string => labelFrom(ENTRY_LABELS, entry);
export const endpointLabel = (endpoint: string): string => labelFrom(ENDPOINT_LABELS, endpoint);

/** One line per kind, in the feed's order, as `meta.counts` sends them (a kind it leaves out reads 0). */
export function countRows(counts: VendorUsageCounts): { kind: VendorUsageKind; label: string; charge: number; reversal: number }[] {
  return KIND_ORDER.map((kind) => ({
    kind,
    label: KIND_LABELS[kind],
    charge: counts[kind]?.charge ?? 0,
    reversal: counts[kind]?.reversal ?? 0,
  }));
}

/** "3 charges, 1 reversal". */
export function countText(charge: number, reversal: number): string {
  return `${charge} ${charge === 1 ? "charge" : "charges"}, ${reversal} ${reversal === 1 ? "reversal" : "reversals"}`;
}

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;
const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** Whether the picker holds a whole month (`YYYY-MM`). */
export function isMonth(value: string): boolean {
  return MONTH.test(value);
}

/**
 * Whether a month has ended by a Manila day (`Y-m-d`): only an ended month's
 * usage can be downloaded, as the server signs nothing for the current or a
 * future month.
 */
export function monthEnded(month: string, today: string): boolean {
  return isMonth(month) && month < monthOf(today);
}

/** The month a Manila day (`Y-m-d`) falls in: the page opens on it. */
export function monthOf(day: string): string {
  return day.slice(0, 7);
}

/** "2026-12" → "December 2026"; read from the text, so no time zone can move it. */
export function monthWords(month: string): string {
  const match = MONTH.exec(month);
  return match ? `${MONTH_NAMES[Number(match[2]) - 1]} ${match[1]}` : month;
}

/** The download button's words. */
export function downloadLabel(month: string): string {
  return `Download usage for ${monthWords(month)}`;
}

/** The CSV's name: the server's, else one naming the month. */
export function exportFileName(month: string, fromServer: string | null): string {
  return fromServer ?? `vendora-usage-${month}.csv`;
}

/** A reference's first 12 characters, enough to tell rows apart; Copy takes the whole of it. */
export function shortRef(ref: string | null): string {
  if (ref === null || ref === "") return "—";
  return ref.length > 12 ? `${ref.slice(0, 12)}…` : ref;
}

/**
 * Whether the administrator override is open now, and until when: the time
 * this page was told when the password was typed here, else the server's
 * `override_expires_at` (it may have been opened on Menu Visibility). An end
 * time already past reads closed, whatever the last answer said; the server
 * still decides every change.
 */
export function overrideState(
  settings: Pick<VendorUsageSettings, "override_open" | "override_expires_at"> | null,
  typedHereUntil: string | null,
  now: number,
): { open: boolean; until: string | null } {
  if (settings?.override_open !== true) return { open: false, until: null };
  const until = typedHereUntil ?? settings.override_expires_at ?? null;
  if (until !== null) {
    const ends = Date.parse(until);
    if (!Number.isNaN(ends) && ends <= now) return { open: false, until: null };
  }
  return { open: true, until };
}

/** A pull's window in words: "Dec 1, 2026 to Dec 31, 2026", one end when only one is known, a dash with neither. */
export function windowText(from: string | null, to: string | null): string {
  if (from && to) return from === to ? formatDate(from) : `${formatDate(from)} to ${formatDate(to)}`;
  if (from) return `From ${formatDate(from)}`;
  if (to) return `Until ${formatDate(to)}`;
  return "—";
}

/** The confirmation for a switch: its title, what changes, and the button's words. */
export function switchConfirm(field: "enabled" | "amounts_shared", next: boolean): { title: string; body: string; action: string } {
  if (field === "enabled") {
    return next
      ? {
          title: "Turn the feed on?",
          body: "Vendora's billing can then read this site's billing records with the usage token: an anonymous reference, the kind and the date of each one. Every read is logged here.",
          action: "Turn on",
        }
      : {
          title: "Turn the feed off?",
          body: "The feed stops answering at once, as if it didn't exist. The token and the allowed addresses are kept for when it's turned on again.",
          action: "Turn off",
        };
  }
  return next
    ? {
        title: "Share loan amounts?",
        body: "Each record the feed sends will also carry the loan's principal, for amount-based pricing. Names and member details are still never sent.",
        action: "Share amounts",
      }
    : {
        title: "Stop sharing loan amounts?",
        body: "The feed stops sending each loan's principal at once. The anonymous reference, the kind and the date are still sent.",
        action: "Stop sharing",
      };
}

// ── Allowed addresses ──────────────────────────────────────────────────────

export const MAX_ALLOWED_IPS = 20;

/** What a save sends: each address trimmed, blank rows left out. The server checks the rest. */
export function allowedIpsPayload(rows: readonly string[]): string[] {
  return rows.map((row) => row.trim()).filter((row) => row !== "");
}

/** Whether the working copy differs from what the server holds. */
export function allowedIpsChanged(saved: readonly string[], rows: readonly string[]): boolean {
  const next = allowedIpsPayload(rows);
  return next.length !== saved.length || next.some((ip, i) => ip !== saved[i]);
}

/**
 * The server's 422 on the list, placed where it belongs: `allowed_ips.N` under
 * that row (N counts the rows sent, so blank rows are skipped to find it), and
 * `allowed_ips` under the list. Null for any other answer.
 */
export function allowedIpErrors(
  err: unknown,
  rows: readonly string[],
): { list: string | null; rows: Record<number, string> } | null {
  const errors = validationErrors(err);
  if (!errors) return null;
  const sentIndex: number[] = [];
  rows.forEach((row, i) => {
    if (row.trim() !== "") sentIndex.push(i);
  });
  const byRow: Record<number, string> = {};
  let list: string | null = errors.allowed_ips?.[0] ?? null;
  for (const [key, messages] of Object.entries(errors)) {
    const match = /^allowed_ips\.(\d+)$/.exec(key);
    if (!match || !messages[0]) continue;
    const row = sentIndex[Number(match[1])];
    if (row === undefined) list ??= messages[0];
    else byRow[row] = messages[0];
  }
  if (list === null && Object.keys(byRow).length === 0) {
    list = Object.values(errors).find((m) => m[0])?.[0] ?? null;
  }
  return { list, rows: byRow };
}

// ── The shown-once token ───────────────────────────────────────────────────

/** The token on screen: only while its dialog is open. */
export type TokenReveal = { token: string } | null;

export type TokenRevealAction = { type: "issued"; token: string } | { type: "closed" };

/**
 * The token lives here only between "issued" and "closed": closing the dialog
 * leaves nothing behind, so it can't be shown again or read from the page.
 */
export function tokenRevealReducer(_state: TokenReveal, action: TokenRevealAction): TokenReveal {
  return action.type === "issued" ? { token: action.token } : null;
}
