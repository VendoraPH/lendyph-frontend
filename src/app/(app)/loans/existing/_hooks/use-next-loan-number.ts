import { useCallback, useEffect, useRef, useState } from "react";
import { existingLoanService } from "@/services/existing-loan.service";
import { NUMBER_LOADING, readNextNumber, viewFromRead, type NextNumberView } from "../_lib/next-number";

/**
 * The Loan No. the next save would get, for the read-only field. Read when the
 * form opens, each time the window is focused again, and when `refresh` is
 * called (after a save, so "Save and add another" shows the next one). The
 * number stays on screen while a new read is out; a read that fails leaves the
 * field with its hint and no number, and never blocks the form. A late answer
 * to an older read is ignored.
 */
export function useNextLoanNumber(): { view: NextNumberView; refresh: () => void } {
  const [view, setView] = useState<NextNumberView>(NUMBER_LOADING);
  const latest = useRef(0);
  const alive = useRef(true);

  const refresh = useCallback(() => {
    const mine = ++latest.current;
    existingLoanService
      .nextNumber()
      .then((body) => readNextNumber(body))
      .catch(() => null)
      .then((number) => {
        if (alive.current && mine === latest.current) setView(viewFromRead(number));
      });
  }, []);

  useEffect(() => {
    alive.current = true;
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      alive.current = false;
      window.removeEventListener("focus", refresh);
    };
  }, [refresh]);

  return { view, refresh };
}
