// A sign-off refused for a reason the approver settles from the card, usually
// by sending the loan back. The server answers 422, in words, on one of:
//
// - `approval`: a step the loan's chain left out now applies (Phase 6
//   MB-BE6). The principal was raised past that step's minimum after the loan
//   was submitted; the sentence names the step and its minimum and says to
//   send the loan back to the Submit step, which sets the chain again.
// - `deductions`: the loan's deductions, with the Settings fees its release
//   would add, carry more than one insurance premium (task 14zfbg0fydy). The
//   sentence names each premium and, when one typed on the application has to
//   go, ends "Send it back so its deductions can be fixed."
//
// The card keeps that sentence beside the step's actions, as it is, until the
// step changes.

import { validationErrors } from "@/lib/api-error";

/** The fields whose refusal the card keeps, read in this order. */
const KEPT_FIELDS = ["approval", "deductions"] as const;

/** The server's sentence for a refused sign-off, or null for any other answer. */
export function signOffRefusal(err: unknown): string | null {
  const errors = validationErrors(err);
  for (const field of KEPT_FIELDS) {
    const first = errors?.[field]?.[0];
    if (first) return first;
  }
  return null;
}

/** A refusal, kept with the step it was made on (the step row's id). */
export interface KeptRefusal {
  key: string;
  message: string;
}

/** The refusal to show on the step on screen: only the step it was made on shows it. */
export function signOffRefusalFor(kept: KeptRefusal | null, key: string): string | null {
  return kept?.key === key ? kept.message : null;
}
