"use client";

import { Suspense } from "react";
import { RouteGuard } from "@/components/common";
import { PageFill, PageLoader } from "@/components/common/page-fill";
import { RegistrationsList } from "./_components/registrations-list";

/**
 * Loans → Existing Loans (ClickUp 14zfbg0fjzv): the registration wizard's
 * list. Needs `existing_loans:view`; behind NEXT_PUBLIC_ENABLE_EXISTING_LOANS
 * (this group's layout) and Menu Visibility's Data Import.
 */
export default function ExistingLoansPage() {
  return (
    <RouteGuard permission="existing_loans:view" pageName="Existing Loans">
      <PageFill>
        <Suspense fallback={<PageLoader />}>
          <RegistrationsList />
        </Suspense>
      </PageFill>
    </RouteGuard>
  );
}
