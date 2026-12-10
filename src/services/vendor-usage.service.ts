import axiosClient from "@/lib/axios-client";
import { API_ENDPOINTS } from "@/config/api-endpoints";
import { readBlobError } from "@/lib/amla/case-api";
import { filenameFrom } from "@/lib/content-disposition";
import type {
  VendorUsageBilledEvent,
  VendorUsageBilledEventsPage,
  VendorUsageChanges,
  VendorUsageCounts,
  VendorUsageExportFile,
  VendorUsageIssuedToken,
  VendorUsagePage,
  VendorUsagePull,
  VendorUsageSettings,
} from "@/types/vendor-usage";

const E = API_ENDPOINTS.VENDOR_USAGE;

type Body = Record<string, unknown>;

const isObject = (value: unknown): value is Body => typeof value === "object" && value !== null && !Array.isArray(value);

const isSettings = (value: unknown): value is VendorUsageSettings =>
  isObject(value) && typeof value.enabled === "boolean" && Array.isArray(value.allowed_ips);

const isIssuedToken = (value: unknown): value is VendorUsageIssuedToken =>
  isObject(value) && typeof value.token === "string" && isSettings(value.settings);

/**
 * The answer's object, whether the server sends it bare (as contract B writes
 * it) or in Lendy's usual `{data: …}` envelope.
 */
export function unwrapAnswer<T>(body: unknown, looksRight: (value: unknown) => value is T): T {
  if (looksRight(body)) return body;
  if (isObject(body) && looksRight(body.data)) return body.data;
  throw new Error("The server's answer wasn't what this page expected.");
}

const count = (value: unknown, fallback: number): number =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

/** A Laravel paginator's rows and figures, from `{data, meta}` or the flat `{data, current_page, …}`. */
export function readPage<T>(body: unknown): { page: VendorUsagePage<T>; meta: Body } {
  const outer = isObject(body) && !Array.isArray(body.data) && isObject(body.data) ? body.data : body;
  if (!isObject(outer) || !Array.isArray(outer.data)) {
    throw new Error("The server's answer wasn't what this page expected.");
  }
  const meta = isObject(outer.meta) ? outer.meta : outer;
  const rows = outer.data as T[];
  return {
    page: {
      rows,
      page: count(meta.current_page, 1),
      lastPage: count(meta.last_page, 1),
      perPage: count(meta.per_page, rows.length),
      total: count(meta.total, rows.length),
    },
    meta,
  };
}

/**
 * Settings → Vendora Billing Link (S4 contract B). Every route needs
 * `vendor_usage:manage`; changes also need the Menu Visibility administrator
 * override (403 `override_required`). The usage token is returned only by
 * `issueToken`, and nothing here keeps it.
 */
export const vendorUsageService = {
  /** `GET /settings/vendor-usage`. */
  settings: async (): Promise<VendorUsageSettings> => {
    const response = await axiosClient.get<unknown>(E.SETTINGS);
    return unwrapAnswer(response.data, isSettings);
  },

  /** `PATCH /settings/vendor-usage` with only the fields that change. */
  update: async (changes: VendorUsageChanges): Promise<VendorUsageSettings> => {
    const response = await axiosClient.patch<unknown>(E.SETTINGS, changes);
    return unwrapAnswer(response.data, isSettings);
  },

  /** `POST /settings/vendor-usage/token`: issues a token; any active one stops working in the same step. */
  issueToken: async (): Promise<VendorUsageIssuedToken> => {
    const response = await axiosClient.post<unknown>(E.TOKEN);
    return unwrapAnswer(response.data, isIssuedToken);
  },

  /** `DELETE /settings/vendor-usage/token`. */
  revokeToken: async (): Promise<VendorUsageSettings> => {
    const response = await axiosClient.delete<unknown>(E.TOKEN);
    return unwrapAnswer(response.data, isSettings);
  },

  /** `GET /settings/vendor-usage/pulls`: the feed's reads, from the audit trail. */
  pulls: async (params: { page: number; per_page: number }, signal?: AbortSignal): Promise<VendorUsagePage<VendorUsagePull>> => {
    const response = await axiosClient.get<unknown>(E.PULLS, { params, signal });
    return readPage<VendorUsagePull>(response.data).page;
  },

  /** `GET /settings/vendor-usage/billed-events`: a month's events with the site's loan numbers and `meta.counts`. */
  billedEvents: async (
    params: { month: string; page: number; per_page: number },
    signal?: AbortSignal,
  ): Promise<VendorUsageBilledEventsPage> => {
    const response = await axiosClient.get<unknown>(E.BILLED_EVENTS, { params, signal });
    const { page, meta } = readPage<VendorUsageBilledEvent>(response.data);
    const counts = isObject(meta.counts) ? (meta.counts as VendorUsageCounts) : {};
    return { ...page, counts };
  },

  /**
   * `GET /settings/vendor-usage/export`: the month's signed CSV. A refusal's
   * JSON is read back so it shows in words.
   */
  exportCsv: async (month: string): Promise<VendorUsageExportFile> => {
    try {
      const response = await axiosClient.get<Blob>(E.EXPORT, { params: { month }, responseType: "blob" });
      return { blob: response.data, filename: filenameFrom(response.headers?.["content-disposition"]) };
    } catch (err) {
      throw await readBlobError(err);
    }
  },
};
