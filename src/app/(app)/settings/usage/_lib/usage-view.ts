/**
 * Settings → Usage: the month it reads and how each event and total reads.
 * Every amount and count is the server's; nothing is added up here. Pure, so
 * it runs under `tsx --test`.
 */
import type { Permission } from "@/types";
import type { UsageEvent } from "@/types/usage";

/** Both are needed, as the server needs them: the usage ledger is the whole cooperative's. */
export const USAGE_PERMISSIONS: readonly Permission[] = ["usage:view", "branches:view_all"];

export const USAGE_PAGE_SIZE = 50;
export const USAGE_PAGE_SIZES = [50, 100] as const;

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** The month a Manila day (`Y-m-d`) falls in, as `YYYY-MM`: the page opens on this month. */
export function monthOf(day: string): string {
  return day.slice(0, 7);
}

/** Whether the picker holds a whole month; a cleared or partial value asks nothing. */
export function isMonth(value: string): boolean {
  return MONTH.test(value);
}

/** Whether the user may open the page: `usage:view` and `branches:view_all`. */
export function canViewUsage(can: (permission: Permission) => boolean): boolean {
  return USAGE_PERMISSIONS.every((p) => can(p));
}

/** The export's file name when the server's header doesn't name it. */
export function exportFileName(month: string, fromServer: string | null): string {
  return fromServer ?? `usage-${month}.csv`;
}

/**
 * What an event's row says besides its own fields: a reversal names the
 * charge it undoes, by the loan when the charge is on this page, else by its
 * reference.
 */
export function reversalNote(event: Pick<UsageEvent, "reverses_uuid">, page: readonly UsageEvent[]): string | null {
  if (!event.reverses_uuid) return null;
  const charge = page.find((e) => e.uuid === event.reverses_uuid);
  if (charge?.loan_display_number) return `Reverses the charge for loan ${charge.loan_display_number}`;
  return `Reverses charge ${shortRef(event.reverses_uuid)}`;
}

/** The first block of an event's reference, enough to tell rows apart on screen; the export carries the whole of it. */
export function shortRef(uuid: string): string {
  return uuid.split("-")[0] ?? uuid;
}
