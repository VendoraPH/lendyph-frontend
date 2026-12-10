import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { env } from "@/config/env";

/** Settings → Vendora Billing Link: off unless NEXT_PUBLIC_ENABLE_VENDOR_USAGE is set at build time. */
export default function VendorUsageSettingsLayout({ children }: { children: ReactNode }) {
  if (!env.features.vendorUsage) notFound();
  return children;
}
