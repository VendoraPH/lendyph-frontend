"use client";

import { useState } from "react";
import { KeyRound, RefreshCw, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { formatDateTime } from "@/lib/format";
import type { VendorSettingsLink } from "@/types/vendor-settings";
import type { VendorSettingsLinkPage } from "../_hooks/use-vendor-settings-link";
import { MAX_ALLOWED_IPS } from "../_lib/vendor-usage-view";
import {
  SETTINGS_REVOKE_CONFIRM,
  checkAllowedAddresses,
  settingsIssueConfirm,
  settingsSwitchConfirm,
} from "../_lib/vendora-link-view";
import { AllowedIpsEditor } from "./allowed-ips-editor";
import { ConfirmChangeDialog, type PendingChange } from "./confirm-change-dialog";

interface SettingsLinkPanelProps {
  link: VendorSettingsLink;
  page: VendorSettingsLinkPage;
}

const checkAddresses = (rows: readonly string[]) => checkAllowedAddresses(rows, MAX_ALLOWED_IPS);

/**
 * The Settings Link: its switch, the settings token Vendora CRM uses, the
 * addresses it may come from, and the latest changes it made. Every change
 * here asks first and needs the administrator password.
 */
export function SettingsLinkPanel({ link, page }: SettingsLinkPanelProps) {
  const [confirming, setConfirming] = useState<PendingChange | null>(null);
  const busy = page.submitting;
  const token = link.token;

  function askSwitch(next: boolean) {
    setConfirming({
      ...settingsSwitchConfirm(next),
      confirm: () =>
        page.update(
          { enabled: next, allowed_ips: link.allowed_ips },
          next ? "The Settings Link is on" : "The Settings Link is off",
        ),
    });
  }

  const askIssue = () => setConfirming({ ...settingsIssueConfirm(token !== null), confirm: page.issueToken });
  const askRevoke = () => setConfirming({ ...SETTINGS_REVOKE_CONFIRM, destructive: true, confirm: page.revokeToken });

  return (
    <div className="space-y-4">
      <section aria-labelledby="vs-about" className="space-y-3 rounded-lg border p-4">
        <h2 id="vs-about" className="text-base font-semibold">
          What the Settings Link does
        </h2>
        <p className="text-sm">
          Vendora CRM reads this site&rsquo;s menus and features through the Settings Link, and can switch the ones it
          may on or off, so Vendora manages its clients&rsquo; settings in one place. It never moves money and never
          reads member records. Settings that change money, approvals or messages to members stay on this site.
        </p>
        <div className="flex items-center gap-3 border-t pt-3">
          <Switch id="vs-enabled" checked={link.enabled} onCheckedChange={askSwitch} disabled={busy} />
          <Label htmlFor="vs-enabled">Settings Link {link.enabled ? "on" : "off"}</Label>
        </div>
      </section>

      <section aria-labelledby="vs-token" className="space-y-3 rounded-lg border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="vs-token" className="flex items-center gap-2 text-base font-semibold">
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            Settings token
          </h2>
          <Badge variant={token ? "default" : "outline"}>{token ? "Active" : "No active token"}</Badge>
        </div>
        {token ? (
          <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-muted-foreground">Token</dt>
              <dd className="font-mono">{token.hint}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Issued</dt>
              <dd>
                {token.created_at ? formatDateTime(token.created_at) : "—"}
                {token.created_by?.name ? ` by ${token.created_by.name}` : ""}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Last used</dt>
              <dd>{token.last_used_at ? formatDateTime(token.last_used_at) : "Not used yet"}</dd>
            </div>
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">
            Issue a token for Vendora CRM to connect to this site. Without one, every request from it is refused.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={askIssue} disabled={busy}>
            {token ? <RefreshCw className="h-4 w-4" aria-hidden="true" /> : <KeyRound className="h-4 w-4" aria-hidden="true" />}
            {token ? "Issue new token" : "Issue token"}
          </Button>
          {token && (
            <Button type="button" variant="outline" onClick={askRevoke} disabled={busy}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Revoke
            </Button>
          )}
        </div>
      </section>

      <AllowedIpsEditor
        saved={link.allowed_ips}
        busy={busy}
        onSave={(allowedIps, said, onRefused, after) =>
          page.update({ enabled: link.enabled, allowed_ips: allowedIps }, said, onRefused, after)
        }
        description={
          <>
            Only these addresses may use the settings token: IPv4 or IPv6 addresses, or ranges such as
            203.0.113.0/24, at most {MAX_ALLOWED_IPS}. Leave it empty to let any address use it.
          </>
        }
        savedEmpty="Any address may use the settings token now"
        check={checkAddresses}
      />

      <section aria-labelledby="vs-changes" className="space-y-3 rounded-lg border p-4">
        <div>
          <h2 id="vs-changes" className="text-base font-semibold">
            Changes made through Vendora CRM
          </h2>
          <p className="text-sm text-muted-foreground">The 10 latest, newest first. The Audit Trail keeps every one.</p>
        </div>
        {link.recent_changes.length === 0 ? (
          <p className="text-sm">No changes made through Vendora CRM yet.</p>
        ) : (
          <ul className="divide-y text-sm">
            {link.recent_changes.map((change, index) => (
              <li key={`${change.at}-${index}`} className="flex flex-col gap-0.5 py-2 sm:flex-row sm:gap-4">
                <span className="shrink-0 text-muted-foreground sm:w-44">{formatDateTime(change.at)}</span>
                <span className="min-w-0 break-words">{change.description}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmChangeDialog change={confirming} onCancel={() => setConfirming(null)} />
    </div>
  );
}
