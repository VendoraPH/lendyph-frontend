"use client";

import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useConfirmedSubmit } from "@/lib/portal/hooks/use-confirmed-submit";
import { usePortalResource } from "@/lib/portal/hooks/use-portal-resource";
import { ecommConsentOffer } from "@/lib/portal/ecomm-consent";
import { portalService } from "@/lib/portal/portal-api";
import { CONFIRMS } from "@/lib/portal/server-confirm";
import { LoadState } from "./load-state";
import { SectionCard } from "./section-card";

/**
 * The profile's "Electronic communication" card: the member gives or
 * withdraws the optional consent to receive notices electronically, with the
 * published consent text to read first. The server records and audits each
 * change; the card shows only what it answers.
 */
export function EcommConsentCard() {
  const meFetcher = useCallback(() => portalService.me(), []);
  const me = usePortalResource(meFetcher, "We couldn't load your consent. Please try again.");
  const termsFetcher = useCallback(() => portalService.terms(), []);
  const terms = usePortalResource(termsFetcher, "We couldn't load the consent text. Please try again.");
  const { submitting, submit } = useConfirmedSubmit();

  // Giving is offered only once the consent text is on screen to read, and
  // names the version it came from.
  const text = me.data?.terms.has_consent === true && terms.data?.consent_body ? terms.data : null;
  const offer = me.data ? ecommConsentOffer({ consents: me.data.account.ecomm_consent, hasConsentText: text !== null }) : null;

  const change = (give: boolean, done: string) =>
    submit(() => (give && text ? portalService.setEcommConsent(true, text.version) : portalService.withdrawEcommConsent()), {
      expect: CONFIRMS.done,
      success: done,
      failure: "We couldn't save your choice. Please try again.",
      onConfirmed: () => me.reload(),
    });

  return (
    <SectionCard title="Electronic communication">
      <LoadState loading={me.loading} error={me.error} onRetry={me.reload}>
        {offer && (
          <div className="space-y-3 text-sm">
            {text && (
              <div
                className="max-h-40 overflow-y-auto rounded-lg border bg-muted/30 p-3 whitespace-pre-line"
                tabIndex={0}
                role="region"
                aria-label="Consent to electronic communication"
              >
                {text.consent_body}
              </div>
            )}
            <p className="text-muted-foreground">{offer.message}</p>
            {offer.action !== "none" && (
              <Button
                variant={offer.action === "withdraw" ? "outline" : "default"}
                disabled={submitting}
                onClick={() => change(offer.action === "give", offer.done)}
              >
                {submitting && <Spinner className="h-4 w-4" />}
                {offer.button}
              </Button>
            )}
          </div>
        )}
      </LoadState>
    </SectionCard>
  );
}
