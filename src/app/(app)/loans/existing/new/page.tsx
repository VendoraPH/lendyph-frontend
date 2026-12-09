"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { RouteGuard } from "@/components/common";
import { PageFill } from "@/components/common/page-fill";
import { ExistingLoanEntry } from "../_components/existing-loan-entry";
import { ADD_EXISTING_LOAN_TITLE } from "../_lib/access";

/**
 * Add Existing Loan (ClickUp 14zfbg0fjzv, quick entry): a loan that started
 * before Lendy, entered from the coop's own record. Needs `imports:process`
 * and `loans:create`; Menu Visibility's Data Import owns the page.
 */
export default function AddExistingLoanPage() {
  return (
    <RouteGuard permission="imports:process" pageName={ADD_EXISTING_LOAN_TITLE}>
      <RouteGuard permission="loans:create" pageName={ADD_EXISTING_LOAN_TITLE}>
        <PageFill className="pb-10 fit:pb-0">
          <div className="space-y-1">
            <Link
              href="/loans"
              className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to Loans
            </Link>
            <h1 className="text-2xl font-bold tracking-tight">{ADD_EXISTING_LOAN_TITLE}</h1>
            <p className="text-sm text-muted-foreground">
              For a loan that started before Lendy. It is saved as Ongoing at once, with no approval, no release
              and nothing posted to the books.
            </p>
          </div>
          <ExistingLoanEntry />
        </PageFill>
      </RouteGuard>
    </RouteGuard>
  );
}
