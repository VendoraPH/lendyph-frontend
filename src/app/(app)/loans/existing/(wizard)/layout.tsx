import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { env } from "@/config/env";

// The Existing Loans list and wizard are gated on NEXT_PUBLIC_ENABLE_EXISTING_LOANS,
// off by default until the deployment's backend has EXISTING_LOANS_ENABLED on.
// Hiding the menu item isn't enough, so a direct URL answers not found too. The
// quick entry (/loans/existing/new) sits outside this group and stays reachable.
export default function ExistingLoansWizardLayout({ children }: { children: ReactNode }) {
  if (!env.features.existingLoans) {
    notFound();
  }

  return children;
}
