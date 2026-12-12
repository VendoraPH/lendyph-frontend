"use client";

import { useEffect, useReducer, useState } from "react";
import { notifySuccess } from "@/lib/notify";
import { vendorUsageService } from "@/services/vendor-usage.service";
import type { VendorUsageChanges, VendorUsageSettings } from "@/types/vendor-usage";
import { tokenRevealReducer } from "../_lib/vendor-usage-view";
import { sectionStatusFromError, type SectionStatus } from "../_lib/vendora-link-view";
import type { AdminOverride } from "./use-admin-override";

/**
 * Settings → Vendora Link's Billing Link: its settings and its changes. Reads
 * need only `vendor_usage:manage`; changes go through the page's
 * administrator override. `allowed` false (no permission, or a build without
 * NEXT_PUBLIC_ENABLE_VENDOR_USAGE) reads nothing and leaves the section off,
 * as does a 404 (the site's VENDOR_USAGE_ENABLED off). A newly issued token
 * is held only while its dialog is open (`tokenRevealReducer`), never in
 * storage.
 */
export function useVendorUsageSettings(allowed: boolean, override: AdminOverride) {
  const [status, setStatus] = useState<SectionStatus>(allowed ? "loading" : "off");
  const [settings, setSettings] = useState<VendorUsageSettings | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const [reveal, dispatchReveal] = useReducer(tokenRevealReducer, null);

  useEffect(() => {
    if (!allowed) return;
    let cancelled = false;
    vendorUsageService.settings().then(
      (answer) => {
        if (cancelled) return;
        setSettings(answer);
        setStatus("ready");
      },
      (err: unknown) => {
        if (!cancelled) setStatus(sectionStatusFromError(err));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [allowed, reloadCount]);

  function update(changes: VendorUsageChanges, saidOnSuccess: string, onRefused?: (err: unknown) => boolean, after?: () => void) {
    override.change(
      () => vendorUsageService.update(changes),
      (answer) => {
        setSettings(answer);
        notifySuccess(saidOnSuccess);
        after?.();
      },
      "The Vendora Billing Link couldn't be saved.",
      onRefused,
    );
  }

  function issueToken(after?: () => void) {
    override.change(
      () => vendorUsageService.issueToken(),
      (answer) => {
        setSettings(answer.settings);
        dispatchReveal({ type: "issued", token: answer.token });
        after?.();
      },
      "The usage token couldn't be issued.",
    );
  }

  function revokeToken(after?: () => void) {
    override.change(
      () => vendorUsageService.revokeToken(),
      (answer) => {
        setSettings(answer);
        notifySuccess("Usage token revoked", "Vendora's billing can no longer read the feed with it.");
        after?.();
      },
      "The usage token couldn't be revoked.",
    );
  }

  return {
    status,
    settings,
    submitting: override.submitting,
    reveal,
    closeReveal: () => dispatchReveal({ type: "closed" }),
    update,
    issueToken,
    revokeToken,
    retry: () => {
      setStatus("loading");
      setReloadCount((n) => n + 1);
    },
  };
}

export type VendorUsageSettingsPage = ReturnType<typeof useVendorUsageSettings>;
