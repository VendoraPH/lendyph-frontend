"use client";

import type { RefObject } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { ApproveConfirmText } from "../_lib/approve-confirm";

interface ApproveConfirmDialogProps extends ApproveConfirmText {
  open: boolean;
  /** While the approval is sent: both buttons are disabled and Escape does nothing. */
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  /** The button that opened the dialog; focus goes back to it while it's on the page. */
  opener: RefObject<HTMLElement | null>;
}

/**
 * "Approve and forward to …?" before an approval step is signed, so a fast
 * second click on "Approve & Forward" can't sign the step the chain shows
 * next. Cancel and Escape send nothing.
 */
export function ApproveConfirmDialog({
  open,
  title,
  description,
  busy,
  onCancel,
  onConfirm,
  opener,
}: ApproveConfirmDialogProps) {
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !busy) onCancel();
      }}
    >
      <AlertDialogContent finalFocus={() => (opener.current?.isConnected ? opener.current : true)}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          {/* Stays focusable while busy, so focus never drops to the page. */}
          <AlertDialogAction
            className="bg-green-600 text-white hover:bg-green-700"
            disabled={busy}
            focusableWhenDisabled
            onClick={onConfirm}
          >
            {busy ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="mr-2 h-4 w-4" aria-hidden="true" />
            )}
            {busy ? "Approving..." : "Approve"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
