"use client";

import { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { AccessDenied } from "@/components/common/access-denied";
import { PageFill, PageLoader, ScrollBox } from "@/components/common/page-fill";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FIT_CLASSES } from "@/lib/page-fill";
import { accessEndsText } from "@/app/(app)/settings/menu-visibility/_lib/menu-visibility-view";
import { OverridePasswordDialog } from "@/app/(app)/settings/menu-visibility/_components/override-password-dialog";
import { useVendorUsageSettings } from "../_hooks/use-vendor-usage-settings";
import { PAGE_TITLE, overrideState } from "../_lib/vendor-usage-view";
import { BilledEvents } from "./billed-events";
import { LinkPanel } from "./link-panel";
import { PullLog } from "./pull-log";
import { TokenRevealDialog } from "./token-reveal-dialog";

type Tab = "link" | "pulls" | "billed";
const TABS: readonly Tab[] = ["link", "pulls", "billed"];

const OVERRIDE_DESCRIPTION =
  "The Vendora Billing Link decides what this site shares with Vendora's billing. Enter the administrator password to change it; access lasts a limited time, for this sign-in only.";

/**
 * Settings → Vendora Billing Link (CRM sales wave S4): the site's usage feed
 * for Vendora's billing. Anyone holding `vendor_usage:manage` can read it;
 * changes also need the administrator password, asked for when the server
 * wants it.
 */
export function VendorUsageScreen() {
  const page = useVendorUsageSettings();
  const [tab, setTab] = useState<Tab>("link");
  // The time the page last looked at the clock: set when the override's end
  // time passes, so "Changes are open" turns closed without a server answer.
  const [clock, setClock] = useState(0);
  const overrideUntil = page.expiresAt ?? page.settings?.override_expires_at ?? null;
  useEffect(() => {
    if (overrideUntil === null) return;
    const ends = Date.parse(overrideUntil);
    if (Number.isNaN(ends)) return;
    const handle = setTimeout(() => setClock(Date.now()), Math.max(0, ends - Date.now()) + 50);
    return () => clearTimeout(handle);
  }, [overrideUntil]);
  if (page.status === "denied") return <AccessDenied pageName={PAGE_TITLE} />;

  const settings = page.settings;
  const override = overrideState(settings, page.expiresAt, clock);
  const overrideOpen = override.open;
  const endsAt = overrideOpen ? accessEndsText(override.until) : null;

  return (
    <PageFill className="fit:gap-4">
      <div className="flex shrink-0 flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{PAGE_TITLE}</h1>
          <p className="text-sm text-muted-foreground">
            The feed Vendora&rsquo;s billing reads to count this site&rsquo;s loan releases and existing loan
            registrations, its token, every read, and the monthly usage file.
          </p>
        </div>
        {overrideOpen && (
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted-foreground">{endsAt ?? "Changes are open"}</span>
            <Button variant="outline" onClick={page.lock} disabled={page.submitting}>
              <Lock className="h-4 w-4" aria-hidden="true" />
              Lock
            </Button>
          </div>
        )}
      </div>

      {page.status === "loading" && <PageLoader />}

      {page.status === "error" && (
        <div role="alert" className="shrink-0 rounded-lg border p-4 text-sm">
          <p>The Vendora Billing Link couldn&apos;t be loaded. Please try again.</p>
          <Button variant="outline" className="mt-3" onClick={page.retry}>
            Try again
          </Button>
        </div>
      )}

      {page.status === "ready" && settings && (
        <Tabs
          value={tab}
          onValueChange={(next: string) => setTab(TABS.find((t) => t === next) ?? "link")}
          className={FIT_CLASSES.section}
        >
          <TabsList className="shrink-0">
            <TabsTrigger value="link">Link</TabsTrigger>
            <TabsTrigger value="pulls">Pull log</TabsTrigger>
            <TabsTrigger value="billed">Billed events</TabsTrigger>
          </TabsList>
          <TabsContent value="link" className={FIT_CLASSES.section}>
            <ScrollBox className="p-px">
              <LinkPanel settings={settings} page={page} />
            </ScrollBox>
          </TabsContent>
          <TabsContent value="pulls" className={FIT_CLASSES.section}>
            <PullLog />
          </TabsContent>
          <TabsContent value="billed" className={FIT_CLASSES.section}>
            <BilledEvents />
          </TabsContent>
        </Tabs>
      )}

      <OverridePasswordDialog
        open={page.askPassword}
        onOpenChange={page.passwordDialog}
        onUnlocked={page.unlocked}
        onDenied={page.denied}
        description={OVERRIDE_DESCRIPTION}
      />
      <TokenRevealDialog reveal={page.reveal} onClose={page.closeReveal} />
    </PageFill>
  );
}
