/**
 * Add Existing Loan's save: one `Idempotency-Key` per attempt. A save whose
 * outcome is unknown (no answer, or a 5xx) keeps its key, so a retry of the
 * same entry gets the first save back instead of a second loan. A definite
 * refusal (409, 422) saved nothing, so the next attempt takes a new key. The
 * key also changes with the entry: the server refuses one key sent with a
 * different body. Pure, so it runs under `tsx --test`.
 */
import { keepKeyAfterFailure } from "@/hooks/use-submit-guard";

/** The key an attempt used, with the exact body it sent. */
export interface SaveAttempt {
  key: string;
  body: string;
}

/**
 * This attempt's key: the one a lost answer left, when the body is the same,
 * else a fresh one. Null (and so no header) when no CSPRNG can mint one.
 */
export function keyForSave(previous: SaveAttempt | null, body: unknown, mint: () => string | null): SaveAttempt | null {
  const text = JSON.stringify(body);
  if (previous && previous.body === text) return previous;
  const key = mint();
  return key === null ? null : { key, body: text };
}

/** The attempt to remember after a failed try: kept when the server may have saved, else none. */
export function attemptAfterFailure(attempt: SaveAttempt | null, err: unknown): SaveAttempt | null {
  return keepKeyAfterFailure(err) ? attempt : null;
}
