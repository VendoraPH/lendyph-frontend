"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useDialogOpening } from "@/hooks/use-dialog-opening";
import { getErrorMessage, validationErrors } from "@/lib/api-error";
import { adjustmentOwnsErrors, isStaleDraft } from "../_lib/refusals";
import { documentTypeLabel } from "@/lib/document-type";
import { notifySuccess } from "@/lib/notify";
import { documentService, type Document } from "@/services/document.service";
import { existingLoanRegistrationService } from "@/services/existing-loan-registration.service";
import type { ReconciliationComponent } from "@/types/existing-loan-registration";
import { firstMessages } from "../_lib/draft-form";
import { COMPONENT_OPTIONS } from "../_lib/labels";
import { day } from "./figures";
import { FieldShell, FormInput, SelectField } from "./fields";

export const REASON_MIN = 10;

interface Docs {
  memberId: number;
  rows: Document[] | null;
  error: string | null;
}

/**
 * A documented reconciliation adjustment (`existing_loans:reconcile`): the
 * balance the record shows for one component, why it differs from what Lendy
 * works out (10 characters or more) and the member's document that shows it.
 * The server works out the difference; it replaces the component's earlier one.
 */
export function AdjustmentDialog({
  open,
  onOpenChange,
  registrationId,
  memberId,
  component,
  onSaved,
  onRefusedElsewhere,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  registrationId: number;
  memberId: number;
  component: ReconciliationComponent;
  onSaved: () => void;
  /** A refusal about the draft rather than this adjustment (409, or an earlier step's field): the wizard shows it. */
  onRefusedElsewhere: (err: unknown) => void;
}) {
  const [picked, setPicked] = useState<ReconciliationComponent>(component);
  const [recorded, setRecorded] = useState("");
  const [reason, setReason] = useState("");
  const [documentId, setDocumentId] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [docs, setDocs] = useState<Docs | null>(null);

  if (useDialogOpening(open, component)) {
    setPicked(component);
    setRecorded("");
    setReason("");
    setDocumentId("");
    setErrors({});
  }

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    documentService.borrowerList(memberId).then(
      (rows) => !cancelled && setDocs({ memberId, rows, error: null }),
      (err: unknown) =>
        !cancelled && setDocs({ memberId, rows: null, error: getErrorMessage(err, "We couldn't load the member's documents.") }),
    );
    return () => {
      cancelled = true;
    };
  }, [open, memberId]);

  const current = docs?.memberId === memberId ? docs : null;
  const docItems = (current?.rows ?? []).map((d) => ({
    value: String(d.id),
    label: `${d.label || documentTypeLabel(d.type)} · ${day(d.created_at)}`,
  }));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const doc = current?.rows?.find((d) => String(d.id) === documentId);
    const local: Record<string, string> = {};
    if (reason.trim().length < REASON_MIN) local.reason = `Say why the record differs, in at least ${REASON_MIN} characters.`;
    if (!doc) local.document_id = "Attach the document that shows the record's balance.";
    if (Object.keys(local).length > 0 || !doc) {
      setErrors(local);
      return;
    }
    setBusy(true);
    existingLoanRegistrationService
      .addAdjustment(registrationId, { component: picked, recorded: recorded.trim(), reason: reason.trim(), document_id: doc.id })
      .then((res) => {
        notifySuccess(res.message);
        onSaved();
        onOpenChange(false);
      })
      .catch((err: unknown) => {
        const fieldErrors = validationErrors(err);
        if (isStaleDraft(err) || (fieldErrors && !adjustmentOwnsErrors(fieldErrors))) {
          onOpenChange(false);
          onRefusedElsewhere(err);
          return;
        }
        setErrors(fieldErrors ? firstMessages(fieldErrors) : { form: getErrorMessage(err, "We couldn't save the adjustment.") });
      })
      .finally(() => setBusy(false));
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent>
        <form noValidate onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Add a documented adjustment</DialogTitle>
            <DialogDescription>
              Use this only where your record&apos;s balance is right and the difference can&apos;t be fixed in the earlier steps.
            </DialogDescription>
          </DialogHeader>
          <SelectField
            id="adjustment-component"
            field="component"
            label="Balance"
            required
            placeholder="Choose the balance"
            value={picked}
            options={COMPONENT_OPTIONS}
            error={errors.component}
            onChange={(v) => setPicked(COMPONENT_OPTIONS.find((o) => o.value === v)?.value ?? component)}
          />
          <FormInput
            id="adjustment-recorded"
            field="recorded"
            label="Balance on your record (₱)"
            required
            kind="decimal"
            placeholder="0.00"
            value={recorded}
            onChange={setRecorded}
            error={errors.recorded}
          />
          <FieldShell id="adjustment-reason" field="reason" label="Reason" required error={errors.reason} hint={`At least ${REASON_MIN} characters.`}>
            <Textarea
              id="adjustment-reason"
              name="reason"
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              aria-invalid={!!errors.reason || undefined}
            />
          </FieldShell>
          <SelectField
            id="adjustment-document"
            field="document_id"
            label="Document"
            required
            placeholder={current === null ? "Loading the member's documents…" : "Choose the document"}
            value={documentId}
            options={docItems}
            error={errors.document_id ?? current?.error ?? undefined}
            onChange={setDocumentId}
            hint={
              <>
                One of the member&apos;s documents.{" "}
                <Link href={`/borrowers/${memberId}`} target="_blank" rel="noopener" className="underline underline-offset-2">
                  Upload it on the member&apos;s page
                </Link>{" "}
                first if it isn&apos;t there.
              </>
            }
          />
          {errors.form ? (
            <p role="alert" className="text-sm text-destructive">
              {errors.form}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? <Spinner className="size-4" /> : null}
              Save adjustment
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
