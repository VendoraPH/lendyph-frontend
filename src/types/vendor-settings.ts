/**
 * Settings → Vendora Link's Settings Link (Vendora Settings Link contract §6):
 * the settings token Vendora CRM reads and changes this site's settings with.
 * Date-times are ISO 8601 as the API serialises them.
 */

/** The active settings token, by its hint only: the token itself is shown once, when issued. */
export interface VendorSettingsToken {
  /** e.g. `vs_…abcd`. */
  hint: string;
  created_at: string | null;
  created_by: { name: string } | null;
  last_used_at: string | null;
}

/** One change Vendora CRM made, from the site's audit trail, in words. */
export interface VendorSettingsChange {
  at: string;
  description: string;
}

/** `GET /settings/vendor-settings`, and the answer to `PUT`. */
export interface VendorSettingsLink {
  enabled: boolean;
  /** IPv4/IPv6 addresses or CIDR ranges; empty means any address. */
  allowed_ips: string[];
  token: VendorSettingsToken | null;
  /** The 10 latest changes made through Vendora CRM, newest first. */
  recent_changes: VendorSettingsChange[];
}

/** `PUT /settings/vendor-settings`: the whole link, both fields. */
export interface VendorSettingsLinkUpdate {
  enabled: boolean;
  allowed_ips: string[];
}

/** `POST /settings/vendor-settings/token` (201): the only time the token is shown. */
export interface VendorSettingsIssuedToken {
  token: string;
  hint: string;
}
