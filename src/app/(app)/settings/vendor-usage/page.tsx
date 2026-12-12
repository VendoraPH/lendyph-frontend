"use client";

import { RouteGuard } from "@/components/common/route-guard";
import { VENDORA_LINK_PERMISSIONS } from "@/constants/navigation";
import { VendorUsageScreen } from "./_components/vendor-usage-screen";
import { PAGE_TITLE } from "./_lib/vendor-usage-view";

/**
 * Settings → Vendora Link: `vendor_usage:manage` (the Billing Link, in a build
 * with NEXT_PUBLIC_ENABLE_VENDOR_USAGE) or `vendor_settings:manage` (the
 * Settings Link), both the Super Admin's; changes also need the administrator
 * password. With neither section available it reads not found.
 */
export default function VendorUsageSettingsPage() {
  return (
    <RouteGuard permission={VENDORA_LINK_PERMISSIONS} pageName={PAGE_TITLE}>
      <VendorUsageScreen />
    </RouteGuard>
  );
}
