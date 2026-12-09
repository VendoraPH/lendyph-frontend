"use client";

import { RouteGuard } from "@/components/common/route-guard";
import { UsageScreen } from "./_components/usage-screen";

/** The usage ledger is the whole cooperative's, so the page needs both, as the server does. */
export default function UsageSettingsPage() {
  return (
    <RouteGuard permission="usage:view" pageName="Usage">
      <RouteGuard permission="branches:view_all" pageName="Usage">
        <UsageScreen />
      </RouteGuard>
    </RouteGuard>
  );
}
