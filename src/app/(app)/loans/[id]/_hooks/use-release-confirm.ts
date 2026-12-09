import { useCallback, useState } from "react";
import { useDialogOpening } from "@/hooks/use-dialog-opening";
import type { ReleasePreviewInsuranceQuery } from "@/services/loan.service";
import {
  percentageRefusalReread,
  releaseConfirmView,
  staleReread,
  type ReleaseConfirmView,
  type ReleaseInsuranceView,
} from "../_lib/release-figures";
import type { ReleasePreviewState } from "./use-release-preview";

/**
 * The server answer the Release dialog may confirm against
 * (`releaseConfirmView`), and the re-read that brings the two previews back
 * together when they were read against different fees.
 *
 * A mismatch means the fees changed between the release preview (the fee list
 * on screen) and the insurance preview (the net and the fingerprint sent).
 * Both are read again, once per mismatched pair (`staleReread`). `stuck` is a
 * pair that survived that re-read: the dialog then asks the cashier to use
 * Try again (`reread`) rather than re-reading forever. The remembered pair is
 * forgotten each time the dialog opens.
 *
 * A typed percentage the server refuses (`refusedPercentage`, for instance
 * because the deductions now hold a premium) reads the release preview again
 * without it, once per percentage (`percentageRefusalReread`), and hands its
 * sentence to `keepPercentageRefusal`. The new answer then decides the
 * section: the read-only premium line, with the server's new fees and net.
 *
 * The re-reads are started during render, as `useReleasePreview` starts its
 * own read: the previews turn to loading in the same pass, so the mismatch is
 * never painted.
 */
export function useReleaseConfirm({
  open,
  base,
  query,
  insurance,
  reloadBase,
  retryInsurance,
  keepPercentageRefusal,
}: {
  open: boolean;
  base: ReleasePreviewState;
  query: ReleasePreviewInsuranceQuery | null;
  insurance: ReleaseInsuranceView;
  reloadBase: () => void;
  retryInsurance: () => void;
  keepPercentageRefusal: (message: string) => void;
}): { view: ReleaseConfirmView; stuck: boolean; reread: () => void } {
  const [rereadFor, setRereadFor] = useState<string | null>(null);
  const [refusalRereadFor, setRefusalRereadFor] = useState<string | null>(null);
  if (useDialogOpening(open, true)) {
    if (rereadFor !== null) setRereadFor(null);
    if (refusalRereadFor !== null) setRefusalRereadFor(null);
  }

  const basePreview = base.status === "loaded" ? base.preview : null;
  const view = releaseConfirmView(basePreview, query, insurance);
  const stale = staleReread(view, basePreview, insurance, rereadFor);

  const reread = useCallback(() => {
    reloadBase();
    retryInsurance();
  }, [reloadBase, retryInsurance]);

  if (stale.reread) {
    setRereadFor(stale.pair);
    reread();
  }

  const refusal = percentageRefusalReread(insurance, query, refusalRereadFor);
  if (refusal.reread) {
    setRefusalRereadFor(refusal.key);
    keepPercentageRefusal(refusal.message);
    reloadBase();
  }

  return { view, stuck: stale.stuck, reread };
}
