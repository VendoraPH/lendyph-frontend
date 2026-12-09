import { useCallback, useRef, useState } from "react";
import {
  IDLE_SUBMIT_PHASE,
  canStartSubmit,
  nextScopedSubmitPhase,
  phaseInScope,
  type ScopedSubmitPhase,
  type SubmitPhase,
  type SubmitPhaseEvent,
} from "@/lib/submit-phase";

export interface SubmitPhaseLock {
  /** The phase to render: disable the button and show "saving" unless idle. */
  phase: SubmitPhase;
  /** Read from the ref, so a second click before the next render is refused. */
  canStart: () => boolean;
  /** `start` before the request, `success` once it saved, `settled` in `finally`. */
  move: (event: SubmitPhaseEvent) => void;
}

/**
 * One save at a time, and none after a save succeeded (lib/submit-phase). The
 * ref answers a second click before the next render; the state renders it.
 *
 * `scope` names what the save acts on (an approval step's id): another scope
 * starts idle. A form that saves one record leaves it out.
 */
export function useSubmitPhase(scope = ""): SubmitPhaseLock {
  const ref = useRef<ScopedSubmitPhase>(IDLE_SUBMIT_PHASE);
  const [state, setState] = useState<ScopedSubmitPhase>(IDLE_SUBMIT_PHASE);

  const canStart = useCallback(() => canStartSubmit(phaseInScope(ref.current, scope)), [scope]);
  const move = useCallback(
    (event: SubmitPhaseEvent) => {
      ref.current = nextScopedSubmitPhase(ref.current, scope, event);
      setState(ref.current);
    },
    [scope],
  );

  return { phase: phaseInScope(state, scope), canStart, move };
}
