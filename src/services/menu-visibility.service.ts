import { api } from "@/lib/api-client";
import { API_ENDPOINTS } from "@/config/api-endpoints";
import type { MenuVisibilityHidden } from "@/types/menu-visibility";

/**
 * The hidden menu list. Vendora CRM changes it; the site has no page of its
 * own for it, and only reads it.
 */
export const menuVisibilityService = {
  /** The modules this deployment hides; any signed-in staff user may read it. */
  hidden: () => api.get<MenuVisibilityHidden>(API_ENDPOINTS.MENU_VISIBILITY.HIDDEN),
};
