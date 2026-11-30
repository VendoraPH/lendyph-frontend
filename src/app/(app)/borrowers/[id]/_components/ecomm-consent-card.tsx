"use client";

import { useCallback, useId, useState } from "react";
import { Mail } from "lucide-react";
import { DataState } from "@/components/common/data-state";
import { PermissionButton } from "@/components/common/permission-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { useApiResource } from "@/hooks";
import { formatDate } from "@/lib/format";
import { notifyError, notifySuccess } from "@/lib/notify";
import { borrowerService } from "@/services";
import type { MemberEcommConsent } from "@/types/borrower";
import { portalNote, staffConsentOffer } from "../_lib/ecomm-consent";

/**
 * The member's consent to electronic notices: staff record what a member
 * tells them at the branch, given (after reading the published text with
 * them) or withdrawn, for any member. It belongs to the member; the server
 * audits each change and tells a member who uses the portal there.
 */
export function EcommConsentCard({ borrowerId }: { borrowerId: number }) {
  const fetcher = useCallback(() => borrowerService.ecommConsent(borrowerId), [borrowerId]);
  const consent = useApiResource(fetcher);

  return (
    <Card className="md:col-span-2">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-sm font-medium">
          <Mail className="h-4 w-4" />
          Electronic communication
        </CardTitle>
      </CardHeader>
      <CardContent>
        <DataState
          resource={consent}
          summary="Whether this member agreed to receive notices from the cooperative electronically."
          endpoints={[`GET /borrowers/${borrowerId}/ecomm-consent`]}
        >
          {(data) => <ConsentBody borrowerId={borrowerId} data={data} onChanged={consent.refetch} />}
        </DataState>
      </CardContent>
    </Card>
  );
}

function ConsentBody({ borrowerId, data, onChanged }: { borrowerId: number; data: MemberEcommConsent; onChanged: () => void }) {
  const offer = staffConsentOffer(data);
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-3 text-sm">
      <p>{offer.message}</p>
      {data.ecomm_consent && data.consented_at && (
        <p className="text-xs text-muted-foreground">Agreed on {formatDate(data.consented_at)}.</p>
      )}
      {portalNote(data) && <p className="text-xs text-muted-foreground">{portalNote(data)}</p>}
      {offer.action !== "none" && (
        <PermissionButton permission="borrowers:update" variant="outline" size="sm" onClick={() => setOpen(true)}>
          {offer.action === "give" ? "Record the member's consent" : "Record a withdrawal"}
        </PermissionButton>
      )}
      {offer.action !== "none" && (
        <RecordConsentDialog
          borrowerId={borrowerId}
          give={offer.action === "give"}
          text={data.consent}
          open={open}
          onOpenChange={setOpen}
          onSaved={onChanged}
        />
      )}
    </div>
  );
}

function RecordConsentDialog({
  borrowerId,
  give,
  text,
  open,
  onOpenChange,
  onSaved,
}: {
  borrowerId: number;
  give: boolean;
  text: MemberEcommConsent["consent"];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const [readWithMember, setReadWithMember] = useState(false);
  const [busy, setBusy] = useState(false);
  const checkId = useId();
  const ready = !busy && (!give || (readWithMember && text !== null));

  const close = (next: boolean) => {
    if (busy) return;
    if (!next) setReadWithMember(false);
    onOpenChange(next);
  };

  const save = () => {
    if (!ready) return;
    setBusy(true);
    const body =
      give && text
        ? { consent: true as const, version: text.version, read_with_member: true as const }
        : { consent: false as const };
    borrowerService
      .recordEcommConsent(borrowerId, body)
      .then(() => {
        notifySuccess(give ? "The member's consent is recorded." : "The member's withdrawal is recorded.");
        setReadWithMember(false);
        onOpenChange(false);
        onSaved();
      })
      .catch((err: unknown) => notifyError(err, "Could not record the member's choice."))
      .finally(() => setBusy(false));
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{give ? "Record the member's consent" : "Record a withdrawal"}</DialogTitle>
          <DialogDescription>
            {give
              ? "Read the consent text with the member. Record it only if they agree; it is optional."
              : "The member told you they no longer want to receive notices electronically."}
          </DialogDescription>
        </DialogHeader>
        {give && text && (
          <div className="space-y-3">
            <div
              className="max-h-56 overflow-y-auto rounded-lg border bg-muted/30 p-3 text-sm whitespace-pre-line"
              tabIndex={0}
              role="region"
              aria-label="Consent to electronic communication"
            >
              {text.body}
            </div>
            <div className="flex items-start gap-3">
              <Checkbox id={checkId} checked={readWithMember} onCheckedChange={(v) => setReadWithMember(v === true)} />
              <Label htmlFor={checkId} className="leading-snug font-normal">
                I read this text with the member at the branch, and they agree.
              </Label>
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => close(false)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={save} disabled={!ready}>
            {busy && <Spinner className="h-4 w-4" />}
            {give ? "Record consent" : "Record withdrawal"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
