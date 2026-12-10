/**
 * An imported loan's as-of date (finish run, round 6): the loan's file already
 * counts its payments up to `payments_counted_until`, so the server refuses a
 * payment dated on or before it. The payment forms block those days and say
 * why; the server's refusal still shows under the date if one gets through.
 * Pure, so it runs under `tsx --test`.
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** The day the imported file counts payments up to (`Y-m-d`), or null when the loan has none. */
export function paymentsCountedUntil(
  loan: { payments_counted_until?: string | null } | null | undefined,
): string | null {
  const value = loan?.payments_counted_until;
  return typeof value === "string" && ISO_DAY.test(value) ? value : null;
}

/** Whether a payment dated `day` (`Y-m-d`) is refused: on or before the as-of date. */
export function paymentDayBlocked(day: string, until: string | null): boolean {
  return until !== null && ISO_DAY.test(day) && day <= until;
}

/**
 * Whether a payment dated `day` (`Y-m-d`) falls after `today` (Manila's
 * `todayISO()`): the server refuses a payment dated in the future, on record
 * and preview. Calendar days compared as `Y-m-d`, never as times.
 */
export function paymentDayAfterToday(day: string, today: string): boolean {
  return ISO_DAY.test(day) && ISO_DAY.test(today) && day > today;
}

/**
 * Whether a typed payment date is filled in but isn't a real `Y-m-d` calendar
 * day (a 5-digit year such as `20261-12-09`, say). Empty is not malformed: the
 * field is simply not filled in yet.
 */
export function paymentDayMalformed(day: string): boolean {
  if (day === "") return false;
  const match = ISO_DAY.exec(day);
  if (!match) return true;
  const [, year, month, date] = match.map(Number);
  // Read back on the UTC clock, so the computer's own zone never moves the day.
  const parsed = new Date(Date.UTC(year, month - 1, date));
  return parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== date;
}

/** Whether the payment date picker offers `day`: not counted by the as-of date, and not after today. */
export function paymentDayDisabled(day: string, until: string | null, today: string): boolean {
  return paymentDayBlocked(day, until) || paymentDayAfterToday(day, today);
}

/** "2026-06-30" → "Jun 30, 2026", read as a calendar day on any computer. */
function dayInWords(day: string): string {
  const match = ISO_DAY.exec(day);
  if (!match) return day;
  const [, year, month, date] = match;
  return `${MONTHS[Number(month) - 1]} ${Number(date)}, ${year}`;
}

/**
 * The hint under the payment date, or null when the loan has no as-of date. A
 * registered existing loan reads the server's own sentence for it
 * (`ImportedPaymentsCutoff::message()`), since it has no imported file.
 */
export function countedUntilHint(until: string | null, registered = false): string | null {
  if (until === null) return null;
  return registered
    ? `This loan was registered with its payments up to ${dayInWords(until)}. Record only payments made after that date.`
    : `The imported file counts payments up to ${dayInWords(until)}`;
}

/** The first day a payment may be dated (`Y-m-d`), the day after the as-of date; null when there is none. */
export function firstPaymentDay(until: string | null): string | null {
  const match = until === null ? null : ISO_DAY.exec(until);
  if (!match) return null;
  // Calendar arithmetic on the UTC clock, read back from the same clock, so
  // the computer's own zone never moves the day.
  const next = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + 1));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`;
}

/**
 * The server's words on the payment date from a 422's `errors`, else null, so
 * the form shows them under the field rather than in a general message.
 */
export function paymentDateRefusal(errors: Record<string, string[]> | null | undefined): string | null {
  const messages = errors?.payment_date;
  return Array.isArray(messages) && typeof messages[0] === "string" && messages[0] !== "" ? messages[0] : null;
}
