"use client";

import { use } from "react";
import { RouteGuard } from "@/components/common";
import { PageFill } from "@/components/common/page-fill";
import { RegistrationLoader } from "../_components/registration-loader";

/**
 * One existing loan registration: the wizard for a draft. Saving needs
 * `existing_loans:create`; the server checks every step.
 */
export default function ExistingLoanRegistrationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <RouteGuard permission="existing_loans:create" pageName="Register an Existing Loan">
      <PageFill className="pb-10 fit:pb-0">
        <RegistrationLoader id={id} />
      </PageFill>
    </RouteGuard>
  );
}
