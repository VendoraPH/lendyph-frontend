"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageLoader } from "@/components/common/page-fill";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/api-error";
import { existingLoanRegistrationService } from "@/services/existing-loan-registration.service";
import type { RegistrationDraft } from "@/types/existing-loan-registration";
import { EXISTING_LOANS_HREF } from "../_lib/list-query";
import { RegistrationWizard } from "./registration-wizard";

interface Loaded {
  id: string;
  draft: RegistrationDraft | null;
  error: string | null;
}

/** Reads the draft, then opens the wizard on it; a registered or discarded one says so instead. */
export function RegistrationLoader({ id }: { id: string }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    existingLoanRegistrationService.show(id).then(
      (draft) => !cancelled && setLoaded({ id, draft, error: null }),
      (err: unknown) =>
        !cancelled && setLoaded({ id, draft: null, error: getErrorMessage(err, "We couldn't open this draft. Please try again.") }),
    );
    return () => {
      cancelled = true;
    };
  }, [id, attempt]);

  const current = loaded?.id === id ? loaded : null;
  const back = (
    <Link
      href={EXISTING_LOANS_HREF}
      className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      Back to Existing Loans
    </Link>
  );

  if (current === null) return <PageLoader />;
  const { draft, error } = current;

  return (
    <>
      <div className="space-y-1">
        {back}
        <h1 className="text-2xl font-bold tracking-tight">Register an Existing Loan</h1>
        <p className="text-sm text-muted-foreground">
          A loan that started before Lendy, with its history. Each step is saved as you continue, so the draft can be
          finished later.
        </p>
      </div>
      {error || draft === null ? (
        <div role="alert" className="flex flex-col items-start gap-3 text-sm">
          <p className="text-destructive">{error}</p>
          <Button variant="outline" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </Button>
        </div>
      ) : draft.status !== "draft" ? (
        <div className="space-y-3 rounded-lg border p-4 text-sm">
          <p>
            {draft.status === "registered"
              ? `This draft is registered${draft.loan ? ` as loan ${draft.loan.display_number}` : ""}. The registration is locked.`
              : draft.status === "voided"
                ? `This registration was voided${draft.loan ? ` with loan ${draft.loan.display_number}` : ""}. It stays on file and can't be changed.`
                : "This draft was discarded."}
          </p>
          {draft.loan ? (
            <Button variant="outline" nativeButton={false} render={<Link href={`/loans/${draft.loan.id}`} />}>
              Open loan
            </Button>
          ) : null}
        </div>
      ) : (
        <RegistrationWizard initial={draft} />
      )}
    </>
  );
}
