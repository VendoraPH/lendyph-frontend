import axiosClient from "@/lib/axios-client";
import { API_ENDPOINTS } from "@/config/api-endpoints";
import { readModulesAnswer, type ServerFeatures } from "@/lib/runtime-features";

/** The site's runtime switches (Vendora Settings Link, contract §2). */
export const modulesService = {
  /** `GET /modules`: any signed-in staff user; each editable feature's switch (backend ones already AND their ceiling). */
  features: async (): Promise<ServerFeatures> => {
    const response = await axiosClient.get<unknown>(API_ENDPOINTS.MODULES);
    return readModulesAnswer(response.data);
  },
};
