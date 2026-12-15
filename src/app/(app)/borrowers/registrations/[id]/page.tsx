// src/app/(app)/borrowers/registrations/[id]/page.tsx
"use client";

import { useState, useEffect } from "react";
import { formatDateLong } from "@/lib/format";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { notifyError } from "@/lib/notify";
import { registrationSubmittedAt, sentencesMessage } from "@/app/(app)/borrowers/_components/utils";
import { AxiosError } from "axios";
import { ArrowLeft, AlertTriangle, Maximize2 } from "lucide-react";
import { RouteGuard, ImagePreviewDialog, type PreviewImage } from "@/components/common";
import {
  registrationService,
  type Registration,
  type RegistrationPayload,
  type RegistrationValidId,
} from "@/services/registration.service";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getInitials } from "@/lib/initials";
import { fileUrl, urlToFile } from "@/lib/file-url";
import { VALID_ID_OPTIONS } from "@/constants";
import { RegistrationInfoCards } from "./_components/registration-info-cards";
import { ReviewActionPanel } from "./_components/review-action-panel";
import { RejectDialog } from "./_components/reject-dialog";
import {
  RegistrationValidIdsEditor,
  draftFromServer,
  type ValidIdDraft,
} from "./_components/registration-valid-ids-editor";
import { compressImage } from "@/lib/image-compress";
import { ApprovalBranchField } from "./_components/approval-branch-field";
import { useApprovalBranch } from "./_hooks/use-approval-branch";
import { APPROVAL_BRANCH_REQUIRED, approvalBranchError, approvalPayload } from "./_lib/approval-branch";
import { PossibleDuplicateNotice } from "./_components/possible-duplicate-notice";
import { PossibleDuplicateDialog } from "./_components/possible-duplicate-dialog";
import { useDuplicateConfirmation } from "./_hooks/use-duplicate-confirmation";
import {
  acknowledgedApprovalPayload,
  approvalEmailRefusal,
  possibleDuplicateRefusal,
} from "./_lib/possible-duplicate";
import {
  syncValidIdDrafts,
  validIdDraftErrors,
  ValidIdSyncError,
} from "./_lib/valid-id-sync";
import { PageFill, PageLoader, ScrollBox } from "@/components/common/page-fill";
import { FIT_CLASSES } from "@/lib/page-fill";
import { cn } from "@/lib/utils";

function RegistrationReviewContent() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const registrationId = Number(id);

  const [registration, setRegistration] = useState<Registration | null>(null);
  const [validIds, setValidIds] = useState<RegistrationValidId[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [editMode, setEditMode] = useState(false);
  const [draft, setDraft] = useState<Partial<RegistrationPayload>>({});
  const [idDrafts, setIdDrafts] = useState<ValidIdDraft[]>([]);
  const [approving, setApproving] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [photoViewerOpen, setPhotoViewerOpen] = useState(false);
  const [idPreview, setIdPreview] = useState<{ title: string; images: PreviewImage[] } | null>(null);
  const branch = useApprovalBranch(registration?.branch_id);
  const duplicate = useDuplicateConfirmation(registration?.possible_duplicate);
  // The server holds an approval while the email is on another member; its
  // words stay on the panel until the next try.
  const [emailRefusal, setEmailRefusal] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setLoadError(null);
      try {
        const data = await registrationService.get(registrationId);
        setRegistration(data);
        // Valid IDs are a best-effort fetch — applicants may not have
        // uploaded any, and we don't want a missing endpoint to block
        // the review screen.
        try {
          const ids = await registrationService.listValidIds(registrationId);
          setValidIds(Array.isArray(ids) ? ids : []);
        } catch {
          setValidIds([]);
        }
      } catch {
        setLoadError("We couldn't load this registration. It may have been processed already.");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [registrationId]);

  function handleDraftChange<K extends keyof RegistrationPayload>(
    field: K,
    value: RegistrationPayload[K]
  ) {
    setDraft((prev) => ({ ...prev, [field]: value }));
  }

  // The server refuses an approval with no branch; say so before asking it,
  // and before an edit-and-approve saves anything.
  function branchMissing(): boolean {
    if (branch.branchId !== null) return false;
    branch.setError(APPROVAL_BRANCH_REQUIRED);
    return true;
  }

  // A refusal of the branch also shows under the picker, in the server's words.
  function showBranchRefusal(err: unknown) {
    const message = approvalBranchError(err);
    if (message) branch.setError(message);
  }

  // The approval's body: the branch, plus the reviewer's confirmation once a
  // possible duplicate was checked (the server refuses it without one).
  function approvalBody(acknowledged: boolean) {
    const payload = approvalPayload(branch.branchId);
    return acknowledged ? acknowledgedApprovalPayload(payload) : payload;
  }

  function handleApprove() {
    if (branchMissing()) return;
    duplicate.guard(approve);
  }

  async function approve(acknowledged: boolean) {
    setApproving(true);
    setEmailRefusal(null);
    try {
      await registrationService.approve(registrationId, approvalBody(acknowledged));
      toast.success("Registration approved. Member profile activated.");
      router.push(`/borrowers/${registrationId}`);
    } catch (err) {
      // Approval is gated server-side (still pending, a branch, an email no
      // other member holds, and a valid ID on file unless the site has IDs
      // optional, LLMP-5). Those 422s explain exactly what is missing, so
      // surface the server's wording — a generic "please try again" sends the operator
      // round in circles looking for a fault that isn't there. A refusal for
      // want of the possible duplicate's confirmation opens that question.
      const refusal = possibleDuplicateRefusal(err);
      if (refusal) {
        duplicate.askAfterRefusal(refusal, () => void approve(true));
      } else {
        showBranchRefusal(err);
        setEmailRefusal(approvalEmailRefusal(err));
        notifyError(err, "We couldn't approve the registration. Please try again.");
      }
    } finally {
      setApproving(false);
    }
  }

  async function deleteValidIdIdempotent(validIdId: number) {
    // A retry after a partial sync failure (delete OK, recreate failed) will
    // hit a 404 here. Treat that as success so the loop can continue and
    // re-upload the replacement.
    try {
      await registrationService.deleteValidId(registrationId, validIdId);
    } catch (err) {
      if (err instanceof AxiosError && err.response?.status === 404) return;
      throw err;
    }
  }

  async function syncValidIds() {
    await syncValidIdDrafts(validIds, idDrafts, {
      prepare: compressImage,
      fetchExisting: urlToFile,
      upload: (data) => registrationService.uploadValidId(registrationId, data),
      remove: deleteValidIdIdempotent,
    });
  }

  // Re-read the valid IDs the server actually holds. Run after any failed
  // save: drafts still carry `id: null` for entries syncValidIds has already
  // uploaded, so re-pressing Save & Approve would upload them a second time.
  // Re-seeding from the server clears that.
  async function reloadValidIds() {
    try {
      const ids = await registrationService.listValidIds(registrationId);
      const fresh = Array.isArray(ids) ? ids : [];
      setValidIds(fresh);
      setIdDrafts(fresh.map(draftFromServer));
    } catch {
      // Best-effort — leaving the editor as it stands beats emptying it.
    }
  }

  function handleSaveEdit() {
    const idErrors = validIdDraftErrors(idDrafts);
    if (idErrors.length > 0) {
      toast.error(sentencesMessage(idErrors));
      return;
    }
    if (branchMissing()) return;
    duplicate.guard(saveEdit);
  }

  async function saveEdit(acknowledged: boolean) {
    setSavingEdit(true);
    setEmailRefusal(null);
    // Which step we're on. Each one commits before the next begins, so a
    // failure has to name the step that actually failed — claiming "nothing
    // was saved" after `update()` has already landed pushes the operator into
    // re-submitting edits that are stored, which is how duplicates get made.
    let phase: "details" | "ids" | "approve" = "details";
    try {
      await registrationService.update(registrationId, draft);
      phase = "ids";
      await syncValidIds();
      phase = "approve";
      await registrationService.approve(registrationId, approvalBody(acknowledged));
      toast.success("Registration updated and approved. Member profile activated.");
      router.push(`/borrowers/${registrationId}`);
    } catch (err) {
      const refusal = phase === "approve" ? possibleDuplicateRefusal(err) : null;
      if (phase === "details") {
        notifyError(err, "We couldn't save this registration. Please try again.");
      } else if (err instanceof ValidIdSyncError) {
        toast.error(err.message, { description: "The rest of your changes were saved." });
      } else if (phase === "ids") {
        notifyError(
          err,
          "We couldn't finish updating the valid IDs. Please try again.",
          "The rest of your changes were saved."
        );
      } else if (refusal) {
        // The changes are saved; only the approval waits for the confirmation.
        duplicate.askAfterRefusal(refusal, () => void approve(true));
      } else {
        // Only the approval gate refused — the applicant is no longer pending,
        // has no branch, has no valid ID on a site that requires one, or kept
        // an email another member holds. Stay in edit mode so the operator can
        // fix the cause rather than losing the screen.
        showBranchRefusal(err);
        setEmailRefusal(approvalEmailRefusal(err));
        notifyError(
          err,
          "We couldn't approve this registration. Please try again.",
          "Your changes were saved — only the approval didn't go through."
        );
      }
      // Any failure past `update()` can leave the editor out of step with the
      // server: syncValidIds deletes and re-uploads entry by entry, so a
      // half-finished run leaves drafts still marked new that are already
      // stored. Re-seed from the server before any retry — skipping this is
      // what puts two copies of the same ID on an applicant's file.
      await reloadValidIds();
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleReject(reason: string) {
    // RejectDialog only clears its submitting flag; without this catch a failed
    // reject looked to the operator like nothing happened at all.
    try {
      await registrationService.reject(registrationId, { reason });
      toast.success("Registration rejected. The record was kept, not deleted.");
      setRejectOpen(false);
      router.push("/borrowers");
    } catch (err) {
      notifyError(err, "We couldn't reject this registration. Please try again.");
      // Re-throw purely as a signal: the dialog stays open and keeps the typed
      // reason for a retry. The message is already on screen, so RejectDialog
      // swallows this rather than reporting it twice.
      throw err;
    }
  }

  function openValidId(item: RegistrationValidId, label: string) {
    const images: PreviewImage[] = [];
    if (item.front_url) images.push({ url: fileUrl(item.front_url), caption: "Front" });
    if (item.back_url) images.push({ url: fileUrl(item.back_url), caption: "Back" });
    if (images.length === 0) return;
    setIdPreview({ title: label, images });
  }

  if (loading) {
    return <PageLoader />;
  }

  if (loadError || !registration) {
    return (
      <div className={cn(FIT_CLASSES.loader, "flex-col gap-3 text-center")}>
        <AlertTriangle className="h-10 w-10 text-destructive/60" />
        <p className="text-sm text-muted-foreground">{loadError ?? "Registration not found."}</p>
        <Link href="/borrowers" className="text-sm text-brand-orange hover:underline">
          ← Back to Members
        </Link>
      </div>
    );
  }

  const fullName = `${registration.first_name} ${registration.last_name}`;
  const submittedAt = registrationSubmittedAt(registration);
  // Drives the copy and hides the review controls: this page is reachable
  // from the Rejected tab, where the decision has already been made.
  const isRejected = registration.status === "rejected";

  return (
    <>
      <PageFill className="gap-4">
        {/* Header */}
        <Link
          href="/borrowers"
          className="inline-flex items-center gap-1 self-start text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Members
        </Link>
        <div className="flex shrink-0 items-center gap-5">
          <button
            type="button"
            aria-label={registration.photo_url ? "View profile photo" : "Profile photo"}
            onClick={() => registration.photo_url && setPhotoViewerOpen(true)}
            disabled={!registration.photo_url}
            className="group relative block shrink-0 rounded-full"
          >
            <Avatar className="size-20 sm:size-24">
              {registration.photo_url ? (
                <AvatarImage src={fileUrl(registration.photo_url)} alt={fullName} />
              ) : null}
              <AvatarFallback className="bg-brand-orange/10 text-brand-orange text-2xl font-semibold">
                {getInitials(fullName)}
              </AvatarFallback>
            </Avatar>
            {registration.photo_url ? (
              <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity">
                <Maximize2 className="h-5 w-5 text-white" />
              </div>
            ) : null}
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-bold tracking-tight truncate">
              {isRejected ? "Rejected Application" : "Review Registration"} — {fullName}
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Submitted {submittedAt ? formatDateLong(submittedAt) : "—"} ·{" "}
              {isRejected ? "Rejected — see the reason on the right" : "Pending verification"}
            </p>
          </div>
        </div>

        {/* Two-column layout; at fit it scrolls in its own box and the
            decision panel stays pinned at the box's top. */}
        <ScrollBox className="p-px">
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6">
            <div className="space-y-4 min-w-0">
              {registration.possible_duplicate ? (
                <PossibleDuplicateNotice
                  duplicate={registration.possible_duplicate}
                  pending={!isRejected}
                />
              ) : null}
              <RegistrationInfoCards
                registration={registration}
                editMode={editMode}
                draft={draft}
                onDraftChange={handleDraftChange}
              />

              <Card>
                <CardContent className="pt-5 fit:pt-0">
                  <h3 className="text-xs font-bold uppercase tracking-widest text-brand-orange mb-3 pb-2 border-b border-brand-orange/20">
                    Valid IDs
                  </h3>
                  {editMode ? (
                    <RegistrationValidIdsEditor
                      drafts={idDrafts}
                      onChange={setIdDrafts}
                    />
                  ) : validIds.length === 0 ? (
                    <p className="text-sm text-muted-foreground italic py-2">
                      No valid IDs were uploaded with this application.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-3 gap-4 pt-1">
                      {validIds.map((item) => {
                        const label =
                          item.custom_type_name?.trim() ||
                          VALID_ID_OPTIONS.find((o) => o.value === item.type)?.label ||
                          item.type;
                        const sides = [
                          { side: "Front", src: fileUrl(item.front_url) },
                          { side: "Back", src: fileUrl(item.back_url) },
                        ].filter((s) => s.src);
                        return (
                          <div key={item.id} className="space-y-2">
                            <div>
                              <p className="text-sm font-semibold capitalize">
                                {label}
                              </p>
                              {item.id_number && (
                                <p className="text-xs text-muted-foreground font-mono">
                                  {item.id_number}
                                </p>
                              )}
                            </div>
                            {sides.length === 0 ? (
                              <p className="text-xs text-muted-foreground italic">
                                No images uploaded
                              </p>
                            ) : (
                              <div className="grid grid-cols-2 gap-2">
                                {sides.map((s) => (
                                  <button
                                    key={s.side}
                                    type="button"
                                    onClick={() => openValidId(item, label)}
                                    className="group relative block aspect-[3/2] overflow-hidden rounded-md border border-border bg-muted/30 hover:border-brand-orange/50 transition-colors"
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={s.src}
                                      alt={`${label} ${s.side}`}
                                      className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                                    />
                                    <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity">
                                      <Maximize2 className="h-5 w-5 text-white" />
                                    </div>
                                  </button>
                                ))}
                              </div>
                            )}
                            <p className="text-[10px] uppercase tracking-widest text-muted-foreground/70">
                              {sides.map((s) => s.side).join(" · ")}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
            <ReviewActionPanel
              registration={registration}
              editMode={editMode}
              approving={approving}
              savingEdit={savingEdit}
              onApprove={handleApprove}
              onReject={() => setRejectOpen(true)}
              onToggleEdit={() => {
                setEditMode((prev) => {
                  const next = !prev;
                  if (next) setIdDrafts(validIds.map(draftFromServer));
                  else setIdDrafts([]);
                  return next;
                });
                setDraft({});
              }}
              onSaveEdit={handleSaveEdit}
              branchField={<ApprovalBranchField branch={branch} disabled={approving || savingEdit} />}
              approvalRefusal={emailRefusal}
            />
          </div>
        </ScrollBox>
      </PageFill>

      <RejectDialog
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        onConfirm={handleReject}
      />

      <PossibleDuplicateDialog
        text={duplicate.text}
        onCancel={duplicate.cancel}
        onConfirm={duplicate.confirm}
      />

      <ImagePreviewDialog
        open={!!idPreview}
        onOpenChange={(o) => !o && setIdPreview(null)}
        title={idPreview?.title}
        images={idPreview?.images ?? []}
      />

      <Dialog open={photoViewerOpen} onOpenChange={setPhotoViewerOpen}>
        <DialogContent size="lg" className="p-0">
          <DialogHeader className="p-4 pb-2">
            <DialogTitle>{fullName}</DialogTitle>
          </DialogHeader>
          {registration.photo_url ? (
            <div className="flex items-center justify-center p-4 pt-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={fileUrl(registration.photo_url)}
                alt={fullName}
                className="max-h-[70vh] w-auto max-w-full rounded-lg object-contain"
              />
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

// The review starts by reading the registration, which needs `borrowers:view`.
export default function RegistrationReviewPage() {
  return (
    <RouteGuard permission="borrowers:approve" pageName="Review Registration">
      <RouteGuard permission="borrowers:view" pageName="Review Registration">
        <RegistrationReviewContent />
      </RouteGuard>
    </RouteGuard>
  );
}