/**
 * A registered existing loan's past payments (`historical_payments` beside
 * the receipts of `GET /loans/{loan}/repayments`), oldest first. They were
 * paid before Lendy: no receipt, no Void and no share link, and each reads
 * "Recorded at registration". Every amount is the server's two-decimal
 * string, shown as sent. Pure, so it runs under `tsx --test`.
 */

export const RECORDED_AT_REGISTRATION = "Recorded at registration";

export interface HistoricalPaymentView {
  id: number;
  label: string;
  date: string | null;
  amount: string | null;
  method: string;
  reference: string | null;
  remarks: string | null;
  principal: string | null;
  interest: string | null;
  penalty: string | null;
  insurance: string | null;
  buildUp: string | null;
  overpayment: string | null;
}

function record(raw: unknown): Record<string, unknown> | null {
  return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
}

function text(raw: unknown): string | null {
  return typeof raw === "string" && raw.trim() !== "" ? raw : null;
}

/** A figure as sent (the server's string); a number is shown as given. Null when absent. */
function money(raw: unknown): string | null {
  if (typeof raw === "string" && raw.trim() !== "") return raw;
  return typeof raw === "number" ? String(raw) : null;
}

/** The past payments of a repayments answer; none on a loan that wasn't registered, or an answer without the list. */
export function readHistoricalPayments(response: unknown): HistoricalPaymentView[] {
  const list = record(response)?.historical_payments;
  if (!Array.isArray(list)) return [];
  return list.flatMap((entry): HistoricalPaymentView[] => {
    const p = record(entry);
    if (!p || typeof p.id !== "number") return [];
    return [
      {
        id: p.id,
        label: text(p.label) ?? RECORDED_AT_REGISTRATION,
        date: text(p.payment_date),
        amount: money(p.amount),
        method: text(p.method_label) ?? "—",
        reference: text(p.reference_number),
        remarks: text(p.remarks),
        principal: money(p.principal_applied),
        interest: money(p.interest_applied),
        penalty: money(p.penalty_applied),
        insurance: money(p.insurance_applied),
        buildUp: money(p.build_up),
        overpayment: money(p.overpayment),
      },
    ];
  });
}

/** Whether the build-up column shows: when any past payment recorded build-up other than ₱0.00. */
export function historyShowsBuildUp(rows: readonly HistoricalPaymentView[]): boolean {
  return rows.some((r) => r.buildUp !== null && !/^-?0*(?:\.0*)?$/.test(r.buildUp));
}
