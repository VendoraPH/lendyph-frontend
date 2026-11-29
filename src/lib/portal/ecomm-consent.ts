/**
 * The optional consent to receive notices from the cooperative electronically
 * (outside the portal, by SMS or email), as the member's profile offers it.
 * The server holds the choice and audits each change; a member starts opted
 * out, and the activation and updated-terms ticks start unticked.
 */

/** Where every consent tick starts: not agreed. */
export const ECOMM_CONSENT_DEFAULT = false;

export interface EcommConsentState {
  /** The member has agreed and not withdrawn (`account.ecomm_consent`). */
  consents: boolean;
  /** A consent text is published (`terms.has_consent`), so one can be given. */
  hasConsentText: boolean;
}

export type EcommConsentOffer =
  | { action: "withdraw" | "give"; message: string; button: string; done: string }
  | { action: "none"; message: string };

const STILL_IN_PORTAL = "Notices about your own accounts still appear here in the portal either way.";

/** What the profile shows and offers for the member's current choice. */
export function ecommConsentOffer(state: EcommConsentState): EcommConsentOffer {
  if (state.consents) {
    return {
      action: "withdraw",
      message: `You agreed to receive notices from the cooperative electronically. You can withdraw this at any time. ${STILL_IN_PORTAL}`,
      button: "Withdraw consent",
      done: "Your consent is withdrawn.",
    };
  }
  if (state.hasConsentText) {
    return {
      action: "give",
      message: `You haven't agreed to receive notices from the cooperative electronically. This is optional. ${STILL_IN_PORTAL}`,
      button: "I agree",
      done: "Thank you. Your consent is recorded.",
    };
  }
  return { action: "none", message: `You haven't agreed to receive notices electronically. ${STILL_IN_PORTAL}` };
}
