"use client";

import { RouteGuard } from "@/components/common/route-guard";
import { VendorUsageScreen } from "./_components/vendor-usage-screen";

/** Settings → Vendora Billing Link: `vendor_usage:manage` (the Super Admin's); changes also need the administrator password. */
export default function VendorUsageSettingsPage() {
  return (
    <RouteGuard permission="vendor_usage:manage" pageName="Vendora Billing Link">
      <VendorUsageScreen />
    </RouteGuard>
  );
}
