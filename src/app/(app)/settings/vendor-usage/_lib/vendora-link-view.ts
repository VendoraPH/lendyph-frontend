/**
 * Settings → Vendora Link, as the page shows it: which of its two sections
 * (the Billing Link and the Settings Link) show, the administrator override
 * across both, the Settings Link's words, and its allowed addresses checked in
 * words. Pure, so it runs under `tsx --test`.
 */
import { httpStatusOf } from "@/lib/api-error";
import type { VendorUsageSettings } from "@/types/vendor-usage";
import { overrideState } from "./vendor-usage-view";

/** The two sections' names, as their tabs read. */
export const BILLING_SECTION = "Billing Link";
export const SETTINGS_SECTION = "Settings Link";

/**
 * One section's state: `off` when the user can't hold it (no permission, or a
 * build without it) or its API answers 404 (the site's switch is off), and
 * `denied` when the server refuses the user (403).
 */
export type SectionStatus = "off" | "loading" | "ready" | "error" | "denied";

/** What a failed read means for its section: 404 is the switch off, 403 a refusal, anything else an error. */
export function sectionStatusFromError(err: unknown): SectionStatus {
  const status = httpStatusOf(err);
  if (status === 404) return "off";
  if (status === 403) return "denied";
  return "error";
}

export type VendoraLinkTab = "billing" | "pulls" | "billed" | "settings";

export type VendoraLinkView =
  | { kind: "loading" }
  | { kind: "denied" }
  | { kind: "not_found" }
  | { kind: "ready"; tabs: VendoraLinkTab[] };

/**
 * The page from its two sections. It waits until both have answered, so a
 * section whose switch is off never flashes in and out. A section that is
 * off or refused is left out; with neither left, the page reads Access denied
 * when the server refused one, and not found otherwise. The Billing Link's
 * pull log and billed events go with it, and only once its settings loaded.
 */
export function vendoraLinkView(billing: SectionStatus, settings: SectionStatus): VendoraLinkView {
  if (billing === "loading" || settings === "loading") return { kind: "loading" };
  const tabs: VendoraLinkTab[] = [];
  if (billing === "ready") tabs.push("billing", "pulls", "billed");
  else if (billing === "error") tabs.push("billing");
  if (settings === "ready" || settings === "error") tabs.push("settings");
  if (tabs.length > 0) return { kind: "ready", tabs };
  return billing === "denied" || settings === "denied" ? { kind: "denied" } : { kind: "not_found" };
}

export const TAB_LABELS: Readonly<Record<VendoraLinkTab, string>> = {
  billing: BILLING_SECTION,
  pulls: "Billing pull log",
  billed: "Billed events",
  settings: SETTINGS_SECTION,
};

/**
 * Whether the administrator override is open now, and until when, for both
 * sections. Lock pressed here closes it whatever the last answer said; a time
 * typed here counts next (until it passes); otherwise the Billing Link's
 * answer says (the override may have been opened on Menu Visibility). The
 * server still decides every change.
 */
export function vendoraLinkOverride(
  billing: Pick<VendorUsageSettings, "override_open" | "override_expires_at"> | null,
  typedHereUntil: string | null,
  lockedHere: boolean,
  now: number,
): { open: boolean; until: string | null } {
  if (lockedHere) return { open: false, until: null };
  if (typedHereUntil !== null) {
    const ends = Date.parse(typedHereUntil);
    if (!Number.isNaN(ends) && ends <= now) return { open: false, until: null };
    return { open: true, until: typedHereUntil };
  }
  return overrideState(billing, null, now);
}

// ── The Settings Link's words ──────────────────────────────────────────────

/** The confirmation for the Settings Link's switch. */
export function settingsSwitchConfirm(next: boolean): { title: string; body: string; action: string } {
  return next
    ? {
        title: "Turn the Settings Link on?",
        body: "Vendora CRM can then read this site's menus and features, and change the ones it may, with the settings token. Every change is logged here. It never moves money or reads member records.",
        action: "Turn on",
      }
    : {
        title: "Turn the Settings Link off?",
        body: "Vendora CRM stops reading and changing this site's settings at once. The token and the allowed addresses are kept for when it's turned on again.",
        action: "Turn off",
      };
}

/** Issuing asks first; with a token already active, it says that one stops working. */
export function settingsIssueConfirm(active: boolean): { title: string; body: string; action: string } {
  return active
    ? {
        title: "Issue a new settings token?",
        body: "This revokes the current token: it stops working at once, and Vendora CRM can't read or change this site's settings until the new token is pasted into its connection.",
        action: "Issue new token",
      }
    : {
        title: "Issue a settings token?",
        body: "The token is shown once, for pasting into this site's connection in Vendora CRM.",
        action: "Issue token",
      };
}

export const SETTINGS_REVOKE_CONFIRM = {
  title: "Revoke the settings token?",
  body: "It stops working at once, and Vendora CRM can no longer read or change this site's settings until a new token is issued.",
  action: "Revoke token",
};

// ── Allowed addresses, checked in words ────────────────────────────────────

const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const HEX_GROUP = /^[0-9a-f]{1,4}$/i;

function isIpv4(value: string): boolean {
  return IPV4.test(value);
}

function isIpv6(value: string): boolean {
  if (value.split("::").length > 2) return false;
  let groups = value;
  let extra = 0;
  // An IPv4 tail (::ffff:203.0.113.4) counts as two groups.
  const lastColon = value.lastIndexOf(":");
  if (lastColon !== -1 && value.slice(lastColon + 1).includes(".")) {
    if (!isIpv4(value.slice(lastColon + 1))) return false;
    groups = value.slice(0, lastColon + 1) + "0";
    extra = 1;
  }
  const compressed = groups.includes("::");
  const parts = groups.split("::").flatMap((half) => (half === "" ? [] : half.split(":")));
  if (!parts.every((part) => HEX_GROUP.test(part))) return false;
  const count = parts.length + extra;
  return compressed ? count <= 7 : count === 8;
}

/** Whether one entry is an IPv4 or IPv6 address, or a CIDR range of one. */
export function isAllowedAddress(entry: string): boolean {
  const [address, prefix, more] = entry.split("/");
  if (more !== undefined || address === "") return false;
  const v4 = isIpv4(address);
  const v6 = !v4 && isIpv6(address);
  if (!v4 && !v6) return false;
  if (prefix === undefined) return true;
  if (!/^\d{1,3}$/.test(prefix)) return false;
  return Number(prefix) <= (v4 ? 32 : 128);
}

/**
 * The working copy checked before it's sent, in words: each row that isn't an
 * address or range, a repeated one, and more than `max`. Blank rows are left
 * out. Null when it can be sent; the server checks it again.
 */
export function checkAllowedAddresses(
  rows: readonly string[],
  max: number,
): { list: string | null; rows: Record<number, string> } | null {
  const byRow: Record<number, string> = {};
  const seen = new Set<string>();
  let filled = 0;
  rows.forEach((row, index) => {
    const entry = row.trim();
    if (entry === "") return;
    filled += 1;
    if (!isAllowedAddress(entry)) {
      byRow[index] = "Enter an IPv4 or IPv6 address, or a range such as 203.0.113.0/24.";
    } else if (seen.has(entry.toLowerCase())) {
      byRow[index] = "This address is already listed.";
    }
    seen.add(entry.toLowerCase());
  });
  const list = filled > max ? `List at most ${max} addresses.` : null;
  return list === null && Object.keys(byRow).length === 0 ? null : { list, rows: byRow };
}
