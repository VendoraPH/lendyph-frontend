import type { LoanApprovalStep } from "@/types";

/** The step being signed and the one the chain shows after it, as the card has them. */
export interface ApproveConfirmInput {
  currentStep: Pick<LoanApprovalStep, "name">;
  nextStep: Pick<LoanApprovalStep, "name" | "kind"> | null;
  /** The user picked in "Forward to", or null for anyone with the role. */
  forwardedName: string | null;
  /** The approver typed a note, which goes with the approval. */
  hasNote: boolean;
}

export interface ApproveConfirmText {
  title: string;
  description: string;
}

/**
 * The confirm dialog's words before "Approve & Forward" (or "Confirm &
 * Forward") is sent. It names where the loan goes next by the step names the
 * card shows, and the picked user as the card's toast does, "Name (Step)".
 * The step before Release reads "for release".
 */
export function approveConfirmText({ currentStep, nextStep, forwardedName, hasNote }: ApproveConfirmInput): ApproveConfirmText {
  let title: string;
  if (nextStep === null) title = "Approve this step?";
  else if (nextStep.kind === "release")
    title = forwardedName ? `Approve and forward to ${forwardedName} for release?` : "Approve and forward for release?";
  else title = `Approve and forward to ${forwardedName ? `${forwardedName} (${nextStep.name})` : nextStep.name}?`;

  const signs = `This records your approval as ${currentStep.name}.`;
  return { title, description: hasNote ? `${signs} Your note is sent with it.` : signs };
}
