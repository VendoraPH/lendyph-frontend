"use client";

import { useMemo } from "react";
import { moduleHidden, moduleForPath } from "@/constants/menu-modules";
import { SIDEBAR_NAV, visibleNav, type NavItem } from "@/constants/navigation";
import { useMenuVisibilityStore } from "@/store/menu-visibility-store";
import { useFeatureSwitches } from "@/hooks/use-feature";
import { featureForPath } from "@/lib/runtime-features";

export interface MenuVisibility {
  /** True once the first load has answered or failed. */
  loaded: boolean;
  /** Whether a module is hidden (it, or its parent). */
  isHidden: (key: string | null | undefined) => boolean;
  /** Whether the page at `pathname` belongs to a hidden module, or to a feature the site switched off. */
  isPathHidden: (pathname: string) => boolean;
}

/**
 * Which modules Menu Visibility hides, from the visibility source the (app)
 * layout loads, and which pages belong to a runtime feature the site switched
 * off (`useFeature`). Re-renders when either changes.
 */
export function useMenuVisibility(): MenuVisibility {
  const hidden = useMenuVisibilityStore((s) => s.hidden);
  const loaded = useMenuVisibilityStore((s) => s.loaded);
  const featureOn = useFeatureSwitches();
  return useMemo(() => {
    const set = new Set(hidden);
    const isHidden = (key: string | null | undefined) => moduleHidden(key, set);
    const featureOff = (pathname: string) => {
      const feature = featureForPath(pathname);
      return feature !== null && !featureOn(feature);
    };
    return {
      loaded,
      isHidden,
      isPathHidden: (pathname: string) => isHidden(moduleForPath(pathname)) || featureOff(pathname),
    };
  }, [hidden, loaded, featureOn]);
}

/** The side menu without hidden modules or switched-off features; permissions are still checked by each consumer. */
export function useVisibleNav(): NavItem[] {
  const { isHidden } = useMenuVisibility();
  const featureOn = useFeatureSwitches();
  return useMemo(() => visibleNav(SIDEBAR_NAV, isHidden, featureOn), [isHidden, featureOn]);
}
