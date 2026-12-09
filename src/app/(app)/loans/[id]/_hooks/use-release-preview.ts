import { useDialogOpening } from "@/hooks/use-dialog-opening";
import { loanService } from "@/services/loan.service";
import type { LoanReleasePreview } from "@/types/loan";
import { usePreviewRead, type PreviewReadState } from "./use-preview-read";

export type ReleasePreviewState = PreviewReadState<LoanReleasePreview>;

const readReleasePreview = (loanId: number) => loanService.releasePreview(loanId);

/**
 * `GET /loans/{id}/release-preview`, read once each time `enabled` turns on,
 * each time the Release dialog opens (`dialogOpen`), and again on `reload` (Try
 * again, after the release is refused because the fees changed, or after the
 * typed insurance percentage is refused). The loan page shares the one answer
 * between the release details card and the Release dialog, and the dialog
 * never opens on figures read before it: a fee added in Settings since then is
 * in the new answer.
 */
export function useReleasePreview(loanId: number, enabled: boolean, dialogOpen: boolean) {
  const preview = usePreviewRead({
    read: readReleasePreview,
    failureMessage: "We couldn't load the release figures. Please try again.",
    loanId,
    enabled,
  });
  if (useDialogOpening(dialogOpen, loanId)) preview.reload();
  return preview;
}
