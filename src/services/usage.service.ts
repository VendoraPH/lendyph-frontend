import { api } from "@/lib/api-client";
import axiosClient from "@/lib/axios-client";
import { API_ENDPOINTS } from "@/config/api-endpoints";
import { readBlobError } from "@/lib/amla/case-api";
import { filenameFrom } from "@/lib/content-disposition";
import type { UsageEventsResponse } from "@/types/usage";

export interface UsageExportFile {
  blob: Blob;
  filename: string | null;
}

/**
 * Settings → Usage (backend `UsageController`): a month's billable events and
 * their export. Both need `usage:view` and `branches:view_all`; a bad month is
 * a 422 on `month`, in words.
 */
export const usageService = {
  /** `GET /usage/events`: one page of the month's events, oldest first, with the month's totals in `meta`. */
  events: (params: { month: string; page?: number; per_page?: number }, signal?: AbortSignal) =>
    api.getRaw<UsageEventsResponse>(API_ENDPOINTS.USAGE.EVENTS, { params, signal }),

  /**
   * `GET /usage/export`: the month's CSV for the CRM, whose last line is its
   * SHA-256. Each export is audited. A refusal's JSON is read back so it shows
   * in words.
   */
  exportCsv: async (month: string): Promise<UsageExportFile> => {
    try {
      const response = await axiosClient.get<Blob>(API_ENDPOINTS.USAGE.EXPORT, {
        params: { month },
        responseType: "blob",
      });
      return { blob: response.data, filename: filenameFrom(response.headers?.["content-disposition"]) };
    } catch (err) {
      throw await readBlobError(err);
    }
  },
};
