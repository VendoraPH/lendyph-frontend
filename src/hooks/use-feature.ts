"use client";

import { useCallback } from "react";
import { useRuntimeFeaturesStore } from "@/store/runtime-features-store";
import { featureOn, type RuntimeFeatureKey } from "@/lib/runtime-features";

/**
 * Whether a feature is on: this build's flag AND the site's switch
 * (`GET /modules`). Until the site answers, or when it can't be read, the
 * build flag stands. Re-renders when the switches change.
 */
export function useFeature(key: RuntimeFeatureKey): boolean {
  return useRuntimeFeaturesStore((s) => featureOn(key, s.server));
}

/** Every switch at once, for lists (the menu): `isOn(key)`. */
export function useFeatureSwitches(): (key: RuntimeFeatureKey) => boolean {
  const server = useRuntimeFeaturesStore((s) => s.server);
  return useCallback((key: RuntimeFeatureKey) => featureOn(key, server), [server]);
}
