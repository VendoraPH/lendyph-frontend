import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { env } from "@/config/env";

/** Settings → Usage ships with the Existing Loans wizard: off unless NEXT_PUBLIC_ENABLE_EXISTING_LOANS is set at build time. */
export default function UsageSettingsLayout({ children }: { children: ReactNode }) {
  if (!env.features.existingLoans) notFound();
  return children;
}
