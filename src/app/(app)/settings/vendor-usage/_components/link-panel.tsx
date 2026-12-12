"use client";

import { useState } from "react";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { formatDateTime } from "@/lib/format";
import type { VendorUsageSettings } from "@/types/vendor-usage";
import type { VendorUsageSettingsPage } from "../_hooks/use-vendor-usage-settings";
import { MAX_ALLOWED_IPS, switchConfirm } from "../_lib/vendor-usage-view";
import { AllowedIpsEditor } from "./allowed-ips-editor";
import { ConfirmChangeDialog, type PendingChange } from "./confirm-change-dialog";
import { CopyButton } from "./copy-button";
import { TokenCard } from "./token-card";

interface LinkPanelProps {
  settings: VendorUsageSettings;
  page: VendorUsageSettingsPage;
}

/** What the link is, its switches, the token, the allowed addresses and the signing key. */
export function LinkPanel({ settings, page }: LinkPanelProps) {
  const [confirming, setConfirming] = useState<PendingChange | null>(null);
  const busy = page.submitting;

  function askSwitch(field: "enabled" | "amounts_shared", next: boolean) {
    const words = switchConfirm(field, next);
    setConfirming({
      ...words,
      destructive: false,
      confirm: () =>
        page.update(
          { [field]: next },
          field === "enabled"
            ? next ? "The feed is on" : "The feed is off"
            : next ? "Loan amounts are shared" : "Loan amounts are no longer shared",
        ),
    });
  }

  return (
    <div className="space-y-4">
      <section aria-labelledby="vu-about" className="space-y-3 rounded-lg border p-4">
        <h2 id="vu-about" className="text-base font-semibold">
          What the link shares
        </h2>
        <p className="text-sm">
          Vendora&rsquo;s billing reads this site&rsquo;s billing records through a feed, to count what is billed. Each
          record carries only billing details: an anonymous reference, the kind (a new loan release, a restructure
          release or an existing loan registration) and the date. The loan amount goes only while amount sharing is on.
          Names, member codes, contact details and every other member detail are never sent.
        </p>
        <div className="space-y-1">
          <Label htmlFor="vu-feed-url">Feed address</Label>
          <div className="flex items-center gap-2">
            <code id="vu-feed-url" className="min-w-0 break-all rounded-md border bg-muted/40 px-3 py-1.5 font-mono text-sm">
              {settings.feed_url}
            </code>
            <CopyButton text={settings.feed_url} label="Copy the feed address" copied="Feed address copied" />
          </div>
        </div>
        {settings.first_event_at && (
          <p className="text-sm text-muted-foreground">
            The first billing record is from {formatDateTime(settings.first_event_at)}.
          </p>
        )}
        <div className="flex flex-col gap-3 border-t pt-3 sm:flex-row sm:gap-8">
          <div className="flex items-center gap-3">
            <Switch
              id="vu-enabled"
              checked={settings.enabled}
              onCheckedChange={(next) => askSwitch("enabled", next)}
              disabled={busy}
            />
            <Label htmlFor="vu-enabled">Feed {settings.enabled ? "on" : "off"}</Label>
          </div>
          <div className="flex items-center gap-3">
            <Switch
              id="vu-amounts"
              checked={settings.amounts_shared}
              onCheckedChange={(next) => askSwitch("amounts_shared", next)}
              disabled={busy}
            />
            <Label htmlFor="vu-amounts">Share loan amounts {settings.amounts_shared ? "on" : "off"}</Label>
          </div>
        </div>
      </section>

      <TokenCard
        token={settings.token}
        busy={busy}
        onIssue={() => page.issueToken()}
        onRevoke={() => page.revokeToken()}
        onConfirm={setConfirming}
      />

      <AllowedIpsEditor
        saved={settings.allowed_ips}
        busy={busy}
        onSave={(allowedIps, said, onRefused, after) => page.update({ allowed_ips: allowedIps }, said, onRefused, after)}
        description={
          <>
            Only these addresses may read the feed: IPv4 or IPv6 addresses, or ranges such as 203.0.113.0/24, at most{" "}
            {MAX_ALLOWED_IPS}. Leave it empty to let any address read it with the token.
          </>
        }
        savedEmpty="Any address may read the feed now"
      />

      <section aria-labelledby="vu-key" className="space-y-2 rounded-lg border p-4">
        <h2 id="vu-key" className="text-base font-semibold">
          Signing key
        </h2>
        <p className="text-sm text-muted-foreground">
          Each downloaded usage file is signed with this site&rsquo;s key. Vendora&rsquo;s CRM uses the key&rsquo;s public
          half to check that an uploaded file came from this site and wasn&rsquo;t changed.
        </p>
        {settings.public_key_fingerprint ? (
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Fingerprint</span>
            <code className="font-mono">{settings.public_key_fingerprint}</code>
            <CopyButton
              text={settings.public_key_fingerprint}
              label="Copy the key fingerprint"
              copied="Key fingerprint copied"
            />
          </div>
        ) : (
          <p className="text-sm">No signing key yet.</p>
        )}
      </section>

      <ConfirmChangeDialog change={confirming} onCancel={() => setConfirming(null)} />
    </div>
  );
}
