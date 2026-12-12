"use client";

import { useEffect, useReducer, useState } from "react";
import { notifySuccess } from "@/lib/notify";
import { vendorSettingsService } from "@/services/vendor-settings.service";
import type { VendorSettingsLink, VendorSettingsLinkUpdate } from "@/types/vendor-settings";
import { tokenRevealReducer } from "../_lib/vendor-usage-view";
import { sectionStatusFromError, type SectionStatus } from "../_lib/vendora-link-view";
import type { AdminOverride } from "./use-admin-override";

/**
 * Settings → Vendora Link's Settings Link: the token Vendora CRM reads and
 * changes this site's settings with. Reads need `vendor_settings:manage`
 * (`allowed`); changes go through the page's administrator override. A 404
 * (the site's VENDOR_SETTINGS_ENABLED off) leaves the section off. A newly
 * issued token is held only while its dialog is open, never in storage.
 */
export function useVendorSettingsLink(allowed: boolean, override: AdminOverride) {
  const [status, setStatus] = useState<SectionStatus>(allowed ? "loading" : "off");
  const [link, setLink] = useState<VendorSettingsLink | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const [reveal, dispatchReveal] = useReducer(tokenRevealReducer, null);

  useEffect(() => {
    if (!allowed) return;
    let cancelled = false;
    vendorSettingsService.settings().then(
      (answer) => {
        if (cancelled) return;
        setLink(answer);
        setStatus("ready");
      },
      (err: unknown) => {
        // A refresh after a change keeps what is on screen when it fails.
        if (!cancelled) setStatus((current) => (current === "ready" ? current : sectionStatusFromError(err)));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [allowed, reloadCount]);

  /** Reads it again, keeping the section on screen (after a token is issued or revoked). */
  const refresh = () => setReloadCount((n) => n + 1);

  function update(next: VendorSettingsLinkUpdate, saidOnSuccess: string, onRefused?: (err: unknown) => boolean, after?: () => void) {
    override.change(
      () => vendorSettingsService.update(next),
      (answer) => {
        setLink(answer);
        notifySuccess(saidOnSuccess);
        after?.();
      },
      "The Settings Link couldn't be saved.",
      onRefused,
    );
  }

  function issueToken() {
    override.change(
      () => vendorSettingsService.issueToken(),
      (answer) => {
        dispatchReveal({ type: "issued", token: answer.token });
        refresh();
      },
      "The settings token couldn't be issued.",
    );
  }

  function revokeToken() {
    override.change(
      () => vendorSettingsService.revokeToken(),
      () => {
        setLink((current) => (current ? { ...current, token: null } : current));
        notifySuccess("Settings token revoked", "Vendora CRM can no longer read or change this site's settings with it.");
        refresh();
      },
      "The settings token couldn't be revoked.",
    );
  }

  return {
    status,
    link,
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

export type VendorSettingsLinkPage = ReturnType<typeof useVendorSettingsLink>;
