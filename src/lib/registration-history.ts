/**
 * A registered existing loan's history rows (backend Wave 2) in plain words.
 * The server titles them "Recorded at registration: payment OR-118",
 * "Recorded at registration: late penalty, period 2" and "Reconciliation
 * adjustment at registration: Principal Balance"; the screens read them
 * "Payment OR-118 recorded at registration", "Late penalty for period 2
 * recorded at registration" and "Principal Balance reconciled at
 * registration". Any other text is left as sent. Pure, so it runs under
 * `tsx --test`.
 */

const RECORDED = /^Recorded at registration:\s*/i;
const RECONCILED = /^Reconciliation adjustment at registration:\s*/i;

const capitalised = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function historyDescription(description: string): string {
  if (RECONCILED.test(description)) {
    const what = description.replace(RECONCILED, "").trim();
    return what ? `${what} reconciled at registration` : "Reconciled at registration";
  }
  if (!RECORDED.test(description)) return description;
  const what = description.replace(RECORDED, "").trim();
  const penalty = /^late penalty,\s*period\s+(\S+)$/i.exec(what);
  if (penalty) return `Late penalty for period ${penalty[1]} recorded at registration`;
  return what ? `${capitalised(what)} recorded at registration` : "Recorded at registration";
}
