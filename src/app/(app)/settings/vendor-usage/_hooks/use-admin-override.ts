"use client";

import { useRef, useState } from "react";
import { notifyError } from "@/lib/notify";
import { useSubmitGuard } from "@/hooks/use-submit-guard";
import { menuVisibilityService } from "@/services/menu-visibility.service";
import { isOverrideRequired } from "@/app/(app)/settings/menu-visibility/_lib/menu-visibility-view";

/**
 * The administrator override for Settings → Vendora Link, shared by its two
 * sections. A change the server refuses with 403 `override_required` opens the
 * password dialog and, once it's unlocked, is sent again. One change at a
 * time, across both sections.
 */
export function useAdminOverride() {
  const [askPassword, setAskPassword] = useState(false);
  /** When the override typed on this page ends; null until it's typed here. */
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  /** Lock was pressed here, so an earlier answer saying it's open no longer counts. */
  const [lockedHere, setLockedHere] = useState(false);
  /** The server refused the user the override outright (403 on the password). */
  const [denied, setDenied] = useState(false);
  /** The change waiting for the password, sent again once it's unlocked. */
  const pending = useRef<(() => void) | null>(null);
  const { submitting, run } = useSubmitGuard();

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

  function unlocked(until: string) {
    setAskPassword(false);
    setExpiresAt(until);
    setLockedHere(false);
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
        setLockedHere(true);
      })
      .catch((err: unknown) => notifyError(err, "Access couldn't be ended."));
  }

  return {
    askPassword,
    expiresAt,
    lockedHere,
    denied,
    submitting,
    change,
    unlocked,
    passwordDialog,
    lock,
    deny: () => {
      pending.current = null;
      setAskPassword(false);
      setDenied(true);
    },
  };
}

export type AdminOverride = ReturnType<typeof useAdminOverride>;
