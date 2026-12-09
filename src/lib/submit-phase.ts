/**
 * A form's save as one phase, so the same save is never sent twice.
 *
 * A save that succeeded stays "saved" while the browser moves on to the record
 * it made, so its button stays disabled. Freeing the button in a `finally` let
 * a second click on the New Loan form, made before the loan page opened,
 * create a second, identical loan (ClickUp 14zfbg0fydb). A save that failed or
 * was refused frees the form again.
 */
export type SubmitPhase = "idle" | "saving" | "saved";

/** `settled` is the save's end, whatever it was: the handler's `finally`. */
export type SubmitPhaseEvent = "start" | "success" | "settled";

export function nextSubmitPhase(phase: SubmitPhase, event: SubmitPhaseEvent): SubmitPhase {
  switch (event) {
    case "start":
      return phase === "idle" ? "saving" : phase;
    case "success":
      return phase === "saving" ? "saved" : phase;
    case "settled":
      return phase === "saving" ? "idle" : phase;
  }
}

/** Only an idle form starts a save: never while one runs, nor after one succeeded. */
export function canStartSubmit(phase: SubmitPhase): boolean {
  return phase === "idle";
}

/**
 * A phase that belongs to one thing a form acts on, such as one approval step.
 * Acting on another thing starts idle, so a step that was approved stays locked
 * while the next step the chain shows can be approved in its turn.
 */
export interface ScopedSubmitPhase {
  scope: string;
  phase: SubmitPhase;
}

export const IDLE_SUBMIT_PHASE: ScopedSubmitPhase = { scope: "", phase: "idle" };

/** The phase of `scope`: idle when the last save was for something else. */
export function phaseInScope(state: ScopedSubmitPhase, scope: string): SubmitPhase {
  return state.scope === scope ? state.phase : "idle";
}

export function nextScopedSubmitPhase(
  state: ScopedSubmitPhase,
  scope: string,
  event: SubmitPhaseEvent,
): ScopedSubmitPhase {
  return { scope, phase: nextSubmitPhase(phaseInScope(state, scope), event) };
}
