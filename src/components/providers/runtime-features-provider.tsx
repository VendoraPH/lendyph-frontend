"use client";

import { useEffect, type ReactNode } from "react";
import { useRuntimeFeaturesStore } from "@/store/runtime-features-store";

/**
 * Loads the site's runtime feature switches (`GET /modules`): once the (app)
 * layout renders (after sign-in), and again whenever the window regains
 * focus, so a feature Vendora CRM switches off goes without a rebuild. Until
 * the first answer, and after a failed read, each build flag stands.
 */
export function RuntimeFeaturesProvider({ children }: { children: ReactNode }) {
  const load = useRuntimeFeaturesStore((s) => s.load);

  useEffect(() => {
    void load();
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [load]);

  return children;
}
