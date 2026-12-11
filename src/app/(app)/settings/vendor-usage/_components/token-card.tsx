"use client";

import { KeyRound, RefreshCw, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import type { VendorUsageToken } from "@/types/vendor-usage";
import type { PendingChange } from "./confirm-change-dialog";

interface TokenCardProps {
  token: VendorUsageToken | null;
  busy: boolean;
  onIssue: () => void;
  onRevoke: () => void;
  onConfirm: (change: PendingChange) => void;
}

const when = (value: string | null) => (value ? formatDateTime(value) : "—");

/**
 * The usage token Vendora's CRM reads the feed with: its status by prefix
 * only. Issue (or Rotate) and Revoke ask first; the new token itself shows
 * once, in its own dialog.
 */
export function TokenCard({ token, busy, onIssue, onRevoke, onConfirm }: TokenCardProps) {
  const active = token?.active === true;

  const issue = () =>
    onConfirm(
      active
        ? {
            title: "Rotate the usage token?",
            body: "A new token is issued and the current one stops working at once. Vendora's CRM can't read the feed until the new token is pasted into its connection.",
            action: "Rotate token",
            confirm: onIssue,
          }
        : {
            title: "Issue a usage token?",
            body: "The token is shown once, for pasting into this site's connection in Vendora's CRM.",
            action: "Issue token",
            confirm: onIssue,
          },
    );

  const revoke = () =>
    onConfirm({
      title: "Revoke the usage token?",
      body: "It stops working at once, and Vendora's CRM can no longer read the feed until a new token is issued.",
      action: "Revoke token",
      destructive: true,
      confirm: onRevoke,
    });

  return (
    <section aria-labelledby="vu-token" className="space-y-3 rounded-lg border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="vu-token" className="flex items-center gap-2 text-base font-semibold">
          <KeyRound className="h-4 w-4" aria-hidden="true" />
          Usage token
        </h2>
        <Badge variant={active ? "default" : "outline"}>{active ? "Active" : "No active token"}</Badge>
      </div>
      {active && token ? (
        <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Starts with</dt>
            <dd className="font-mono">{token.prefix}…</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Issued</dt>
            <dd>
              {when(token.issued_at)}
              {token.issued_by ? ` by ${token.issued_by}` : ""}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Last used</dt>
            <dd>{token.last_used_at ? formatDateTime(token.last_used_at) : "Not used yet"}</dd>
          </div>
        </dl>
      ) : (
        <p className="text-sm text-muted-foreground">
          Issue a token for Vendora&rsquo;s CRM to read the feed. Without one, the feed refuses every read.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={issue} disabled={busy}>
          {active ? <RefreshCw className="h-4 w-4" aria-hidden="true" /> : <KeyRound className="h-4 w-4" aria-hidden="true" />}
          {active ? "Rotate token" : "Issue token"}
        </Button>
        {active && (
          <Button type="button" variant="outline" onClick={revoke} disabled={busy}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Revoke
          </Button>
        )}
      </div>
    </section>
  );
}
