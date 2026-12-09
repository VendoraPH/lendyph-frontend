/**
 * Add Member's and Edit Member's save as one phase (`@/lib/submit-phase`, as
 * New Loan does since #735), so the same save is never sent twice.
 *
 * The lock holds the phase itself, so a second click made before the next
 * render is refused at once; `onChange` hands each phase to React state for
 * the button. A save that succeeded stays "saved" while the page changes, and
 * a failed or refused save frees the form.
 */

import { canStartSubmit, nextSubmitPhase, type SubmitPhase, type SubmitPhaseEvent } from "@/lib/submit-phase";

export interface MemberSubmitLock {
  readonly phase: SubmitPhase;
  /** Starts a save and answers true, or answers false while one runs or after one succeeded. */
  tryStart(): boolean;
  /** The save succeeded: the record exists, so the form stays locked. */
  succeed(): void;
  /** The save ended (the handler's `finally`): frees the form unless it succeeded. */
  settle(): void;
  /**
   * Runs `save` as one locked save: refused (false) while another runs or
   * after one succeeded, settled however it ends. `save` calls `succeed()`
   * once its record exists.
   */
  run(save: () => Promise<void>): Promise<boolean>;
}

export function memberSubmitLock(onChange: (phase: SubmitPhase) => void): MemberSubmitLock {
  let phase: SubmitPhase = "idle";
  const move = (event: SubmitPhaseEvent) => {
    const next = nextSubmitPhase(phase, event);
    if (next === phase) return;
    phase = next;
    onChange(phase);
  };
  const lock: MemberSubmitLock = {
    get phase() {
      return phase;
    },
    tryStart() {
      if (!canStartSubmit(phase)) return false;
      move("start");
      return true;
    },
    succeed() {
      move("success");
    },
    settle() {
      move("settled");
    },
    async run(save) {
      if (!lock.tryStart()) return false;
      try {
        await save();
      } finally {
        lock.settle();
      }
      return true;
    },
  };
  return lock;
}
