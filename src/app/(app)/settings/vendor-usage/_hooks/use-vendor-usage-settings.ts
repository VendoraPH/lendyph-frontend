"use client";

import { useEffect, useReducer, useRef, useState } from "react";
import { httpStatusOf } from "@/lib/api-error";
import { notifyError, notifySuccess } from "@/lib/notify";
import { useSubmitGuard } from "@/hooks/use-submit-guard";
import { menuVisibilityService } from "@/services/menu-visibility.service";
import { vendorUsageService } from "@/services/vendor-usage.service";
import type { VendorUsageChanges, VendorUsageSettings } from "@/types/vendor-usage";
import { isOverrideRequired } from "@/app/(app)/settings/menu-visibility/_lib/menu-visibility-view";
import { tokenRevealReducer } from "../_lib/vendor-usage-view";

export type VendorUsageStatus = "loading" | "ready" | "denied" | "error";

/**
 * Settings → Vendora Billing Link's settings and its changes. Reads need only
 * `vendor_usage:manage`; a change the server refuses with 403
 * `override_required` opens the administrator password dialog and, once it's
 * unlocked, is sent again. A newly issued token is held only while its dialog
 * is open (`tokenRevealReducer`), never in storage.
 */
export function useVendorUsageSettings() {
  const [status, setStatus] = useState<VendorUsageStatus>("loading");
  const [settings, setSettings] = useState<VendorUsageSettings | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const [askPassword, setAskPassword] = useState(false);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [reveal, dispatchReveal] = useReducer(tokenRevealReducer, null);
  /** The change waiting for the password, sent again once it's unlocked. */
  const pending = useRef<(() => void) | null>(null);
  const { submitting, run } = useSubmitGuard();

  useEffect(() => {
    let cancelled = false;
    vendorUsageService.settings().then(
      (answer) => {
        if (cancelled) return;
        setSettings(answer);
        setStatus("ready");
      },
      (err: unknown) => {
        if (!cancelled) setStatus(httpStatusOf(err) === 403 ? "denied" : "error");
      },
    );
    return () => {
      cancelled = true;
    };
  }, [reloadCount]);

  /**
   * Sends a change. On `override_required` the change waits for the password;
   * any other refusal goes to `onRefused` (when it handles it) or a toast.
   */
  function change<T>(
    call: () => Promise<T>,
    done: (answer: T) => void,
    failure: string,
    onRefused?: (err: unknown) => boolean,
  ): void {
    const attempt = () => {
      run(call)
        ?.then(done)
        .catch((err: unknown) => {
          if (isOverrideRequired(err)) {
            pending.current = attempt;
            setAskPassword(true);
          } else if (!onRefused?.(err)) notifyError(err, failure);
        });
    };
    attempt();
  }

  function update(changes: VendorUsageChanges, saidOnSuccess: string, onRefused?: (err: unknown) => boolean, after?: () => void) {
    change(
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
    change(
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
    change(
      () => vendorUsageService.revokeToken(),
      (answer) => {
        setSettings(answer);
        notifySuccess("Usage token revoked", "Vendora's billing can no longer read the feed with it.");
        after?.();
      },
      "The usage token couldn't be revoked.",
    );
  }

  function unlocked(until: string) {
    setAskPassword(false);
    setExpiresAt(until);
    setSettings((current) => (current ? { ...current, override_open: true } : current));
    const retry = pending.current;
    pending.current = null;
    retry?.();
  }

  function passwordDialog(open: boolean) {
    if (!open) pending.current = null;
    setAskPassword(open);
  }

  function lock() {
    run(() => menuVisibilityService.lock())
      ?.then(() => {
        setExpiresAt(null);
        setSettings((current) => (current ? { ...current, override_open: false } : current));
      })
      .catch((err: unknown) => notifyError(err, "Access couldn't be ended."));
  }

  return {
    status,
    settings,
    submitting,
    askPassword,
    expiresAt,
    reveal,
    passwordDialog,
    unlocked,
    denied: () => {
      pending.current = null;
      setAskPassword(false);
      setStatus("denied");
    },
    closeReveal: () => dispatchReveal({ type: "closed" }),
    update,
    issueToken,
    revokeToken,
    lock,
    retry: () => {
      setStatus("loading");
      setReloadCount((n) => n + 1);
    },
  };
}

export type VendorUsageSettingsPage = ReturnType<typeof useVendorUsageSettings>;
