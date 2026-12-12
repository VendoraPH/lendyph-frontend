import axiosClient from "@/lib/axios-client";
import { API_ENDPOINTS } from "@/config/api-endpoints";
import { unwrapAnswer } from "@/services/vendor-usage.service";
import type {
  VendorSettingsIssuedToken,
  VendorSettingsLink,
  VendorSettingsLinkUpdate,
} from "@/types/vendor-settings";

const E = API_ENDPOINTS.VENDOR_SETTINGS;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isLink = (value: unknown): value is VendorSettingsLink =>
  isObject(value) && typeof value.enabled === "boolean" && Array.isArray(value.allowed_ips);

const isIssuedToken = (value: unknown): value is VendorSettingsIssuedToken =>
  isObject(value) && typeof value.token === "string";

/** Fills what an older answer may leave out, so the page never reads undefined. */
const complete = (link: VendorSettingsLink): VendorSettingsLink => ({
  ...link,
  token: link.token ?? null,
  recent_changes: Array.isArray(link.recent_changes) ? link.recent_changes : [],
});

/**
 * Settings → Vendora Link's Settings Link (contract §6). Every route needs
 * `vendor_settings:manage`; writes also need the administrator override
 * (403 `override_required`); every route answers 404 while the site's
 * VENDOR_SETTINGS_ENABLED is off. The token is returned only by `issueToken`,
 * and nothing here keeps it.
 */
export const vendorSettingsService = {
  /** `GET /settings/vendor-settings`. */
  settings: async (): Promise<VendorSettingsLink> => {
    const response = await axiosClient.get<unknown>(E.SETTINGS);
    return complete(unwrapAnswer(response.data, isLink));
  },

  /** `PUT /settings/vendor-settings`: the switch and the allowed addresses together. */
  update: async (link: VendorSettingsLinkUpdate): Promise<VendorSettingsLink> => {
    const response = await axiosClient.put<unknown>(E.SETTINGS, link);
    return complete(unwrapAnswer(response.data, isLink));
  },

  /** `POST /settings/vendor-settings/token`: issues a token; any earlier one stops working in the same step. */
  issueToken: async (): Promise<VendorSettingsIssuedToken> => {
    const response = await axiosClient.post<unknown>(E.TOKEN);
    return unwrapAnswer(response.data, isIssuedToken);
  },

  /** `DELETE /settings/vendor-settings/token` (204). */
  revokeToken: async (): Promise<void> => {
    await axiosClient.delete(E.TOKEN);
  },
};
