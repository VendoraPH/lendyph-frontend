import type { MemberEcommConsent } from "@/types/borrower";

/**
 * What the member page offers for a member's consent to electronic notices,
 * from the server's answer: staff record what the member tells them at the
 * branch, for any member, portal or not. The server decides who may and
 * checks it again.
 */
export type StaffConsentOffer =
  | { action: "withdraw"; message: string }
  | { action: "give"; message: string }
  | { action: "none"; message: string };

export function staffConsentOffer(state: MemberEcommConsent): StaffConsentOffer {
  if (state.ecomm_consent) {
    return {
      action: "withdraw",
      message: "The member agreed to receive notices from the cooperative electronically.",
    };
  }
  if (state.can_give) {
    return {
      action: "give",
      message: "The member hasn't agreed to receive notices electronically. This is optional.",
    };
  }
  return {
    action: "none",
    message: state.consent
      ? "The member hasn't agreed to receive notices electronically. A consent can be recorded only for an active member."
      : "The member hasn't agreed to receive notices electronically. No consent text is published yet.",
  };
}

/** Where the member sees the same choice, when they use the Member Portal. */
export function portalNote(state: MemberEcommConsent): string | null {
  return state.has_portal_account ? "The member sees this on their Member Portal profile and can change it there." : null;
}
