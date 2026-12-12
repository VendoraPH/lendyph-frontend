"use client";

import { useEffect, useState } from "react";
import { notFound } from "next/navigation";
import { Lock } from "lucide-react";
import { AccessDenied } from "@/components/common/access-denied";
import { PageFill, PageLoader, ScrollBox } from "@/components/common/page-fill";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { env } from "@/config/env";
import { usePermission } from "@/hooks/use-permission";
import { FIT_CLASSES } from "@/lib/page-fill";
import { accessEndsText } from "@/app/(app)/settings/menu-visibility/_lib/menu-visibility-view";
import { OverridePasswordDialog } from "@/app/(app)/settings/menu-visibility/_components/override-password-dialog";
import { useAdminOverride } from "../_hooks/use-admin-override";
import { useVendorSettingsLink } from "../_hooks/use-vendor-settings-link";
import { useVendorUsageSettings } from "../_hooks/use-vendor-usage-settings";
import { PAGE_TITLE } from "../_lib/vendor-usage-view";
import { TAB_LABELS, vendoraLinkOverride, vendoraLinkView, type VendoraLinkTab } from "../_lib/vendora-link-view";
import { BilledEvents } from "./billed-events";
import { LinkPanel } from "./link-panel";
import { PullLog } from "./pull-log";
import { SettingsLinkPanel } from "./settings-link-panel";
import { TokenRevealDialog } from "./token-reveal-dialog";

const OVERRIDE_DESCRIPTION =
  "The Vendora Link decides what this site shares with Vendora and whether Vendora CRM can change its settings. Enter the administrator password to change it; access lasts a limited time, for this sign-in only.";

function LoadFailed({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div role="alert" className="rounded-lg border p-4 text-sm">
      <p>The {what} couldn&apos;t be loaded. Please try again.</p>
      <Button variant="outline" className="mt-3" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

/**
 * Settings → Vendora Link: the Billing Link (CRM sales wave S4, the usage feed
 * for Vendora's billing; `vendor_usage:manage` and its build flag) and the
 * Settings Link (Vendora CRM's settings token; `vendor_settings:manage`). Each
 * section shows only to its permission's holders, and goes while its API
 * answers 404 (the site's switch off). Changes to either need the
 * administrator password, asked for when the server wants it.
 */
export function VendorUsageScreen() {
  const { can } = usePermission();
  const override = useAdminOverride();
  const billing = useVendorUsageSettings(env.features.vendorUsage && can("vendor_usage:manage"), override);
  const settingsLink = useVendorSettingsLink(can("vendor_settings:manage"), override);
  const [picked, setPicked] = useState<VendoraLinkTab | null>(null);
  // The time the page last looked at the clock: set when the override's end
  // time passes, so "Changes are open" turns closed without a server answer.
  const [clock, setClock] = useState(0);
  const overrideUntil = override.expiresAt ?? billing.settings?.override_expires_at ?? null;
  useEffect(() => {
    if (overrideUntil === null) return;
    const ends = Date.parse(overrideUntil);
    if (Number.isNaN(ends)) return;
    const handle = setTimeout(() => setClock(Date.now()), Math.max(0, ends - Date.now()) + 50);
    return () => clearTimeout(handle);
  }, [overrideUntil]);

  const view = vendoraLinkView(billing.status, settingsLink.status);
  if (override.denied || view.kind === "denied") return <AccessDenied pageName={PAGE_TITLE} />;
  if (view.kind === "not_found") notFound();

  const overrideNow = vendoraLinkOverride(billing.settings, override.expiresAt, override.lockedHere, clock);
  const endsAt = overrideNow.open ? accessEndsText(overrideNow.until) : null;
  const tabs = view.kind === "ready" ? view.tabs : [];
  const tab = picked !== null && tabs.includes(picked) ? picked : (tabs[0] ?? null);

  return (
    <PageFill className="fit:gap-4">
      <div className="flex shrink-0 flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{PAGE_TITLE}</h1>
          <p className="text-sm text-muted-foreground">
            What this site shares with Vendora: the billing feed Vendora&rsquo;s billing reads, and the Settings Link
            Vendora CRM manages this site&rsquo;s settings through.
          </p>
        </div>
        {overrideNow.open && (
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted-foreground">{endsAt ?? "Changes are open"}</span>
            <Button variant="outline" onClick={override.lock} disabled={override.submitting}>
              <Lock className="h-4 w-4" aria-hidden="true" />
              Lock
            </Button>
          </div>
        )}
      </div>

      {view.kind === "loading" && <PageLoader />}

      {view.kind === "ready" && tab !== null && (
        <Tabs
          value={tab}
          onValueChange={(next: string) => setPicked(tabs.find((t) => t === next) ?? null)}
          className={FIT_CLASSES.section}
        >
          {/* At phone width the row scrolls in its own box, never the page; a picked tab scrolls into view. */}
          <TabsList className="max-w-full shrink-0 justify-start overflow-x-auto">
            {tabs.map((t) => (
              <TabsTrigger
                key={t}
                value={t}
                onFocus={(e) => e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" })}
              >
                {TAB_LABELS[t]}
              </TabsTrigger>
            ))}
          </TabsList>
          {tabs.includes("billing") && (
            <TabsContent value="billing" className={FIT_CLASSES.section}>
              <ScrollBox className="p-px">
                {billing.settings && billing.status === "ready" ? (
                  <LinkPanel settings={billing.settings} page={billing} />
                ) : (
                  <LoadFailed what="Billing Link" onRetry={billing.retry} />
                )}
              </ScrollBox>
            </TabsContent>
          )}
          {tabs.includes("pulls") && (
            <TabsContent value="pulls" className={FIT_CLASSES.section}>
              <PullLog />
            </TabsContent>
          )}
          {tabs.includes("billed") && (
            <TabsContent value="billed" className={FIT_CLASSES.section}>
              <BilledEvents />
            </TabsContent>
          )}
          {tabs.includes("settings") && (
            <TabsContent value="settings" className={FIT_CLASSES.section}>
              <ScrollBox className="p-px">
                {settingsLink.link && settingsLink.status === "ready" ? (
                  <SettingsLinkPanel link={settingsLink.link} page={settingsLink} />
                ) : (
                  <LoadFailed what="Settings Link" onRetry={settingsLink.retry} />
                )}
              </ScrollBox>
            </TabsContent>
          )}
        </Tabs>
      )}

      <OverridePasswordDialog
        open={override.askPassword}
        onOpenChange={override.passwordDialog}
        onUnlocked={override.unlocked}
        onDenied={override.deny}
        description={OVERRIDE_DESCRIPTION}
      />
      <TokenRevealDialog reveal={billing.reveal} onClose={billing.closeReveal} />
      <TokenRevealDialog reveal={settingsLink.reveal} onClose={settingsLink.closeReveal} noun="settings token" />
    </PageFill>
  );
}
